// 냐키 AI 채팅 — 웹 냐키 채팅과 같은 서버 API(api.nyangki.com)를 부른다.
//
// - 쓸 수 있는지 · 남은 티켓: GET /v1/me/features(ai_chat · plan · ai_tickets · ai_tickets_left ·
//   ai_tickets_monthly · ai_tickets_reset_at). 무료도 티켓으로 쓴다(출석 · 오늘 할 일로 받는다).
// - 묻기: POST /v1/ai/chat { messages } — 답은 SSE("data: {...}" + 빈 줄)로 온다.
//     {"type":"text","text":"..."}  글자 조각(여러 번)
//     {"type":"done","tickets":{...}}  끝 — 티켓 한 장을 썼다
//     {"type":"refusal"|"error","message":"..."}  끝 — 티켓은 그대로
//   티켓이 없거나 너무 빨리 물으면 처음부터 429로 막는다(detail에 안내 문구).
// - 채우기: POST /v1/ai/fill { word, meaning, example, example_meaning } — 단어장에 추가 폼의 'AI로 채우기'.
//     { reading, meaning, explanation, example, example_meaning, example_term, tickets } 한 번에 온다.
//     example_term은 예문 속에서 단어가 쓰인 부분(예문 글자 그대로) — 폼이 예문에서 강조한다. 채웠을 때만 티켓 한 장.
//
// 쓸 수 있는지 · 티켓이 남았는지는 서버가 정한다. 여기서는 화면을 여닫을 값만 받아 온다.
// 바깥(fetch · 로그인)은 받아서 쓴다 — 가짜로 바꿔 시험할 수 있게.

const LOGIN_AGAIN = "로그인이 끝났어요. 다시 로그인해 주세요.";
const BROKEN = "답이 중간에 끊겼다냥. 티켓은 그대로니 다시 물어봐 달라냥.";
const OFFLINE = "연결이 끊겼다냥. 티켓은 그대로니 다시 물어봐 달라냥.";
const FILL_OFFLINE = "연결이 끊겨서 채우지 못했어요. 티켓은 그대로예요.";

const LOCKED = { aiChat: false, plan: null, tickets: null };

function toTickets(value) {
  if (!value || typeof value.limit !== "number" || typeof value.left !== "number") return null;
  return {
    limit: value.limit,
    left: value.left,
    monthly: Number(value.monthly) || 0,
    resetsAt: value.resets_at ?? null,
  };
}

function createAi({ apiBase, auth, fetchImpl = fetch }) {
  /**
   * { aiChat, plan, tickets: { limit, left, monthly, resetsAt } | null }. 모르면 잠긴 것으로 본다.
   * limit은 보유 상한(무료 30 · Pro 300 · Max 600), monthly는 매달 채우는 장수(무료 0).
   */
  async function status() {
    const token = await auth.getIdToken().catch(() => null);
    if (!token) return LOCKED;
    try {
      const response = await fetchImpl(`${apiBase}/v1/me/features`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return LOCKED;
      const data = await response.json();
      const plan = typeof data?.plan === "string" ? data.plan : null;
      if (data?.ai_chat !== true) return { ...LOCKED, plan };
      return {
        aiChat: true,
        plan,
        tickets: {
          limit: Number(data.ai_tickets) || 0,
          left: Number(data.ai_tickets_left) || 0,
          monthly: Number(data.ai_tickets_monthly) || 0,
          resetsAt: data.ai_tickets_reset_at ?? null,
        },
      };
    } catch {
      return LOCKED;
    }
  }

  /**
   * 묻는다 — 글자가 오는 대로 onText(text)를 부르고, 끝난 모양을 돌려준다.
   * { type: "done", tickets } · { type: "refusal" | "error", message } · { type: "aborted" }.
   * 던지지 않는다 — 서버가 막은 것도 error로 돌려준다(안내 문구는 서버 detail).
   */
  async function ask(messages, onText, signal) {
    let response;
    try {
      const token = await auth.getIdToken();
      if (!token) return { type: "error", message: LOGIN_AGAIN };
      response = await fetchImpl(`${apiBase}/v1/ai/chat`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ messages }),
        signal,
      });
    } catch {
      return signal?.aborted ? { type: "aborted" } : { type: "error", message: OFFLINE };
    }
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      const message =
        typeof data?.detail === "string"
          ? data.detail
          : response.status === 422
            ? "질문이 너무 길다냥. 1,000자 안으로 줄여 달라냥."
            : `서버 오류 (${response.status})`;
      return { type: "error", message, status: response.status };
    }
    const reader = response.body?.getReader();
    if (!reader) return { type: "error", message: BROKEN };

    const decoder = new TextDecoder();
    let buffer = "";
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (value) buffer += decoder.decode(value, { stream: true });
        let cut = buffer.indexOf("\n\n");
        while (cut >= 0) {
          const end = readEvent(buffer.slice(0, cut), onText);
          buffer = buffer.slice(cut + 2);
          if (end) {
            reader.cancel().catch(() => undefined);
            return end;
          }
          cut = buffer.indexOf("\n\n");
        }
        if (done) return { type: "error", message: BROKEN };
      }
    } catch {
      return signal?.aborted ? { type: "aborted" } : { type: "error", message: BROKEN };
    }
  }

  /**
   * 단어 카드 칸을 AI로 받는다. { type: "done", fields: { reading, meaning, explanation, example,
   * exampleMeaning }, tickets } · { type: "error", message }. 던지지 않는다.
   */
  async function fill(input) {
    let response;
    try {
      const token = await auth.getIdToken();
      if (!token) return { type: "error", message: LOGIN_AGAIN };
      response = await fetchImpl(`${apiBase}/v1/ai/fill`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          word: input.word,
          meaning: input.meaning,
          example: input.example,
          example_meaning: input.exampleMeaning,
        }),
      });
    } catch {
      return { type: "error", message: FILL_OFFLINE };
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message =
        typeof data?.detail === "string"
          ? data.detail
          : response.status === 422
            ? "단어 · 예문이 너무 길어요. 단어는 100자, 예문은 500자까지예요."
            : `서버 오류 (${response.status})`;
      return { type: "error", message, status: response.status };
    }
    const text = (key) => (typeof data?.[key] === "string" ? data[key] : "");
    return {
      type: "done",
      fields: {
        reading: text("reading"),
        meaning: text("meaning"),
        explanation: text("explanation"),
        example: text("example"),
        exampleMeaning: text("example_meaning"),
        exampleTerm: text("example_term"),
      },
      tickets: toTickets(data?.tickets),
    };
  }

  return { status, ask, fill };
}

/** 사건 하나 — 끝 사건이면 그 모양, 글자면 onText를 부르고 null. */
function readEvent(block, onText) {
  const data = block
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  if (!data) return null;
  let event;
  try {
    event = JSON.parse(data);
  } catch {
    return null;
  }
  if (event.type === "text") {
    if (event.text) onText(event.text);
    return null;
  }
  if (event.type === "done") return { type: "done", tickets: toTickets(event.tickets) };
  if (event.type === "refusal" || event.type === "error") {
    return { type: event.type, message: event.message || BROKEN };
  }
  return null;
}

module.exports = { createAi };
