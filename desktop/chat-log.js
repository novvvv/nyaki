// 채팅 기록 — 로그인하면 냐키 서버(/v1/chat/entries)에 남긴다. 휴대폰(nyaki.kr/app)과 같은 기록이다.
// 로그인하지 않았으면 main.js가 이 맥에만 남기는 history.js를 쓴다 — 둘은 같은 모양으로 부른다
// (list · add · addWord · updateTranslation · markAdded · remove · clear).
//
// - 읽은 것: 사진은 upload-url로 받은 주소(R2)에 바로 올리고, 받은 키(photo_key)를 담아 PUT.
//   번역은 늦게 온다 — 번역 칸만 다시 PUT(서버는 보낸 칸만 덮어쓴다).
// - AI 문답: 답을 다 받으면 한 줄(kind ask). 다음 질문에 같이 보내는 지난 문답도 여기서 온다.
// - 단어장에 넣은 것: 읽은 줄이면 POST /{id}/added(서버가 하나씩 더한다), 직접 넣은 단어는 kind word 한 줄.
// - 같은 줄에 쓰는 일은 id마다 줄을 세운다 — 만들기 전에 번역이 먼저 가지 않게.
// - 처음 로그인한 계정에는 이 맥 기록(history.js)을 한 번 옮긴다(migrate). 이 맥 기록은 지우지 않는다.
//
// 바깥(fetch · 로그인)은 받아서 쓴다 — 가짜로 바꿔 시험할 수 있게.

const fs = require("node:fs");
const path = require("node:path");

/** 서버가 받는 id 모양(api/app/chat/entries.py ENTRY_ID와 같다) */
const ID = /^[A-Za-z0-9_-]{8,80}$/;
/** 서버가 남기는 줄 수 — 불러올 때 이만큼 받는다. */
const SERVER_LIMIT = 200;
/** 칸 길이 한도 — 서버(api/app/chat/routes.py)와 같다. */
const MAX_TEXT = 20_000;
const MAX_QUESTION = 4000;
const MAX_QUOTE = 2000;
/** 한 줄에 적어 두는 "단어장에 넣음" 수 */
const ADDED_LIMIT = 20;
/** 이번 실행에서 찍은 사진을 들고 있는 장수 — 카드 사진을 만들 때 다시 받지 않게. */
const PHOTO_CACHE = 20;

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** 서버 단어 알림 → 화면 모양 */
function fromAdded(item) {
  return {
    bookId: item.book_id,
    bookTitle: item.book_title ?? "",
    wordId: item.word_id,
    term: item.term ?? "",
    meaning: item.meaning ?? "",
    photo: Boolean(item.photo),
    at: item.at,
  };
}

/** 화면 모양 → 서버 단어 알림. 단어장 · 단어 id가 없으면 null. */
function toAdded(record) {
  if (!record || typeof record.bookId !== "string" || !record.bookId) return null;
  if (typeof record.wordId !== "string" || !record.wordId) return null;
  return {
    book_id: record.bookId,
    book_title: String(record.bookTitle ?? "").slice(0, 200),
    word_id: record.wordId,
    term: String(record.term ?? "").slice(0, 500),
    meaning: String(record.meaning ?? "").slice(0, 2000),
    photo: Boolean(record.photo),
    at: record.at || new Date().toISOString(),
  };
}

/** 서버 한 줄 → history.list()와 같은 모양(AI 문답은 kind ask). local은 "기록에 남았다"는 뜻이다. */
function fromServer(item) {
  const base = { id: item.id, createdAt: item.created_at, local: true };
  const added = Array.isArray(item.added) ? item.added.map(fromAdded) : [];
  if (item.kind === "ask") {
    return {
      ...base,
      kind: "ask",
      question: item.question ?? "",
      quote: item.quote ?? null,
      content: item.prompt ?? item.question ?? "",
      text: item.text ?? "",
    };
  }
  if (item.kind === "word") return { ...base, kind: "word", added };
  return {
    ...base,
    kind: "read",
    text: item.text ?? "",
    // 서버에는 옮긴 글만 남는다 — 다시 불러오면 "옮김" 하나로 보인다.
    translation: item.translation ? { status: "ok", text: item.translation, source: item.source_lang ?? null } : null,
    source: item.source_lang ?? null,
    photo: item.photo_url ?? null,
    added,
  };
}

/** Apple 번역 결과 → 서버 칸(옮긴 글이 있을 때만). */
function translationFields(translation) {
  if (translation?.status !== "ok" || typeof translation.text !== "string" || !translation.text.trim()) return null;
  return {
    translation: translation.text.slice(0, MAX_TEXT),
    source_lang: typeof translation.source === "string" ? translation.source.slice(0, 16) : null,
  };
}

function createChatLog({ apiBase, auth, fetchImpl = fetch, movedFile }) {
  const queue = new Map();
  /** 이번 실행에서 찍은 사진(id → JPEG) */
  const photos = new Map();
  /** 마지막으로 받은 사진 주소(id → 주소, 하루 동안 열린다) */
  const photoUrls = new Map();
  /** 옮기는 중이면 그 일 — 한 번에 하나만 */
  let moving = null;

  async function api(method, pathname, body) {
    const token = await auth.getIdToken();
    if (!token) throw new ApiError(401, "로그인이 끝났어요. 다시 로그인해 주세요.");
    const response = await fetchImpl(`${apiBase}${pathname}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new ApiError(response.status, typeof data?.detail === "string" ? data.detail : `서버 오류 (${response.status})`);
    }
    return response.status === 204 ? null : response.json();
  }

  function entryPath(id) {
    if (!ID.test(id)) throw new ApiError(400, "기록 id 모양이 달라요.");
    return `/v1/chat/entries/${id}`;
  }

  function enqueue(id, task) {
    const next = (queue.get(id) ?? Promise.resolve()).catch(() => {}).then(task);
    queue.set(id, next);
    next
      .finally(() => {
        if (queue.get(id) === next) queue.delete(id);
      })
      .catch(() => {});
    return next;
  }

  function keepPhoto(id, jpeg) {
    photos.delete(id);
    photos.set(id, jpeg);
    while (photos.size > PHOTO_CACHE) photos.delete(photos.keys().next().value);
  }

  /** 사진을 R2에 올리고 키를 돌려준다. */
  async function upload(jpeg) {
    const ticket = await api("POST", "/v1/chat/entries/upload-url", { content_type: "image/jpeg", size: jpeg.length });
    // Content-Type은 서명에 들어 있다 — 받은 값 그대로 보낸다.
    const put = await fetchImpl(ticket.upload_url, {
      method: "PUT",
      headers: { "Content-Type": ticket.content_type },
      body: jpeg,
    });
    if (!put.ok) throw new ApiError(put.status, `사진을 올리지 못했어요 (${put.status})`);
    return ticket.key;
  }

  /** 서버 기록 — 오래된 것부터. { items, photoLimit } */
  async function fetchAll() {
    const data = await api("GET", `/v1/chat/entries?limit=${SERVER_LIMIT}`);
    const items = (Array.isArray(data?.items) ? data.items : []).slice().reverse();
    for (const item of items) if (item.photo_url) photoUrls.set(item.id, item.photo_url);
    return { items, photoLimit: typeof data?.photo_limit === "number" ? data.photo_limit : null };
  }

  async function list() {
    const { items } = await fetchAll();
    return items.map(fromServer);
  }

  /** 새로 읽은 것 — { id, createdAt, text, translation, image(JPEG | null) }. 돌려주는 것 — { photo: null }
   *  (화면은 방금 찍은 사진을 그대로 쓴다). 사진만 못 올리면 글은 남긴다. */
  function add(read) {
    return enqueue(read.id, async () => {
      let photoKey = null;
      if (read.image) {
        keepPhoto(read.id, read.image);
        photoKey = await upload(read.image).catch(() => null);
      }
      await api("PUT", entryPath(read.id), {
        kind: "read",
        created_at: read.createdAt,
        text: String(read.text ?? "").slice(0, MAX_TEXT),
        ...(translationFields(read.translation) ?? {}),
        ...(photoKey ? { photo_key: photoKey } : {}),
      });
      return { photo: null };
    });
  }

  /** 번역이 오면 그 칸만. 못 남겨도 조용히 지나간다(말풍선에는 이미 보인다). */
  function updateTranslation(id, translation) {
    const fields = translationFields(translation);
    if (!fields) return Promise.resolve();
    return enqueue(id, () => api("PUT", entryPath(id), fields)).catch(() => {});
  }

  /** 읽은 줄에서 단어장에 넣은 것을 더한다. 돌려주는 것 — 그 줄의 넣은 것 전체(못 적으면 null). */
  function markAdded(id, record) {
    const added = toAdded(record);
    if (!added) return Promise.resolve(null);
    return enqueue(id, async () => {
      const item = await api("POST", `${entryPath(id)}/added`, added);
      return Array.isArray(item?.added) ? item.added.map(fromAdded) : null;
    }).catch(() => null);
  }

  /** 캡처 없이 직접 넣은 단어 — { id, createdAt, added: 한 개 }. */
  function addWord(word) {
    const added = toAdded(word.added);
    if (!added) return Promise.resolve();
    return enqueue(word.id, () =>
      api("PUT", entryPath(word.id), { kind: "word", created_at: word.createdAt, added: [added] }),
    );
  }

  /** AI 문답 — 답을 다 받은 뒤. { id, createdAt, question, quote, prompt, text } */
  function saveAsk(ask) {
    return enqueue(ask.id, () =>
      api("PUT", entryPath(ask.id), {
        kind: "ask",
        created_at: ask.createdAt,
        question: String(ask.question ?? "").slice(0, MAX_QUESTION),
        quote: ask.quote ? String(ask.quote).slice(0, MAX_QUOTE) : null,
        prompt: String(ask.prompt ?? "").slice(0, MAX_TEXT),
        text: String(ask.text ?? "").slice(0, MAX_TEXT),
      }),
    );
  }

  /** 그 줄의 사진(JPEG) — 카드 사진을 만들 때. 없으면 null. */
  async function photoBuffer(id) {
    if (photos.has(id)) return photos.get(id);
    try {
      let url = photoUrls.get(id);
      if (!url) {
        await fetchAll();
        url = photoUrls.get(id);
      }
      if (!url) return null;
      const response = await fetchImpl(url);
      if (!response.ok) return null;
      return Buffer.from(await response.arrayBuffer());
    } catch {
      return null;
    }
  }

  async function remove(id) {
    if (!ID.test(id)) return;
    photos.delete(id);
    photoUrls.delete(id);
    await enqueue(id, () => api("DELETE", entryPath(id)));
  }

  async function clear() {
    await api("DELETE", "/v1/chat/entries");
    photos.clear();
    photoUrls.clear();
  }

  // ── 이 맥 기록 옮기기 ─────────────────────────────────────
  // 옮긴 계정은 movedFile({ uids: [...] })에 적어 두고 다시 옮기지 않는다. 서버에 이미 있는 줄은
  // 건너뛴다 — 도중에 끊겨 다시 옮겨도 사진이 두 번 올라가지 않게. 사진은 서버가 남기는 장수
  // (photo_limit)만큼 최근 것만 올린다(더 올려도 서버가 오래된 것부터 지운다).

  function movedUids() {
    try {
      const data = JSON.parse(fs.readFileSync(movedFile, "utf8"));
      return Array.isArray(data?.uids) ? data.uids : [];
    } catch {
      return [];
    }
  }

  function markMoved(uid) {
    const uids = [...new Set([...movedUids(), uid])];
    fs.mkdirSync(path.dirname(movedFile), { recursive: true });
    const temp = `${movedFile}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ uids }));
    fs.renameSync(temp, movedFile);
  }

  async function moveOne(item, history, withPhoto) {
    if (item.kind === "word") {
      const added = (item.added ?? []).map(toAdded).filter(Boolean).slice(-ADDED_LIMIT);
      if (!added.length) return;
      await api("PUT", entryPath(item.id), { kind: "word", created_at: item.createdAt, added });
      return;
    }
    if (typeof item.text !== "string" || !item.text.trim()) return;
    let photoKey = null;
    if (withPhoto) {
      const file = history.photoFile(item.id);
      if (file) photoKey = await upload(fs.readFileSync(file)).catch(() => null);
    }
    const added = (item.added ?? []).map(toAdded).filter(Boolean).slice(-ADDED_LIMIT);
    await api("PUT", entryPath(item.id), {
      kind: "read",
      created_at: item.createdAt,
      text: item.text.slice(0, MAX_TEXT),
      ...(translationFields(item.translation) ?? {}),
      ...(photoKey ? { photo_key: photoKey } : {}),
      ...(added.length ? { added } : {}),
    });
  }

  /**
   * 이 맥 기록(history.js)을 이 계정으로 한 번 옮긴다. 돌려주는 것 — 옮긴 줄 수(이미 옮겼으면 0).
   * 서버가 받지 않는 줄(모양이 다름 — 4xx)은 건너뛰고, 연결이 끊기면 멈춘 뒤 다음에 이어서 옮긴다.
   */
  function migrate(uid, history) {
    if (!uid || !history) return Promise.resolve(0);
    if (moving) return moving;
    moving = (async () => {
      if (movedUids().includes(uid)) return 0;
      const local = (await history.list()).filter((item) => ID.test(item.id ?? ""));
      if (!local.length) {
        markMoved(uid);
        return 0;
      }
      const { items, photoLimit } = await fetchAll();
      const there = new Set(items.map((item) => item.id));
      const reads = local.filter((item) => item.kind !== "word" && history.photoFile(item.id));
      const keep = photoLimit === null ? reads : photoLimit > 0 ? reads.slice(-photoLimit) : [];
      const photoIds = new Set(keep.map((item) => item.id));
      let moved = 0;
      for (const item of local) {
        if (there.has(item.id)) continue;
        try {
          await moveOne(item, history, photoIds.has(item.id));
          moved += 1;
        } catch (error) {
          if (error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 401) continue;
          throw error;
        }
      }
      markMoved(uid);
      return moved;
    })().finally(() => {
      moving = null;
    });
    return moving;
  }

  return {
    list,
    add,
    addWord,
    updateTranslation,
    markAdded,
    saveAsk,
    photoBuffer,
    remove,
    clear,
    migrate,
  };
}

module.exports = { createChatLog, ApiError };
