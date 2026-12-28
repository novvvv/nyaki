import type {
  ClozeNote,
  Folder,
  Word,
  WordBook,
  WordBookInput,
  WordInput,
} from "./types";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

type ApiFolder = {
  id: string;
  title: string;
  sort_order: number | null;
  created_at: string;
  updated_at: string;
};

type ApiWordBook = {
  id: string;
  title: string;
  folder_id: string | null;
  sort_order: number | null;
  description: string | null;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
};

type ApiWord = {
  id: string;
  word_book_id: string;
  term: string;
  meaning: string;
  pronunciation: string | null;
  description: string | null;
  example: string | null;
  example_meaning: string | null;
  image_path: string | null;
  /** 카드 사진(유료) — 서버가 서명한 주소. 예전 서버는 안 보낸다. */
  photo_url?: string | null;
  memorization_status: "unmemorized" | "memorized";
  is_bookmarked: boolean;
  tags: string[];
  srs_interval_days: number;
  srs_learning_step: number | null;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
};

function toWordBook(value: ApiWordBook): WordBook {
  return {
    id: value.id,
    title: value.title,
    folderId: value.folder_id ?? undefined,
    sortOrder: value.sort_order ?? undefined,
    description: value.description ?? undefined,
    createdAt: value.created_at,
    updatedAt: value.updated_at,
    words: [],
  };
}

function toWord(value: ApiWord): Word {
  return {
    id: value.id,
    wordBookId: value.word_book_id,
    term: value.term,
    meaning: value.meaning,
    pronunciation: value.pronunciation ?? undefined,
    description: value.description ?? undefined,
    example: value.example ?? undefined,
    exampleMeaning: value.example_meaning ?? undefined,
    photoUrl: value.photo_url ?? null,
    memorizationStatus: value.memorization_status,
    srsIntervalDays: value.srs_interval_days ?? 0,
    srsLearningStep: value.srs_learning_step ?? null,
    isBookmarked: value.is_bookmarked ?? false,
    tags: value.tags ?? [],
    createdAt: value.created_at,
    updatedAt: value.updated_at,
    isDeleted: value.is_deleted,
  };
}

/** 서버가 실패로 답한 요청. status로 다시 보내도 될지 가른다(채점 보내기). */
export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(
  path: string,
  token: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  if (!response.ok) throw await errorFrom(response);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

/** 실패한 답에서 사람이 읽을 말을 꺼낸다. */
async function errorFrom(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => null);
  // 422(입력 검사)는 detail이 목록이다 — 그대로 넣으면 "[object Object]"가 뜬다.
  const detail =
    typeof body?.detail === "string"
      ? body.detail
      : response.status === 422
        ? "입력한 내용이 너무 길거나 형식이 맞지 않아요."
        : null;
  return new ApiError(detail ?? "서버 요청에 실패했습니다.", response.status);
}

function now() {
  return new Date().toISOString();
}

function toFolder(value: ApiFolder): Folder {
  return {
    id: value.id,
    title: value.title,
    sortOrder: value.sort_order ?? undefined,
    createdAt: value.created_at,
    updatedAt: value.updated_at,
  };
}

export async function listFolders(token: string): Promise<Folder[]> {
  const folders = await request<ApiFolder[]>("/v1/folders", token);
  return folders.map(toFolder);
}

export async function putFolder(
  token: string,
  id: string,
  title: string,
  options: { sortOrder?: number; createdAt?: string } = {},
): Promise<Folder> {
  const timestamp = now();
  const folder = await request<ApiFolder>(`/v1/folders/${id}`, token, {
    method: "PUT",
    body: JSON.stringify({
      id,
      title: title.trim(),
      ...(options.sortOrder !== undefined
        ? { sort_order: options.sortOrder }
        : {}),
      // 그대로 덮어쓰므로(exclude_unset), now()를 보내면 생성 시각이 바뀐다.
      created_at: options.createdAt ?? timestamp,
      updated_at: timestamp,
      is_deleted: false,
    }),
  });
  return toFolder(folder);
}

/** 폴더와 **그 안의 단어장까지** 지운다. 화면이 미리 알려준 뒤에 부른다. */
export async function removeFolder(token: string, id: string): Promise<void> {
  await request<void>(`/v1/folders/${id}`, token, { method: "DELETE" });
}

export async function listBooks(token: string): Promise<WordBook[]> {
  const books = await request<ApiWordBook[]>("/v1/word-books", token);
  return Promise.all(
    books.map(async (book) => {
      const words = await request<ApiWord[]>(
        `/v1/word-books/${book.id}/words`,
        token,
      );
      return { ...toWordBook(book), words: words.map(toWord) };
    }),
  );
}

export async function putBook(
  token: string,
  id: string,
  input: WordBookInput,
  // 수정할 때는 원래 생성 시각을 그대로 보내야 한다. 서버는 보낸 필드를
  // 그대로 덮어쓰므로(exclude_unset), now()를 보내면 생성 시각이 바뀐다.
  createdAt = now(),
): Promise<WordBook> {
  const timestamp = now();
  const book = await request<ApiWordBook>(`/v1/word-books/${id}`, token, {
    method: "PUT",
    body: JSON.stringify({
      id,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      // 안 보내면 서버가 기존 값을 유지한다(exclude_unset).
      ...(input.sortOrder !== undefined ? { sort_order: input.sortOrder } : {}),
      // null은 "폴더 밖으로 꺼내기"라 undefined와 구분해서 보낸다.
      ...(input.folderId !== undefined ? { folder_id: input.folderId } : {}),
      created_at: createdAt,
      updated_at: timestamp,
      is_deleted: false,
    }),
  });
  return toWordBook(book);
}

type ApiClozeNote = {
  id: string;
  word_book_id: string;
  text: string;
  /** 예전 서버는 안 보낸다 */
  is_bookmarked?: boolean;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
};

function toClozeNote(value: ApiClozeNote): ClozeNote {
  return {
    id: value.id,
    wordBookId: value.word_book_id,
    text: value.text,
    isBookmarked: value.is_bookmarked ?? false,
    createdAt: value.created_at,
    updatedAt: value.updated_at,
  };
}

export interface BookSummary {
  wordBookId: string;
  /** 단어 + 빈칸 노트 */
  itemCount: number;
  cardCount: number;
  masteryRate: number;
  /**
   * 암기 단계별 카드 수 — 새 카드 · 학습 중 · 1일 · 3일 · 1주 · 1달+ 순(6칸).
   * 다음 복습 간격으로 나눈 것이고, 앞 둘이 X, 나머지가 OK다.
   */
  stages: number[];
}

/** 단어장별 집계. 숫자는 서버가 센다 — 클라이언트가 각자 세면 값이 갈린다. */
export async function fetchBookSummaries(
  token: string,
): Promise<Record<string, BookSummary>> {
  const rows = await request<
    {
      word_book_id: string;
      item_count: number;
      card_count: number;
      mastery_rate: number;
      stages?: number[];
    }[]
  >("/v1/word-books/summaries", token);

  return Object.fromEntries(
    rows.map((row) => [
      row.word_book_id,
      {
        wordBookId: row.word_book_id,
        itemCount: row.item_count,
        cardCount: row.card_count,
        masteryRate: row.mastery_rate,
        // 새 서버 배포 전에는 오지 않는다. 비어 있으면 곡선에서 뺀다.
        stages: row.stages ?? [],
      },
    ]),
  );
}

export interface DailyAdded {
  /** YYYY-MM-DD, 보낸 시차 기준 */
  date: string;
  count: number;
}

/**
 * 날짜별 추가 개수. 단어와 빈칸 노트를 합친 수다.
 *
 * 항목을 전부 받아와서 세지 않는 이유는 차트에 필요한 게 날짜와 개수뿐이라서다 —
 * 빈칸 노트를 받아오면 문장 전체가 딸려 온다.
 *
 * 시차를 보내는 이유: 저장은 UTC지만 "며칠에 추가했나"는 로컬 날짜다.
 * getTimezoneOffset()은 KST에서 -540을 주므로 부호를 뒤집어 보낸다.
 */
export async function fetchDailyAdded(
  token: string,
  days?: number,
): Promise<DailyAdded[]> {
  const params = new URLSearchParams({
    tz_offset: String(-new Date().getTimezoneOffset()),
  });
  if (days !== undefined) params.set("days", String(days));
  return request<DailyAdded[]>(`/v1/stats/daily-added?${params}`, token);
}

/** 하루치 복습 수. count는 카드 수(같은 카드를 여러 번 채점해도 1개)다. */
export interface DailyReviewed extends DailyAdded {
  /** 넘긴 횟수(채점 기록 그대로). 예전 서버는 안 보낸다 — 없으면 카드 수로 본다. */
  reviews?: number;
}

/**
 * 날짜별 복습 수(최근 days일) — 카드 수와 넘긴 횟수.
 * 0개인 날은 오지 않는다 — 빈 날짜는 화면이 채운다. 시차는 fetchDailyAdded와 같다.
 */
export async function fetchDailyReviewed(
  token: string,
  days: number,
): Promise<DailyReviewed[]> {
  const params = new URLSearchParams({
    days: String(days),
    tz_offset: String(-new Date().getTimezoneOffset()),
  });
  return request<DailyReviewed[]>(`/v1/stats/daily-reviewed?${params}`, token);
}

/** 그날 끝의 암기 카드 수(ok)와 전체 카드 수(cards). */
export interface MasteryPoint {
  /** YYYY-MM-DD, 보낸 시차 기준 */
  date: string;
  ok: number;
  cards: number;
  /** 장기 기억 — ok 가운데 다음 복습이 한 달 이상 남은 카드. 예전 서버는 안 보낸다. */
  long?: number;
  /**
   * 기준별 장기 기억 — 키 "5" · "14" · "30"마다 ok 가운데 다음 복습까지
   * 그 일수 이상 남은 카드 수. 메인 곡선의 기준 칩이 쓴다. 예전 서버는 안 보낸다.
   */
  spans?: Record<string, number>;
}

/**
 * 단어장별 날짜별 암기 추이(최근 days일). 단어장 id → 날짜순 점들.
 * 카드가 없던 날은 빠진다. 마지막 점(오늘)은 지금 암기율과 같다.
 * 비율이 아니라 개수로 받는 이유: 그룹은 단어장들을 더한 뒤 나눠야 맞다.
 */
export async function fetchMasteryHistory(
  token: string,
  days: number,
): Promise<Record<string, MasteryPoint[]>> {
  const params = new URLSearchParams({
    days: String(days),
    tz_offset: String(-new Date().getTimezoneOffset()),
  });
  const rows = await request<{ word_book_id: string; points: MasteryPoint[] }[]>(
    `/v1/stats/mastery-history?${params}`,
    token,
  );
  return Object.fromEntries(rows.map((row) => [row.word_book_id, row.points]));
}

export async function fetchClozeNotes(
  token: string,
  wordBookId: string,
): Promise<ClozeNote[]> {
  const notes = await request<ApiClozeNote[]>(
    `/v1/word-books/${wordBookId}/cloze-notes`,
    token,
  );
  return notes.map(toClozeNote);
}

export async function putClozeNote(
  token: string,
  wordBookId: string,
  id: string,
  text: string,
  createdAt = now(),
): Promise<ClozeNote> {
  const note = await request<ApiClozeNote>(
    `/v1/word-books/${wordBookId}/cloze-notes/${id}`,
    token,
    {
      method: "PUT",
      body: JSON.stringify({
        id,
        word_book_id: wordBookId,
        text: text.trim(),
        created_at: createdAt,
        updated_at: now(),
        is_deleted: false,
      }),
    },
  );
  return toClozeNote(note);
}

/**
 * 노트 저장(즐겨찾기)만 켜고 끈다 — 테스트 화면의 저장 버튼.
 *
 * putClozeNote로는 못 한다. 테스트 화면은 노트 원문이 없고(서버가 조각으로 잘라
 * 보낸다), 원문 없이 보내면 노트가 지워진다. putClozeNote는 이 칸을 보내지
 * 않으므로 편집해도 저장 표시는 그대로 남는다.
 */
export async function setClozeNoteBookmark(
  token: string,
  wordBookId: string,
  id: string,
  isBookmarked: boolean,
): Promise<ClozeNote> {
  const note = await request<ApiClozeNote>(
    `/v1/word-books/${wordBookId}/cloze-notes/${id}/bookmark`,
    token,
    {
      method: "PUT",
      body: JSON.stringify({ is_bookmarked: isBookmarked }),
    },
  );
  return toClozeNote(note);
}

export async function removeClozeNote(
  token: string,
  wordBookId: string,
  id: string,
): Promise<void> {
  await request<unknown>(
    `/v1/word-books/${wordBookId}/cloze-notes/${id}`,
    token,
    { method: "DELETE" },
  );
}

export async function putWord(
  token: string,
  wordBookId: string,
  id: string,
  input: WordInput,
  createdAt = now(),
): Promise<Word> {
  const tags = (input.tags ?? [])
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
  const word = await request<ApiWord>(
    `/v1/word-books/${wordBookId}/words/${id}`,
    token,
    {
      method: "PUT",
      body: JSON.stringify({
        id,
        word_book_id: wordBookId,
        term: input.term.trim(),
        meaning: input.meaning.trim(),
        pronunciation: input.pronunciation?.trim() || null,
        description: input.description?.trim() || null,
        example: input.example?.trim() || null,
        example_meaning: input.exampleMeaning?.trim() || null,
        image_path: null,
        memorization_status: input.memorizationStatus ?? "unmemorized",
        is_bookmarked: input.isBookmarked ?? false,
        tags,
        created_at: createdAt,
        updated_at: now(),
        is_deleted: false,
      }),
    },
  );
  return toWord(word);
}

export async function removeWord(
  token: string,
  wordBookId: string,
  wordId: string,
): Promise<void> {
  await request<void>(`/v1/word-books/${wordBookId}/words/${wordId}`, token, {
    method: "DELETE",
  });
}

/** 이 계정이 쓸 수 있는 기능. 화면은 이 값으로만 연다 — 막는 건 서버다. */
export interface Features {
  /** 카드 사진 — false면 사진 저장소가 꺼진 서버다. */
  cardPhotos: boolean;
  /** 사진을 붙일 수 있는 카드 수. null이면 무제한(유료). */
  photoLimit: number | null;
  /** 지금 사진이 붙어 있는 카드 수 */
  photosUsed: number;
  /** 요금제 */
  plan: Plan;
  /** 냐키 AI — 서버에 AI가 켜져 있으면 누구나 true(티켓이 있으면 쓴다). */
  aiChat: boolean;
  /** AI 티켓 — aiChat이 false면 모두 0 · null이다. */
  aiTickets: AiTickets;
}

/** 요금제 — 무료 · Pro · Max. */
export type Plan = "free" | "pro" | "max";

function toPlan(value: string | undefined): Plan {
  return value === "pro" || value === "max" ? value : "free";
}

/**
 * 냐키 AI 티켓. 질문 한 번(끝까지 받은 답)에 한 장.
 * 출석 · 오늘 할 일로 받고, 유료는 매달 채워진다. 받는 건 보유 상한까지만 쌓인다.
 */
export interface AiTickets {
  /** 보유 상한(무료 30 · Pro 300 · Max 600) */
  limit: number;
  /** 남은 장수 */
  left: number;
  /** 매달 채우는 장수(무료 0) */
  monthly: number;
  /** 다음에 매달 장수가 들어오는 때(ISO). 무료는 null. */
  resetsAt: string | null;
}

type ApiTickets = {
  limit: number;
  left: number;
  monthly?: number;
  resets_at: string | null;
};

function toTickets(value: ApiTickets): AiTickets {
  return {
    limit: value.limit,
    left: value.left,
    monthly: value.monthly ?? 0,
    resetsAt: value.resets_at,
  };
}

export async function fetchFeatures(token: string): Promise<Features> {
  const value = await request<{
    card_photos: boolean;
    photo_limit?: number | null;
    photos_used?: number;
    plan?: string;
    ai_chat?: boolean;
    ai_tickets?: number;
    ai_tickets_left?: number;
    ai_tickets_monthly?: number;
    ai_tickets_reset_at?: string | null;
  }>("/v1/me/features", token);
  return {
    cardPhotos: value.card_photos,
    photoLimit: value.photo_limit ?? null,
    photosUsed: value.photos_used ?? 0,
    plan: toPlan(value.plan),
    aiChat: value.ai_chat ?? false,
    aiTickets: {
      limit: value.ai_tickets ?? 0,
      left: value.ai_tickets_left ?? 0,
      monthly: value.ai_tickets_monthly ?? 0,
      resetsAt: value.ai_tickets_reset_at ?? null,
    },
  };
}

/** AI 채팅에 보내는 말 하나. 마지막은 늘 지금 묻는 질문(user)이다. */
export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/** AI 답이 끝난 모양. done이면 티켓 한 장을 썼다(tickets는 쓴 뒤 남은 값). */
export type ChatEnd =
  | { type: "done"; tickets: AiTickets | null }
  | { type: "refusal" | "error"; message: string };

const CHAT_BROKEN = "답이 중간에 끊겼다냥. 티켓은 그대로니 다시 물어봐 달라냥.";

/**
 * 냐키에게 묻는다 — 답 글자가 오는 대로 onText로 넘기고, 끝난 모양을 돌려준다.
 * 서버가 처음부터 막으면(티켓 없음 · 너무 빠름 · AI 꺼짐) ApiError를 던진다.
 * signal로 끊으면 fetch처럼 AbortError가 난다.
 */
export async function streamChat(
  token: string,
  messages: ChatTurn[],
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<ChatEnd> {
  const response = await fetch(`${apiBaseUrl}/v1/ai/chat`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messages }),
    signal,
  });
  if (!response.ok) throw await errorFrom(response);
  const reader = response.body?.getReader();
  if (!reader) return { type: "error", message: CHAT_BROKEN };

  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: true });
    // 한 사건은 "data: {...}" 줄 + 빈 줄
    let cut = buffer.indexOf("\n\n");
    while (cut >= 0) {
      const end = chatEvent(buffer.slice(0, cut), onText);
      buffer = buffer.slice(cut + 2);
      if (end) {
        void reader.cancel().catch(() => undefined);
        return end;
      }
      cut = buffer.indexOf("\n\n");
    }
    if (done) return { type: "error", message: CHAT_BROKEN };
  }
}

/** 사건 하나를 읽는다. 끝 사건이면 그 모양을, 글자면 onText를 부르고 null. */
function chatEvent(
  block: string,
  onText: (text: string) => void,
): ChatEnd | null {
  const data = block
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  if (!data) return null;
  let event: {
    type?: string;
    text?: string;
    message?: string;
    tickets?: ApiTickets;
  };
  try {
    event = JSON.parse(data);
  } catch {
    return null;
  }
  if (event.type === "text") {
    if (event.text) onText(event.text);
    return null;
  }
  if (event.type === "done") {
    return {
      type: "done",
      tickets: event.tickets ? toTickets(event.tickets) : null,
    };
  }
  if (event.type === "refusal" || event.type === "error") {
    return { type: event.type, message: event.message ?? CHAT_BROKEN };
  }
  return null;
}

/** 'AI로 채우기'에 보내는 칸. 서식 기호는 빼고 보낸다. */
export interface WordFillInput {
  word: string;
  meaning: string;
  example: string;
  exampleMeaning: string;
}

/** AI가 채운 칸. 어느 칸을 실제로 바꿀지는 화면이 정한다. tickets는 쓴 뒤 남은 값. */
export interface WordFill {
  reading: string;
  meaning: string;
  explanation: string;
  example: string;
  exampleMeaning: string;
  tickets: AiTickets;
}

/**
 * 단어장에 추가 폼의 'AI로 채우기' — 채운 칸이 있을 때만 티켓 한 장.
 * 막히거나(티켓 없음 · 너무 빠름) 못 채우면 ApiError(서버 문구)를 던진다.
 */
export async function fillWord(
  token: string,
  input: WordFillInput,
): Promise<WordFill> {
  const value = await request<{
    reading: string;
    meaning: string;
    explanation: string;
    example: string;
    example_meaning: string;
    tickets: ApiTickets;
  }>("/v1/ai/fill", token, {
    method: "POST",
    body: JSON.stringify({
      word: input.word,
      meaning: input.meaning,
      example: input.example,
      example_meaning: input.exampleMeaning,
    }),
  });
  return {
    reading: value.reading,
    meaning: value.meaning,
    explanation: value.explanation,
    example: value.example,
    exampleMeaning: value.example_meaning,
    tickets: toTickets(value.tickets),
  };
}

/** '사진으로 넣기'(실험)가 사진에서 읽은 단어 하나. 책에 없는 칸은 빈 문자열(읽기만 냐키가 채운다). */
export interface ScannedWord {
  word: string;
  reading: string;
  meaning: string;
  example: string;
  exampleMeaning: string;
  /** 예문 속에서 단어가 쓰인 부분(예문 글자 그대로, 없으면 빈 문자열) */
  exampleTerm: string;
}

/** 보낼 사진 — 화면이 줄여 만든 파일 내용(base64, data: 머리 없이)과 형식 */
export interface ScanPhoto {
  data: string;
  mediaType: "image/jpeg" | "image/png" | "image/webp";
}

/**
 * 휴대폰 단어장의 '사진으로 넣기'(실험) — 단어장 페이지 사진 한 장을 냐키가 읽는다.
 * 단어를 하나라도 읽었을 때만 티켓 한 장. 저장은 하지 않는다(고른 것만 createWord로).
 * 막히거나(티켓 없음 · 너무 빠름) 못 읽으면 ApiError(서버 문구)를 던진다.
 */
export async function scanWordPage(
  token: string,
  photo: ScanPhoto,
): Promise<{ words: ScannedWord[]; tickets: AiTickets }> {
  const value = await request<{
    words: {
      word: string;
      reading: string;
      meaning: string;
      example: string;
      example_meaning: string;
      example_term: string;
    }[];
    tickets: ApiTickets;
  }>("/v1/ai/scan", token, {
    method: "POST",
    body: JSON.stringify({ image: photo.data, media_type: photo.mediaType }),
  });
  return {
    words: value.words.map((item) => ({
      word: item.word,
      reading: item.reading,
      meaning: item.meaning,
      example: item.example,
      exampleMeaning: item.example_meaning,
      exampleTerm: item.example_term,
    })),
    tickets: toTickets(value.tickets),
  };
}

/**
 * 카드 사진 올리기 — 서버에 5분짜리 주소를 받아 R2에 바로 올리고, 단어에 붙인다.
 * 사진 파일은 우리 서버를 거치지 않는다.
 */
export async function uploadWordPhoto(
  token: string,
  wordId: string,
  photo: Blob,
): Promise<Word> {
  const ticket = await request<{
    upload_url: string;
    key: string;
    content_type: string;
  }>(`/v1/words/${wordId}/photo/upload-url`, token, {
    method: "POST",
    body: JSON.stringify({ content_type: photo.type, size: photo.size }),
  });
  // Content-Type은 서명에 들어 있다 — 받은 값 그대로 보낸다.
  const put = await fetch(ticket.upload_url, {
    method: "PUT",
    headers: { "Content-Type": ticket.content_type },
    body: photo,
  });
  if (!put.ok) throw new Error("사진을 올리지 못했어요. 잠시 후 다시 시도해 주세요.");
  const word = await request<ApiWord>(`/v1/words/${wordId}/photo`, token, {
    method: "PUT",
    body: JSON.stringify({ key: ticket.key }),
  });
  return toWord(word);
}

export async function removeWordPhoto(
  token: string,
  wordId: string,
): Promise<Word> {
  const word = await request<ApiWord>(`/v1/words/${wordId}/photo`, token, {
    method: "DELETE",
  });
  return toWord(word);
}

// =============== ✨ removeWordBook API ✨ =============== //
// feat
//     - 단어장 제거 API 
// parameter 
//     - token: string -> Firebase login JWT 
//     - wordBookId: string -> 단어장 ID 
// url 
//     - /v1/word-books/${workBookId}
//     - method : DELETE 
// ========================================================= //

export async function removeWordBook(
  token: string,
  wordBookId: string,
): Promise<void> {
  await request<void>(`/v1/word-books/${wordBookId}`, token, {
    method: "DELETE",
  });
}

// ==================== 복습 ====================

export type ReviewGrade = "again" | "good";

export interface ReviewGradeItem {
  /** 클라이언트가 만든 고유 id. 재전송해도 서버가 한 번만 반영하게 하는 열쇠다. */
  id: string;
  wordId: string;
  /** 어느 카드를 채점했는지. 없으면 서버가 recognition으로 본다. */
  cardId?: string;
  grade: ReviewGrade;
  reviewedAt: string;
}

export interface GradePreview {
  againSeconds: number;
  goodSeconds: number;
}

export interface ClozeSegment {
  text: string;
  /** 지금 묻는 빈칸 자리 */
  blank: boolean;
  hint?: string;
}

export interface ClozeFace {
  noteId: string;
  /**
   * 문장 조각. 빈칸 자리를 **그 자리에서** 답으로 바꾸려면 위치를 알아야 한다.
   * 파싱은 서버가 한 번만 한다 — 웹·앱이 각자 하면 렌더가 갈린다.
   */
  segments: ClozeSegment[];
  /** 테스트 중 저장한 노트인가. 예전 서버는 안 보낸다. */
  isBookmarked: boolean;
}

export interface DueCard {
  /** `{출처 id}:{kind}` */
  id: string;
  /** 단어 카드는 recognition·recall, 빈칸 카드는 c1·c2 … */
  kind: string;
  sourceType: "word" | "cloze";
  /** 이 카드가 속한 단어장. 빈칸 카드는 단어가 없어 서버가 알려준다. */
  wordBookId: string;
  /** 단어 카드면 채워진다. */
  word?: Word;
  /** 빈칸 카드면 채워진다. */
  cloze?: ClozeFace;
  /** 버튼에 띄울 다음 간격. 서버가 SM-2로 계산한 값이다. */
  preview: GradePreview;
}

export interface DueWords {
  cards: DueCard[];
}

/**
 * 오늘 낼 카드. bookIds를 주면 그 단어장 카드만 서버가 고른다(휴대폰 냐키 복습의 단어장 고르기).
 * 주지 않으면 모든 단어장이다.
 */
export async function fetchDueWords(
  token: string,
  limit: number,
  bookIds?: readonly string[],
): Promise<DueWords> {
  const books = (bookIds ?? [])
    .map((id) => `&book_id=${encodeURIComponent(id)}`)
    .join("");
  const body = await request<{
    cards: {
      id: string;
      kind: string;
      source_type: "word" | "cloze";
      word_book_id: string;
      word: ApiWord | null;
      cloze: {
        note_id: string;
        segments: { text: string; blank: boolean; hint: string | null }[];
        is_bookmarked?: boolean;
      } | null;
      preview: { again_seconds: number; good_seconds: number };
    }[];
  }>(`/v1/review/due?limit=${limit}${books}`, token);

  return {
    cards: (body.cards ?? []).map((card) => ({
      id: card.id,
      kind: card.kind,
      sourceType: card.source_type ?? "word",
      wordBookId: card.word_book_id ?? card.word?.word_book_id ?? "",
      word: card.word ? toWord(card.word) : undefined,
      cloze: card.cloze
        ? {
            noteId: card.cloze.note_id,
            segments: (card.cloze.segments ?? []).map((segment) => ({
              text: segment.text,
              blank: segment.blank,
              hint: segment.hint ?? undefined,
            })),
            isBookmarked: card.cloze.is_bookmarked ?? false,
          }
        : undefined,
      preview: {
        againSeconds: card.preview.again_seconds,
        goodSeconds: card.preview.good_seconds,
      },
    })),
  };
}

export interface DueCounts {
  total: number;
  /** 단어장 id → due 개수. due가 0인 단어장은 들어있지 않다. */
  byBook: Record<string, number>;
}

/**
 * 복습 대상 개수만 받아온다.
 *
 * /v1/review/due는 한 번에 최대 200개라 응답 길이로 개수를 세면 201개부터
 * 틀린다. 이쪽은 서버가 COUNT만 하므로 상한이 없다.
 */
export async function fetchDueCounts(token: string): Promise<DueCounts> {
  const body = await request<{ total: number; by_book: Record<string, number> }>(
    "/v1/review/due/count",
    token,
  );
  return { total: body.total, byBook: body.by_book };
}

export interface Progress {
  /** 하루에 새로 배울 단어 수 — 안키의 "새 카드/일" */
  dailyNewLimit: number;
  /** 하루 복습 상한 — 안키의 "최대 복습량/일". 9999면 사실상 무제한 */
  dailyReviewLimit: number;
  /** 학습 단계(분). 빈 배열이면 단계 없이 바로 일 단위로 간다 */
  learningSteps: number[];
  /** 재학습 단계(분) — 복습 카드가 틀렸을 때 */
  relearningSteps: number[];
  /** 마지막 단계를 통과했을 때의 간격(일) */
  graduatingIntervalDays: number;
  /** 출석 상태. 서버가 아직 안 보내면(배포 전) undefined */
  attendance?: Attendance;
  /** 오늘 할 일 세 가지. 서버가 아직 안 보내면 undefined */
  quests?: Quests;
  /** AI 티켓 지갑. 서버가 아직 안 보내면 undefined */
  tickets?: Wallet;
}

export interface Attendance {
  checkedInToday: boolean;
  /** 오늘까지 연속 출석 일수. 오늘 출석 전이면 어제까지로 센다 */
  streak: number;
  /** 다음 출석이 열리는 시각(KST 오전 5시, ISO). 화면은 "오전 5시에 다시 받을 수 있어요"로 보여 준다 */
  nextResetAt: string;
  /** 출석하면 받는 티켓(무료 1 · Pro 5 · Max 10) */
  reward: number;
  /** 이번 주(월요일 ~ 오늘, 냐키의 하루) 출석한 날 "YYYY-MM-DD". 예전 서버는 안 보낸다 — 빈 목록 */
  week: string[];
}

type ApiAttendance = {
  checked_in_today: boolean;
  streak: number;
  next_reset_at: string;
  reward?: number;
  week?: string[];
};

function toAttendance(value: ApiAttendance): Attendance {
  return {
    checkedInToday: value.checked_in_today,
    streak: value.streak,
    nextResetAt: value.next_reset_at,
    reward: value.reward ?? 0,
    week: value.week ?? [],
  };
}

/** 오늘 할 일 하나. done: 했다 / open: 아직 / empty: 지금은 할 수 없다(복습할 카드 0장). */
export interface Quest {
  status: "done" | "open" | "empty";
  /** 복습하기: 지금 낼 카드 수(화면은 안 쓴다 — 한 장만 채점해도 된다) */
  left: number;
}

/** 오늘 할 일 — 냐키 쓰다듬기 · 단어 추가하기 · 복습하기(한 장이라도 채점). 다 하면 서버가 바로 reward장을 넣는다. */
export interface Quests {
  pet: Quest;
  addWord: Quest;
  review: Quest;
  reward: number;
  /** 오늘 보상을 이미 받았나 */
  rewarded: boolean;
  /** 오늘 실제로 넣은 장수(가득 차 있었으면 0) — 효과에는 이 숫자를 쓴다 */
  rewardAmount: number;
  /**
   * 받았는데 아직 어느 기기도 효과를 보여 주지 않았다. 보여 주기 전에 claimRewardEffect로
   * 먼저 잡는다 — 잡은 한 기기만 보여 준다(웹 · 휴대폰 · 맥 어디서든 계정에 한 번).
   */
  rewardUnseen: boolean;
}

type ApiQuests = {
  pet: Quest;
  add_word: Quest;
  review: Quest;
  reward: number;
  rewarded: boolean;
  reward_amount?: number;
  reward_unseen?: boolean;
};

function toQuests(value: ApiQuests): Quests {
  return {
    pet: value.pet,
    addWord: value.add_word,
    review: value.review,
    reward: value.reward,
    rewarded: value.rewarded,
    rewardAmount: value.reward_amount ?? 0,
    rewardUnseen: value.reward_unseen ?? false,
  };
}

/** AI 티켓 지갑 — 남은 장수와 받는 규칙. */
export interface Wallet extends AiTickets {
  plan: Plan;
  /** 출석 · 오늘 할 일 보상 장수 */
  attendance: number;
  quests: number;
}

type ApiWallet = ApiTickets & {
  plan: string;
  attendance: number;
  quests: number;
};

function toWallet(value: ApiWallet): Wallet {
  return {
    ...toTickets(value),
    plan: toPlan(value.plan),
    attendance: value.attendance,
    quests: value.quests,
  };
}

type ApiProgress = {
  daily_new_limit: number;
  daily_review_limit: number;
  learning_steps: number[];
  relearning_steps: number[];
  graduating_interval_days: number;
  attendance?: ApiAttendance;
  quests?: ApiQuests;
  tickets?: ApiWallet;
};

function toProgress(value: ApiProgress): Progress {
  return {
    dailyNewLimit: value.daily_new_limit,
    dailyReviewLimit: value.daily_review_limit,
    learningSteps: value.learning_steps,
    relearningSteps: value.relearning_steps,
    graduatingIntervalDays: value.graduating_interval_days,
    attendance: value.attendance ? toAttendance(value.attendance) : undefined,
    quests: value.quests ? toQuests(value.quests) : undefined,
    tickets: value.tickets ? toWallet(value.tickets) : undefined,
  };
}

export interface CheckInResult {
  /** 이번에 처음 출석했나. 처음인데 granted가 0이면 티켓이 가득 찬 것이다 */
  first: boolean;
  /** 이번 요청으로 받은 티켓. 이미 출석했거나 가득 찼으면 0 */
  granted: number;
  /** 서버가 정한 출석 날짜(냐키의 하루, YYYY-MM-DD) */
  date: string;
  tickets: Wallet;
  attendance: Attendance;
}

/**
 * 오늘 출석한다. 다시 불러도 안전하다(같은 날이면 granted 0).
 *
 * 날짜를 보내지 않는다 — "오늘"은 서버가 자기 시각(KST 오전 5시에 바뀐다)으로
 * 정한다. 기기 시계를 바꿔도 하루 한 번이다.
 */
export async function checkIn(token: string): Promise<CheckInResult> {
  const body = await request<{
    checked_in: boolean;
    first: boolean;
    granted: number;
    date: string;
    streak: number;
    next_reset_at: string;
    week?: string[];
    tickets: ApiWallet;
  }>("/v1/attendance", token, { method: "POST" });
  const tickets = toWallet(body.tickets);
  return {
    first: body.first,
    granted: body.granted,
    date: body.date,
    tickets,
    attendance: {
      checkedInToday: body.checked_in,
      streak: body.streak,
      nextResetAt: body.next_reset_at,
      reward: tickets.attendance,
      week: body.week ?? [],
    },
  };
}

export interface PetResult {
  /** 이걸로 오늘 할 일을 다 해서 받은 티켓(대부분 0) */
  granted: number;
  quests: Quests;
  tickets: Wallet;
}

/** 냐키 쓰다듬기 — 오늘 할 일 하나. 다시 불러도 안전하다. */
export async function petNyaki(token: string): Promise<PetResult> {
  const body = await request<{
    granted: number;
    quests: ApiQuests;
    tickets: ApiWallet;
  }>("/v1/progress/pet", token, { method: "POST" });
  return {
    granted: body.granted,
    quests: toQuests(body.quests),
    tickets: toWallet(body.tickets),
  };
}

export interface RewardClaim {
  /** 이 기기가 효과를 보여 준다. 다른 기기가 먼저 잡았거나 보여 줄 게 없으면 false */
  show: boolean;
  /** 보여 줄 장수(실제로 넣은 장수) */
  amount: number;
  tickets: Wallet;
}

/**
 * 오늘 할 일 보상 효과를 이 기기가 보여 줘도 되나(POST /v1/progress/reward-seen).
 * 채점 · 단어 저장으로 조용히 들어간 보상을 계정에 한 번만 보여 주려고, 띄우기 전에 부른다.
 */
export async function claimRewardEffect(token: string): Promise<RewardClaim> {
  const body = await request<{
    show: boolean;
    amount: number;
    tickets: ApiWallet;
  }>("/v1/progress/reward-seen", token, { method: "POST" });
  return {
    show: body.show,
    amount: body.amount,
    tickets: toWallet(body.tickets),
  };
}

export async function fetchProgress(token: string): Promise<Progress> {
  return toProgress(await request<ApiProgress>("/v1/progress", token));
}

export interface SettingsInput {
  dailyNewLimit?: number;
  dailyReviewLimit?: number;
  /** "1,10" 또는 "1 10". 빈 문자열이면 단계를 끈다. */
  learningSteps?: string;
  relearningSteps?: string;
  graduatingIntervalDays?: number;
}

/** 학습 설정 변경. 보낸 항목만 바뀐다. */
export async function updateSettings(
  token: string,
  settings: SettingsInput,
): Promise<Progress> {
  const body: Record<string, number | string> = {};
  const { dailyNewLimit, dailyReviewLimit } = settings;
  if (dailyNewLimit !== undefined) body.daily_new_limit = dailyNewLimit;
  if (dailyReviewLimit !== undefined) body.daily_review_limit = dailyReviewLimit;
  if (settings.learningSteps !== undefined)
    body.learning_steps = settings.learningSteps;
  if (settings.relearningSteps !== undefined)
    body.relearning_steps = settings.relearningSteps;
  if (settings.graduatingIntervalDays !== undefined)
    body.graduating_interval_days = settings.graduatingIntervalDays;

  return toProgress(
    await request<ApiProgress>("/v1/progress/settings", token, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  );
}

function gradesBody(grades: ReviewGradeItem[]) {
  return JSON.stringify({
    grades: grades.map((g) => ({
      id: g.id,
      word_id: g.wordId,
      ...(g.cardId ? { card_id: g.cardId } : {}),
      grade: g.grade,
      reviewed_at: g.reviewedAt,
    })),
  });
}

export async function pushGrades(
  token: string,
  grades: ReviewGradeItem[],
): Promise<{ applied: number; skipped: number; missing: number }> {
  return request("/v1/review/grades", token, {
    method: "POST",
    body: gradesBody(grades),
  });
}

/**
 * 탭이 닫히는 중에도 채점 결과를 보낸다.
 *
 * `navigator.sendBeacon`은 커스텀 헤더를 못 붙여서 Authorization 토큰을 실을 수
 * 없다. `keepalive`는 헤더를 붙일 수 있고 페이지가 사라진 뒤에도 전송이 이어진다.
 * 본문 64KB 제한이 있는데 채점 100개는 10KB도 안 된다.
 *
 * 응답을 기다리지 않는다 — 중복은 서버가 id로 걸러내므로 나중에 다시 보내도 안전하다.
 */
export function pushGradesBeacon(
  token: string,
  grades: ReviewGradeItem[],
): void {
  void fetch(`${apiBaseUrl}/v1/review/grades`, {
    method: "POST",
    keepalive: true,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: gradesBody(grades),
  }).catch(() => {});
}

// =============== 단어 묶음 담기 =============== //

export interface PackImport {
  id: string;
  packId: string;
  wordBookId: string;
  wordCount: number;
  importedAt: string;
}

type ApiPackImport = {
  id: string;
  pack_id: string;
  word_book_id: string;
  word_count: number;
  imported_at: string;
};

function toPackImport(value: ApiPackImport): PackImport {
  return {
    id: value.id,
    packId: value.pack_id,
    wordBookId: value.word_book_id,
    wordCount: value.word_count,
    importedAt: value.imported_at,
  };
}

export interface PackImportInput {
  /** 담기 기록 id. 재전송 때 같은 값을 보내야 서버가 중복을 알아본다. */
  id: string;
  packId: string;
  wordBookId: string;
  /** 새 단어장으로 담을 때만. 없으면 wordBookId의 기존 단어장에 담는다. */
  newBook?: { title: string; folderId: string | null };
  words: {
    id: string;
    term: string;
    pronunciation?: string;
    meaning: string;
    example?: string;
    exampleMeaning?: string;
  }[];
}

/**
 * 묶음을 단어장에 담는다. 단어장 생성 · 단어 추가 · 기록이 서버에서 한 번에
 * 처리돼, 실패하면 아무것도 남지 않는다.
 */
export async function importPack(
  token: string,
  input: PackImportInput,
): Promise<PackImport> {
  const timestamp = now();
  const record = await request<ApiPackImport>("/v1/pack-imports", token, {
    method: "POST",
    body: JSON.stringify({
      id: input.id,
      pack_id: input.packId,
      word_book_id: input.wordBookId,
      ...(input.newBook
        ? {
            word_book: {
              id: input.wordBookId,
              title: input.newBook.title.trim(),
              folder_id: input.newBook.folderId,
              created_at: timestamp,
              updated_at: timestamp,
            },
          }
        : {}),
      words: input.words.map((word) => ({
        id: word.id,
        word_book_id: input.wordBookId,
        term: word.term,
        pronunciation: word.pronunciation ?? null,
        meaning: word.meaning,
        example: word.example ?? null,
        example_meaning: word.exampleMeaning ?? null,
        created_at: timestamp,
        updated_at: timestamp,
      })),
    }),
  });
  return toPackImport(record);
}

/** 내가 담은 묶음. 담은 단어장이 지워진 것은 서버가 뺀다. */
export async function fetchPackImports(token: string): Promise<PackImport[]> {
  const records = await request<ApiPackImport[]>("/v1/pack-imports", token);
  return records.map(toPackImport);
}

// =============== 회원 탈퇴 =============== //

/**
 * 회원 탈퇴. 서버가 내 데이터를 전부 지우고 Firebase 계정까지 지운다.
 * 되돌릴 수 없다 — 화면이 두 번 확인받은 뒤에 부른다.
 */
export async function deleteAccount(token: string): Promise<void> {
  await request<void>("/v1/account", token, { method: "DELETE" });
}

// =============== 맥 냐키 앱 로그인 =============== //

/**
 * 맥 냐키 앱으로 로그인을 넘길 일회용 code(2분 · 한 번). challenge는 앱이 만든
 * verifier의 SHA-256(base64url) — verifier를 가진 앱만 이 code를 쓸 수 있다.
 */
export async function createDesktopLoginCode(
  token: string,
  challenge: string,
): Promise<string> {
  const body = await request<{ code: string; expires_in: number }>(
    "/v1/desktop-login/codes",
    token,
    { method: "POST", body: JSON.stringify({ challenge }) },
  );
  return body.code;
}

// =============== 냐키 채팅 기록(맥 · 휴대폰이 같이 본다) =============== //

/** 그 줄에서 단어장에 넣은 단어 하나 */
export interface ChatAddedWord {
  bookId: string;
  bookTitle: string;
  wordId: string;
  term: string;
  meaning: string;
  /** 카드 사진도 같이 붙었나 */
  photo: boolean;
  at: string;
}

/**
 * 채팅 기록 한 줄. read: 맥에서 읽은 글(사진 · 원문 · 번역), ask: AI 문답(질문 · 답),
 * word: 단어장에 넣었다는 알림(added).
 */
export interface ChatEntry {
  id: string;
  kind: "read" | "ask" | "word";
  createdAt: string;
  /** read: 읽은 글자 · ask: 답 · word: 빈 글 */
  text: string;
  translation: string | null;
  sourceLang: string | null;
  photoUrl: string | null;
  /** 남길 수 있는 사진 수를 넘어 사진만 지운 줄 */
  photoRemoved: boolean;
  /** ask: 입력한 질문 · 붙인 읽은 글(짧게) · AI에 보낸 질문 전체 */
  question: string | null;
  quote: string | null;
  prompt: string | null;
  added: ChatAddedWord[];
}

type ApiChatEntry = {
  id: string;
  kind: "read" | "ask" | "word";
  created_at: string;
  text: string;
  translation: string | null;
  source_lang: string | null;
  photo_url: string | null;
  photo_removed: boolean;
  question: string | null;
  quote: string | null;
  prompt: string | null;
  added: {
    book_id: string;
    book_title: string;
    word_id: string;
    term: string;
    meaning: string;
    photo: boolean;
    at: string;
  }[];
};

function toChatEntry(value: ApiChatEntry): ChatEntry {
  return {
    id: value.id,
    kind: value.kind,
    createdAt: value.created_at,
    text: value.text,
    translation: value.translation,
    sourceLang: value.source_lang,
    photoUrl: value.photo_url,
    photoRemoved: value.photo_removed,
    question: value.question,
    quote: value.quote,
    prompt: value.prompt,
    added: value.added.map((item) => ({
      bookId: item.book_id,
      bookTitle: item.book_title,
      wordId: item.word_id,
      term: item.term,
      meaning: item.meaning,
      photo: item.photo,
      at: item.at,
    })),
  };
}

/** 최근 limit줄을 **오래된 것부터** 돌려준다(서버는 최근 것부터 준다). */
export async function listChatEntries(
  token: string,
  limit = 100,
): Promise<ChatEntry[]> {
  const body = await request<{ items: ApiChatEntry[]; photo_limit: number }>(
    `/v1/chat/entries?limit=${limit}`,
    token,
  );
  return body.items.map(toChatEntry).reverse();
}

export interface ChatAskInput {
  id: string;
  createdAt: string;
  question: string;
  quote: string | null;
  prompt: string;
  text: string;
}

/** 끝까지 받은 AI 문답을 기록에 남긴다. 같은 id로 다시 보내도 안전하다(덮어쓴다). */
export async function saveChatAsk(
  token: string,
  input: ChatAskInput,
): Promise<ChatEntry> {
  const value = await request<ApiChatEntry>(
    `/v1/chat/entries/${encodeURIComponent(input.id)}`,
    token,
    {
      method: "PUT",
      body: JSON.stringify({
        kind: "ask",
        created_at: input.createdAt,
        question: input.question,
        quote: input.quote,
        prompt: input.prompt,
        text: input.text,
      }),
    },
  );
  return toChatEntry(value);
}

/** 기록 한 줄을 지운다(사진도 같이). 없는 줄이어도 조용히 끝난다. */
export async function deleteChatEntry(
  token: string,
  id: string,
): Promise<void> {
  await request<void>(`/v1/chat/entries/${encodeURIComponent(id)}`, token, {
    method: "DELETE",
  });
}

/** 기록을 모두 지운다(맥 · 휴대폰에서 보던 것 모두). */
export async function clearChatEntries(token: string): Promise<void> {
  await request<void>("/v1/chat/entries", token, { method: "DELETE" });
}

function toApiAdded(added: ChatAddedWord) {
  return {
    book_id: added.bookId,
    book_title: added.bookTitle.slice(0, 200),
    word_id: added.wordId,
    term: added.term.slice(0, 500),
    meaning: added.meaning.slice(0, 2000),
    photo: added.photo,
    at: added.at,
  };
}

/** 캡처 없이 직접 넣은 단어 — 냐키 알림 한 줄(kind word)로 남긴다. */
export async function saveChatWord(
  token: string,
  input: { id: string; createdAt: string; added: ChatAddedWord },
): Promise<ChatEntry> {
  const value = await request<ApiChatEntry>(
    `/v1/chat/entries/${encodeURIComponent(input.id)}`,
    token,
    {
      method: "PUT",
      body: JSON.stringify({
        kind: "word",
        created_at: input.createdAt,
        added: [toApiAdded(input.added)],
      }),
    },
  );
  return toChatEntry(value);
}

/** 읽은 줄에서 단어장에 넣은 단어를 그 줄에 더한다(서버가 하나씩 더한다 — 맥과 같이 넣어도 안 덮는다). */
export async function addChatAdded(
  token: string,
  id: string,
  added: ChatAddedWord,
): Promise<ChatEntry> {
  const value = await request<ApiChatEntry>(
    `/v1/chat/entries/${encodeURIComponent(id)}/added`,
    token,
    { method: "POST", body: JSON.stringify(toApiAdded(added)) },
  );
  return toChatEntry(value);
}

// ---------- 휴대폰 복습 알림(웹 푸시) — /v1/push ----------

/** 알리는 때 — 정한 시각(매일 그 시각들, 처음엔 오후 6시) 또는 간격마다 */
export type PushMode = "times" | "every";

export interface PushSettings {
  enabled: boolean;
  mode: PushMode;
  /** 그 기기 시각으로 "HH:MM", 이른 순 */
  times: string[];
  everyMinutes: number;
  quiet: boolean;
  nextAt: string | null;
}

interface ApiPushSettings {
  enabled: boolean;
  // 정한 시각이 생기기 전 서버는 mode · times를 안 보낸다 — 그때는 간격이었다
  mode?: PushMode;
  times?: string[];
  every_minutes: number;
  quiet: boolean;
  next_at: string | null;
}

function toPushSettings(value: ApiPushSettings): PushSettings {
  return {
    enabled: value.enabled,
    mode: value.mode ?? "every",
    times: value.times?.length ? value.times : ["18:00"],
    everyMinutes: value.every_minutes,
    quiet: value.quiet,
    nextAt: value.next_at,
  };
}

/** 알림을 켤 수 있는 서버인지와 구독에 쓸 공개 키. */
export async function getPushKey(
  token: string,
): Promise<{ enabled: boolean; publicKey: string }> {
  const body = await request<{ enabled: boolean; public_key: string }>(
    "/v1/push/key",
    token,
  );
  return { enabled: body.enabled, publicKey: body.public_key };
}

/** 이 기기(endpoint)가 지금 내 계정으로 알림을 받는지. */
export async function getPushSubscription(
  token: string,
  endpoint: string,
): Promise<PushSettings> {
  const body = await request<ApiPushSettings>(
    `/v1/push/subscription?endpoint=${encodeURIComponent(endpoint)}`,
    token,
  );
  return toPushSettings(body);
}

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  mode: PushMode;
  times: string[];
  everyMinutes: number;
  quiet: boolean;
}

/** 켜기 · 알리는 때 바꾸기. 같은 기기면 같은 줄을 고친다. 시각은 이 기기 시간대로 센다. */
export async function savePushSubscription(
  token: string,
  input: PushSubscriptionInput,
): Promise<PushSettings> {
  const body = await request<ApiPushSettings>("/v1/push/subscription", token, {
    method: "PUT",
    body: JSON.stringify({
      endpoint: input.endpoint,
      keys: input.keys,
      mode: input.mode,
      times: input.times,
      every_minutes: input.everyMinutes,
      quiet: input.quiet,
      tz_offset: -new Date().getTimezoneOffset(),
    }),
  });
  return toPushSettings(body);
}

/** 끄기. 없는 기기여도 조용히 끝난다. */
export async function deletePushSubscription(
  token: string,
  endpoint: string,
): Promise<void> {
  await request<void>(
    `/v1/push/subscription?endpoint=${encodeURIComponent(endpoint)}`,
    token,
    { method: "DELETE" },
  );
}
