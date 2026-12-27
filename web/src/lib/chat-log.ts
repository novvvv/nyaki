import type { ChatEntry, ChatTurn } from "@/lib/api-client";

/**
 * 휴대폰 냐키(nyaki.kr/app) 채팅 기록 — 서버 /v1/chat/entries에 남는 줄을 화면 줄로 다룬다.
 * 맥 냐키(desktop/renderer/renderer.js)와 같은 규칙이라, 맥에서 읽은 글 · 물어본 것과 여기서
 * 물어본 것이 한 기록에 섞여도 같은 모양 · 같은 앞 대화로 이어진다.
 */

/** 질문 한 번에 쓸 수 있는 글자(서버 MAX_QUESTION_CHARS와 같다). */
export const MAX_QUESTION = 1000;

/** AI에게 같이 보내는 지난 문답 수 — 맥과 같다. */
export const HISTORY_EXCHANGES = 4;

/** 읽은 글에 "물어보기"를 누르면 입력칸에 먼저 넣어 두는 질문(맥과 같다). */
export const ASK_DEFAULT = "이게 무슨 뜻이야?";

/** 화면에 그리는 한 줄 — 서버 줄에 지금 상태를 더했다. 아직 서버에 없는 줄은 saved가 false. */
export interface LogEntry extends ChatEntry {
  /** ask: 기다림 · 받는 중 · 다 받음 · 못 받음. 서버에서 온 줄은 늘 done. */
  status: "waiting" | "streaming" | "done" | "failed";
  saved: boolean;
  /** 기록에 못 남겼을 때 같은 작은 안내 */
  note?: string;
}

/** 물어보기로 붙여 둔 읽은 글 — 원문과 (있으면) 번역 */
export interface AskContext {
  text: string;
  translation: string;
}

/** 줄바꿈을 한 칸으로 */
export function joinLines(text: string): string {
  return text.replace(/\s*\n\s*/g, " ").trim();
}

/** 줄을 펴고 max자 넘으면 자른다(맥 shorten과 같다). */
export function shorten(text: string, max: number): string {
  const flat = joinLines(text);
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

/**
 * AI에 보낼 질문 — 붙인 읽은 글이 있으면 위에 적는다. 모두 합쳐 MAX_QUESTION 안으로.
 * 맥(withContext)과 글자 하나까지 같은 꼴이다.
 */
export function withContext(
  question: string,
  context: AskContext | null,
): string {
  if (!context?.text) return question;
  const room = MAX_QUESTION - question.length - 30;
  if (room < 40) return question;
  const original = shorten(context.text, Math.min(600, room));
  let block = `화면에서 읽은 글:\n${original}`;
  const left = room - original.length;
  if (context.translation && left > 40) {
    block += `\n번역:\n${shorten(context.translation, left - 10)}`;
  }
  return `${block}\n\n${question}`;
}

/** 앞 대화 — 끝까지 받은 문답 최근 HISTORY_EXCHANGES개(맥 · 휴대폰 어느 쪽에서 물었든). */
export function askHistory(entries: LogEntry[]): ChatTurn[] {
  return entries
    .filter(
      (entry) =>
        entry.kind === "ask" && entry.status === "done" && entry.prompt,
    )
    .slice(-HISTORY_EXCHANGES)
    .flatMap((entry): ChatTurn[] => [
      { role: "user", content: entry.prompt ?? "" },
      { role: "assistant", content: entry.text },
    ]);
}

/** 새 문답 줄 id — 맥과 같은 꼴(서버는 영문 · 숫자 · -_ 8~80자만 받는다). */
export function newAskId(): string {
  return `ask-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`;
}

/**
 * 서버에서 새로 받은 기록에, 아직 서버에 없는 이 화면의 줄(묻는 중 · 못 받음 · 못 남김)을
 * 시간 순서대로 끼워 넣는다. 같은 id가 서버에 있으면 서버 것을 쓴다.
 */
export function mergeEntries(
  server: LogEntry[],
  local: LogEntry[],
): LogEntry[] {
  const ids = new Set(server.map((entry) => entry.id));
  const pending = local.filter((entry) => !entry.saved && !ids.has(entry.id));
  return [...server, ...pending].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  );
}

/** 날짜가 바뀌는 곳에 "12월 28일 (일)" 줄 */
export function sameDay(a: string, b: string): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

const dayFormat = new Intl.DateTimeFormat("ko", {
  month: "long",
  day: "numeric",
  weekday: "short",
});

export function dayLabel(iso: string): string {
  return dayFormat.format(new Date(iso));
}

const timeFormat = new Intl.DateTimeFormat("ko", {
  hour: "numeric",
  minute: "2-digit",
});

/** 대화 맨 위 시각 — "오늘 오전 3:32", 오늘이 아니면 "12월 20일 (토) 오후 3:12"(맥 냐키와 같다). */
export function introLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const day =
    date.toDateString() === now.toDateString()
      ? "오늘"
      : dayFormat.format(date);
  return `${day} ${timeFormat.format(date)}`;
}

/** 복사할 때 — 서식 기호를 뺀 글(굵게 기호 · 제목 # 없이, 목록은 · 점). 맥 plainAnswer와 같다. */
export function plainAnswer(text: string): string {
  return text
    .split("\n")
    .map((line) =>
      line
        .replace(/^\s*#{1,6}\s+/, "")
        .replace(/^(\s*)[-*•]\s+/, "$1· ")
        .replace(/\*\*(.+?)\*\*/g, "$1"),
    )
    .join("\n");
}
