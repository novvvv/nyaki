// 냐키 단어장(nyaki.kr과 같은 서버)에 단어 넣기 — 채팅의 "단어장에 추가" 화면에서 쓴다.
//
// 웹 단어 추가 폼(web/src/components/word-form.tsx)과 같은 API · 같은 칸이다.
// - 단어장 목록: GET /v1/word-books(지운 것 빼고, 사용자가 정한 순서)
// - 카드 사진을 쓸 수 있는지 · 몇 장까지인지: GET /v1/me/features(card_photos · photo_limit · photos_used)
// - 단어 저장: PUT /v1/word-books/{단어장}/words/{단어}(id는 앱이 정한다 — word-<uuid>)
// - 카드 사진: upload-url로 받은 주소(R2)에 바로 올리고 PUT /v1/words/{단어}/photo로 붙인다.
//   단어가 생긴 뒤라야 붙일 수 있다. 사진만 실패하면 단어는 저장된 채로 알려 준다.
//
// 단어장 시트 · 복습도 같은 서버를 쓴다 — 단어장 목록 · 집계(/v1/word-books/summaries) · 단어
// (/v1/word-books/{단어장}/words), 고른 단어장만 복습(/v1/review/due?book_id=…).
//
// 바깥(fetch · 로그인)은 받아서 쓴다 — 가짜로 바꿔 시험할 수 있게.

const crypto = require("node:crypto");

/** 칸 길이 한도 — 서버(api/app/vocab/schemas.py) · 웹(web/src/lib/word-limits.ts)과 같다. */
const WORD_LIMITS = {
  term: 500,
  pronunciation: 500,
  meaning: 2000,
  example: 2000,
  exampleMeaning: 2000,
  description: 5000,
  tags: 20,
  tag: 50,
};

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function createVocab({ apiBase, auth, fetchImpl = fetch }) {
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

  /**
   * 폼을 그릴 것 — { books: [{ id, title }], cardPhotos, photoLimit, photosUsed }.
   * photoLimit은 무료 장수(유료는 null — 무제한으로 보여 준다).
   * 사진을 쓸 수 있는지 못 알아내면 사진 칸을 닫는다(단어 추가는 그대로 된다).
   */
  async function formData() {
    const [books, features] = await Promise.all([
      api("GET", "/v1/word-books"),
      api("GET", "/v1/me/features").catch(() => null),
    ]);
    return {
      books: books.map((book) => ({ id: book.id, title: book.title })),
      cardPhotos: features?.card_photos === true,
      photoLimit: typeof features?.photo_limit === "number" ? features.photo_limit : null,
      photosUsed: typeof features?.photos_used === "number" ? features.photos_used : 0,
    };
  }

  /** 사진을 R2에 올리고 단어에 붙인다. */
  async function attachPhoto(wordId, photo) {
    const ticket = await api("POST", `/v1/words/${wordId}/photo/upload-url`, {
      content_type: "image/jpeg",
      size: photo.length,
    });
    // Content-Type은 서명에 들어 있다 — 받은 값 그대로 보낸다.
    const put = await fetchImpl(ticket.upload_url, {
      method: "PUT",
      headers: { "Content-Type": ticket.content_type },
      body: photo,
    });
    if (!put.ok) throw new ApiError(put.status, "사진을 올리지 못했어요.");
    await api("PUT", `/v1/words/${wordId}/photo`, { key: ticket.key });
  }

  /**
   * 단어 하나를 넣는다. fields는 화면에서 고친 칸(검사는 화면과 여기 둘 다).
   * photo(Buffer, JPEG)가 있으면 카드 사진으로 붙인다.
   * 돌려주는 것 — { wordId, photoSaved, photoError? }(photoError: 사진만 못 붙였을 때 — 서버가 준
   * 까닭 또는 "").
   */
  async function addWord({ bookId, fields, photo }) {
    const term = String(fields.term ?? "").trim();
    const meaning = String(fields.meaning ?? "").trim();
    if (!term) throw new ApiError(400, "단어를 입력해 주세요.");
    if (!meaning) throw new ApiError(400, "의미를 입력해 주세요.");
    const optional = (value) => String(value ?? "").trim() || null;
    const tags = (Array.isArray(fields.tags) ? fields.tags : [])
      .map((tag) => String(tag).trim())
      .filter((tag) => tag.length > 0);

    const id = `word-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await api("PUT", `/v1/word-books/${encodeURIComponent(bookId)}/words/${id}`, {
      id,
      word_book_id: bookId,
      term,
      meaning,
      pronunciation: optional(fields.pronunciation),
      description: optional(fields.description),
      example: optional(fields.example),
      example_meaning: optional(fields.exampleMeaning),
      image_path: null,
      memorization_status: "unmemorized",
      is_bookmarked: fields.isBookmarked === true,
      tags,
      created_at: now,
      updated_at: now,
      is_deleted: false,
    });

    if (!photo) return { wordId: id, photoSaved: false };
    try {
      await attachPhoto(id, photo);
      return { wordId: id, photoSaved: true };
    } catch (error) {
      // 사진 한도(403 · 하루 한도 429)만 서버가 준 까닭을 덧붙인다. 말은 main.js가 캐릭터 말투로 만든다.
      const reason = error instanceof ApiError && [403, 429].includes(error.status) ? error.message : "";
      return { wordId: id, photoSaved: false, photoError: reason };
    }
  }

  /**
   * 복습 중 즐겨찾기(웹 테스트의 '저장'과 같다) — 단어 카드는 그 단어, 빈칸 카드는 그 노트를 켜고 끈다.
   * card는 toReviewCard 모양. 단어는 서버가 보낸 칸만 바꾸므로(exclude_unset) 꼭 있어야 하는 칸과
   * 즐겨찾기만 보낸다 — 복습 기록 · 사진 · 나머지 칸은 그대로다. updated_at이 지금이라 더 새 수정으로 받는다.
   */
  async function setBookmark(card, on) {
    const book = encodeURIComponent(card.bookId);
    const id = encodeURIComponent(card.wordId);
    if (card.cloze) {
      await api("PUT", `/v1/word-books/${book}/cloze-notes/${id}/bookmark`, { is_bookmarked: on });
      return;
    }
    await api("PUT", `/v1/word-books/${book}/words/${id}`, {
      id: card.wordId,
      word_book_id: card.bookId,
      term: card.term,
      meaning: card.meaning,
      is_bookmarked: on,
      created_at: card.createdAt,
      updated_at: new Date().toISOString(),
    });
  }

  /** 복습할 카드 수 — { total, byBook }. 웹 테스트와 같은 기준(하루 한도 · 단어장)으로 서버가 센다. */
  async function dueCounts() {
    const data = await api("GET", "/v1/review/due/count");
    const byBook = {};
    for (const [id, count] of Object.entries(data?.by_book ?? {})) {
      if (Number.isFinite(count)) byBook[id] = count;
    }
    return { total: typeof data?.total === "number" ? data.total : 0, byBook };
  }

  /**
   * 복습할 단어 수. bookIds(고른 단어장)가 있으면 그 단어장 것만 더한다 — 복습 알림이 고른 단어장
   * 기준으로 센다. null이면 전체.
   */
  async function dueCount(bookIds = null) {
    const { total, byBook } = await dueCounts();
    if (!Array.isArray(bookIds)) return total;
    return bookIds.reduce((sum, id) => sum + (byBook[id] ?? 0), 0);
  }

  /** 오늘 낼 카드 limit장 — 화면이 바로 그릴 모양(toReviewCard)으로. bookIds가 있으면 그 단어장 것만. */
  async function dueCards(limit, bookIds = null) {
    const books = Array.isArray(bookIds) ? bookIds.map((id) => `&book_id=${encodeURIComponent(id)}`).join("") : "";
    const data = await api("GET", `/v1/review/due?limit=${limit}${books}`);
    return (Array.isArray(data?.cards) ? data.cards : []).map(toReviewCard).filter(Boolean);
  }

  /**
   * 단어장 시트 · 복습 단어장 고르기 — [{ id, title, itemCount, masteryRate, due }](사용자가 정한 순서).
   * 집계 · 복습 수를 못 받으면 0으로 그린다(목록은 그대로 보인다).
   */
  /**
   * 단어장 시트 · 복습 단어장 고르기 — { books, folders }.
   * books: [{ id, title, folderId, createdAt, itemCount, masteryRate, due }](서버 순서),
   * folders: [{ id, title, createdAt }](서버 순서). 폴더는 한 단계뿐이다 — 폴더 안에 폴더는 없다.
   */
  async function books() {
    const [list, folderList, summaries, counts] = await Promise.all([
      api("GET", "/v1/word-books"),
      api("GET", "/v1/folders").catch(() => []),
      api("GET", "/v1/word-books/summaries").catch(() => []),
      dueCounts().catch(() => ({ total: 0, byBook: {} })),
    ]);
    const byId = new Map((Array.isArray(summaries) ? summaries : []).map((row) => [row?.word_book_id, row]));
    const folders = (Array.isArray(folderList) ? folderList : [])
      .filter((folder) => folder?.id && !folder.is_deleted)
      .map((folder) => ({ id: folder.id, title: String(folder.title ?? ""), createdAt: folder.created_at ?? null }));
    const folderIds = new Set(folders.map((folder) => folder.id));
    return {
      folders,
      books: (Array.isArray(list) ? list : []).map((book) => {
        const summary = byId.get(book.id);
        return {
          id: book.id,
          title: String(book.title ?? ""),
          // 지워진 폴더에 걸린 단어장은 폴더 밖으로 보여 준다.
          folderId: folderIds.has(book.folder_id) ? book.folder_id : null,
          createdAt: book.created_at ?? null,
          itemCount: Number(summary?.item_count) || 0,
          masteryRate: Number(summary?.mastery_rate) || 0,
          due: counts.byBook[book.id] ?? 0,
        };
      }),
    };
  }

  /**
   * 단어장을 만들거나 고친다(PUT /v1/word-books/{id}) — 웹 단어장 화면과 같다. id가 없으면 새로 만든다
   * (서버가 맨 뒤 자리를 준다). 고칠 때는 보낸 칸만 덮어쓰므로(exclude_unset) 이름 · 폴더만 보내고,
   * 생성 시각은 원래 값을 그대로 보낸다. folderId: 폴더 id, null이면 폴더 밖, undefined면 그대로.
   */
  async function saveBook({ id, title, folderId, createdAt }) {
    const at = new Date().toISOString();
    const bookId = id || `book-${crypto.randomUUID()}`;
    const body = {
      id: bookId,
      title: String(title).trim(),
      created_at: createdAt || at,
      updated_at: at,
      is_deleted: false,
    };
    if (folderId !== undefined) body.folder_id = folderId;
    const saved = await api("PUT", `/v1/word-books/${encodeURIComponent(bookId)}`, body);
    return { id: saved?.id ?? bookId };
  }

  /** 단어장을 지운다(안의 단어 · 카드도 서버가 함께 지운다). */
  async function deleteBook(id) {
    await api("DELETE", `/v1/word-books/${encodeURIComponent(id)}`);
  }

  /** 폴더를 만들거나 이름을 바꾼다(PUT /v1/folders/{id}). 순서는 안 보낸다 — 새 폴더는 맨 뒤, 고치면 그대로. */
  async function saveFolder({ id, title, createdAt }) {
    const at = new Date().toISOString();
    const folderId = id || `folder-${crypto.randomUUID()}`;
    const saved = await api("PUT", `/v1/folders/${encodeURIComponent(folderId)}`, {
      id: folderId,
      title: String(title).trim(),
      created_at: createdAt || at,
      updated_at: at,
      is_deleted: false,
    });
    return { id: saved?.id ?? folderId };
  }

  /** 폴더와 **그 안의 단어장까지** 지운다. 화면이 한 번 더 물은 뒤에 부른다. */
  async function deleteFolder(id) {
    await api("DELETE", `/v1/folders/${encodeURIComponent(id)}`);
  }

  /** 지금 있는 단어장 id — 복습할 단어장 고른 것 중 지워진 것을 거른다. */
  async function bookIds() {
    const list = await api("GET", "/v1/word-books");
    return (Array.isArray(list) ? list : []).map((book) => book?.id).filter((id) => typeof id === "string");
  }

  /** 단어장 하나의 단어 — [{ id, term, pronunciation, meaning }](서버 순서). */
  async function bookWords(bookId) {
    const words = await api("GET", `/v1/word-books/${encodeURIComponent(bookId)}/words`);
    return (Array.isArray(words) ? words : [])
      .filter((word) => word && !word.is_deleted && word.id)
      .map((word) => ({
        id: word.id,
        term: String(word.term ?? ""),
        pronunciation: String(word.pronunciation ?? ""),
        meaning: String(word.meaning ?? ""),
      }));
  }

  /** 채점 묶음(최대 100개)을 보낸다. 같은 id는 서버가 한 번만 센다(재전송해도 된다). */
  async function sendGrades(grades) {
    return api("POST", "/v1/review/grades", { grades });
  }

  /**
   * 기록 화면 — 날짜별 복습 수(최근 reviewedDays일)와 추가 수(최근 addedDays일). 0개인 날은 오지 않는다.
   * 날짜는 이 맥 시간대 기준(웹과 같이 tz_offset을 보낸다 — KST면 540).
   */
  async function dailyStats(reviewedDays, addedDays) {
    const tz = String(-new Date().getTimezoneOffset());
    const [reviewed, added] = await Promise.all([
      api("GET", `/v1/stats/daily-reviewed?days=${reviewedDays}&tz_offset=${tz}`),
      api("GET", `/v1/stats/daily-added?days=${addedDays}&tz_offset=${tz}`),
    ]);
    const rows = (data) =>
      (Array.isArray(data) ? data : [])
        .filter((row) => typeof row?.date === "string" && Number.isFinite(row?.count))
        .map((row) => ({ date: row.date, count: row.count }));
    return { reviewed: rows(reviewed), added: rows(added) };
  }

  /**
   * 기록 화면의 기억 그래프 — 날짜별 외운 카드 수(ok)와 전체 카드 수(cards), 모든 단어장을 더한 값
   * (GET /v1/stats/mastery-history, 최근 days일). 카드가 없던 날은 오지 않는다. 날짜는 이 맥 시간대 기준.
   * [{ date, ok, cards }] — 날짜 순.
   */
  async function memoryStats(days) {
    const tz = String(-new Date().getTimezoneOffset());
    const data = await api("GET", `/v1/stats/mastery-history?days=${days}&tz_offset=${tz}`);
    const byDay = new Map();
    for (const book of Array.isArray(data) ? data : []) {
      for (const point of Array.isArray(book?.points) ? book.points : []) {
        if (typeof point?.date !== "string" || !Number.isFinite(point?.ok) || !Number.isFinite(point?.cards)) continue;
        const sum = byDay.get(point.date) ?? { date: point.date, ok: 0, cards: 0 };
        sum.ok += point.ok;
        sum.cards += point.cards;
        byDay.set(point.date, sum);
      }
    }
    return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * 오늘의 티켓 — 출석 · 오늘 할 일 세 가지 · 남은 AI 티켓(GET /v1/progress).
   * 하루는 오전 5시(KST)에 바뀐다 — 서버가 정한다.
   */
  async function daily() {
    return toDaily(await api("GET", "/v1/progress"));
  }

  /** 출석(POST /v1/attendance) — { first, granted, daily }. 같은 날 다시 불러도 granted만 0이다. */
  async function checkIn() {
    const data = await api("POST", "/v1/attendance", {});
    const tickets = toWallet(data?.tickets);
    return {
      first: data?.first === true,
      granted: Number(data?.granted) || 0,
      attendance: { ...toAttendance(data), reward: tickets?.attendance ?? 0 },
      tickets,
    };
  }

  /** 냐키 쓰다듬기(POST /v1/progress/pet) — { granted, quests, tickets }. granted는 할 일을 다 해 받은 티켓. */
  async function pet() {
    const data = await api("POST", "/v1/progress/pet", {});
    return { granted: Number(data?.granted) || 0, quests: toQuests(data?.quests), tickets: toWallet(data?.tickets) };
  }

  /**
   * 오늘 할 일 보상 효과를 이 맥이 보여 줘도 되나(POST /v1/progress/reward-seen) — { show, amount, tickets }.
   * 복습 채점 · 단어 추가로 서버가 조용히 넣은 보상은 계정에 한 번만 보여 준다 — 가장 먼저 물은 기기
   * 하나(웹 · 휴대폰 · 맥)만 show다. amount는 실제로 받은 장수(가득 차서 0장이면 효과 없음).
   */
  async function rewardSeen() {
    const data = await api("POST", "/v1/progress/reward-seen", {});
    return { show: data?.show === true, amount: Number(data?.amount) || 0, tickets: toWallet(data?.tickets) };
  }

  return {
    formData,
    addWord,
    dueCount,
    dueCounts,
    dueCards,
    setBookmark,
    books,
    saveBook,
    deleteBook,
    saveFolder,
    deleteFolder,
    bookIds,
    bookWords,
    sendGrades,
    dailyStats,
    memoryStats,
    daily,
    checkIn,
    pet,
    rewardSeen,
  };
}

function toAttendance(value) {
  return {
    checkedInToday: value?.checked_in_today === true || value?.checked_in === true,
    streak: Number(value?.streak) || 0,
    nextResetAt: typeof value?.next_reset_at === "string" ? value.next_reset_at : null,
    reward: Number(value?.reward) || 0,
    // 이번 주(월요일 ~ 오늘, 냐키의 하루) 출석한 날 "YYYY-MM-DD" — 기록 화면 '출석'의 점 일곱 개
    week: Array.isArray(value?.week) ? value.week.filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day)) : [],
  };
}

function toQuest(value) {
  const status = ["done", "open", "empty"].includes(value?.status) ? value.status : "open";
  return { status, left: Number(value?.left) || 0 };
}

function toQuests(value) {
  return {
    pet: toQuest(value?.pet),
    addWord: toQuest(value?.add_word),
    review: toQuest(value?.review),
    reward: Number(value?.reward) || 0,
    rewarded: value?.rewarded === true,
    // 실제로 받은 장수 · 아직 어느 기기도 효과를 안 보여 줬나(서버가 계정에 한 번만 보여 주게 센다).
    rewardAmount: Number(value?.reward_amount) || 0,
    rewardUnseen: value?.reward_unseen === true,
  };
}

/** AI 티켓 지갑 — { plan, left, limit, monthly, resetsAt, attendance, quests }. */
function toWallet(value) {
  if (!value || typeof value.left !== "number" || typeof value.limit !== "number") return null;
  return {
    plan: typeof value.plan === "string" ? value.plan : "free",
    left: value.left,
    limit: value.limit,
    monthly: Number(value.monthly) || 0,
    resetsAt: value.resets_at ?? null,
    attendance: Number(value.attendance) || 0,
    quests: Number(value.quests) || 0,
  };
}

/** 출석 · 할 일 · 지갑이 다 와야 카드를 그린다(예전 서버면 null — 카드만 빠진다). */
function toDaily(data) {
  const tickets = toWallet(data?.tickets);
  if (!data?.attendance || !data?.quests || !tickets) return null;
  return { attendance: toAttendance(data.attendance), quests: toQuests(data.quests), tickets };
}

/**
 * 서버 카드(DueCardResponse) → 복습 화면이 그릴 것. 빈칸 카드는 단어가 없고 문장 조각(segments)만 있다.
 * wordId는 채점할 때 보내는 열쇠 — 웹 테스트와 같이 빈칸 카드는 노트 id를 쓴다.
 */
function toReviewCard(card) {
  const word = card?.word ?? null;
  const cloze = card?.cloze ?? null;
  if (!card?.id || (!word && !cloze)) return null;
  return {
    id: card.id,
    kind: card.kind,
    wordId: word?.id ?? cloze?.note_id ?? card.id,
    // 즐겨찾기를 보낼 때 쓴다 — 단어장, 지금 즐겨찾기인지, 단어를 만든 시각(단어 저장에 꼭 필요한 칸).
    bookId: card.word_book_id || word?.word_book_id || "",
    isBookmarked: (word ? word.is_bookmarked : cloze?.is_bookmarked) === true,
    createdAt: word?.created_at ?? null,
    term: word?.term ?? "",
    meaning: word?.meaning ?? "",
    pronunciation: word?.pronunciation ?? "",
    example: word?.example ?? "",
    exampleMeaning: word?.example_meaning ?? "",
    photoUrl: word?.photo_url ?? null,
    cloze: cloze
      ? {
          front: cloze.front ?? "",
          back: cloze.back ?? "",
          segments: (Array.isArray(cloze.segments) ? cloze.segments : []).map((segment) => ({
            text: String(segment?.text ?? ""),
            blank: segment?.blank === true,
            hint: segment?.hint ?? null,
          })),
        }
      : null,
  };
}

module.exports = { createVocab, ApiError, WORD_LIMITS };
