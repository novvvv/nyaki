import {
  pushGrades,
  pushGradesBeacon,
  type ReviewGradeItem,
} from "@/lib/api-client";

/**
 * 웹 테스트의 채점 보내기 — 1장마다 바로 보낸다(docs/ARCHITECTURE.md §4.5).
 *
 * 채점은 먼저 이 브라우저 저장소(localStorage)에 적고, 서버가 받았다고 답한 것만 지운다.
 * 테스트 도중 사이트 안의 다른 화면으로 가도, 탭을 닫아도, 보내다 실패해도 채점이 남아 있다가
 * 다음에 다시 간다. 전에는 세션이 끝날 때 메모리에서 한 번에 보내서, 도중에 메인으로 가면
 * 그때까지 푼 채점이 통째로 사라졌다.
 *
 * - **요청은 한 번에 하나.** 보내는 동안 쌓인 채점은 끝난 뒤 한 번에(최대 100개씩) 보낸다.
 *   순서가 섞이면 SM-2가 다른 결과를 낸다.
 * - **두 번 가도 괜찮다.** 서버가 채점 id로 이미 받은 것을 걸러 낸다. 그래서 탭이 가려질 때
 *   보내는 예비 전송이 보내는 중인 요청과 겹쳐도 된다.
 * - **계정마다 따로 적는다.** 같은 브라우저에서 다른 계정으로 로그인해도 남의 채점을 보내지 않는다.
 */

const PREFIX = "nyaki.pendingGrades.";
/** 서버가 한 요청에 받는 채점 수 상한(ReviewGradesRequest). */
const MAX_PER_REQUEST = 100;
/** 그보다 오래 못 보냈으면 무언가 크게 잘못된 것이다 — 저장소를 다 채우지 않게 오래된 것부터 버린다. */
const MAX_STORED = 5000;
/** 실패하면 이만큼 기다렸다가 다시 보낸다(마지막 값을 되풀이). 화면이 열려 있는 동안만. */
const RETRY_MS = [5_000, 15_000, 60_000];
/** 다시 보내도 받지 않을 내용이라는 답 — 붙들고 있으면 뒤의 채점까지 막힌다. */
const REJECTED = new Set([400, 413, 422]);

type GetToken = () => Promise<string | null>;

let current: { owner: string; getToken: GetToken } | null = null;
let sending: Promise<void> | null = null;
let failures = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
/** 마지막으로 받은 로그인 토큰 — 탭이 닫힐 때는 토큰을 새로 받을 틈이 없다. */
let lastToken: { owner: string; token: string } | null = null;
let listening = false;
/** 저장소를 못 쓰는 브라우저(사생활 보호 모드 등) — 이 화면이 열려 있는 동안만 메모리에 둔다. */
const fallback = new Map<string, ReviewGradeItem[]>();

function isItem(value: unknown): value is ReviewGradeItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.wordId === "string" &&
    (item.grade === "again" || item.grade === "good") &&
    typeof item.reviewedAt === "string"
  );
}

function load(owner: string): ReviewGradeItem[] {
  const memory = fallback.get(owner);
  if (memory) return [...memory];
  try {
    const raw = window.localStorage.getItem(PREFIX + owner);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isItem) : [];
  } catch {
    return [];
  }
}

function save(owner: string, items: ReviewGradeItem[]) {
  const kept = items.slice(-MAX_STORED);
  if (fallback.has(owner)) {
    fallback.set(owner, kept);
    return;
  }
  try {
    if (kept.length === 0) window.localStorage.removeItem(PREFIX + owner);
    else window.localStorage.setItem(PREFIX + owner, JSON.stringify(kept));
  } catch {
    fallback.set(owner, kept);
  }
}

function remove(owner: string, ids: Set<string>) {
  save(
    owner,
    load(owner).filter((item) => !ids.has(item.id)),
  );
}

function scheduleRetry() {
  failures += 1;
  clearTimeout(retryTimer);
  const delay = RETRY_MS[Math.min(failures, RETRY_MS.length) - 1];
  retryTimer = setTimeout(() => {
    retryTimer = undefined;
    if (current) void sendGrades(current.owner, current.getToken);
  }, delay);
}

async function run(owner: string, getToken: GetToken) {
  for (;;) {
    // 매번 다시 읽는다 — 보내는 동안 새로 채점한 것도 이어서 간다.
    const batch = load(owner).slice(0, MAX_PER_REQUEST);
    if (batch.length === 0) return;

    const token = await getToken().catch(() => null);
    if (!token) {
      scheduleRetry();
      return;
    }
    lastToken = { owner, token };

    try {
      await pushGrades(token, batch);
    } catch (error) {
      const status =
        typeof error === "object" && error !== null && "status" in error
          ? Number(error.status)
          : 0;
      if (!REJECTED.has(status)) {
        // 네트워크 · 로그인 · 서버 문제 — 남겨 두고 나중에 다시.
        scheduleRetry();
        return;
      }
    }
    remove(owner, new Set(batch.map((item) => item.id)));
    failures = 0;
  }
}

/** 탭이 가려지거나 닫힐 때 — 남은 채점을 기다리지 않고 보낸다(keepalive). */
function onHide(event: Event) {
  if (event.type === "visibilitychange" && document.visibilityState !== "hidden")
    return;
  if (!current || !lastToken || lastToken.owner !== current.owner) return;
  const batch = load(current.owner).slice(0, MAX_PER_REQUEST);
  if (batch.length > 0) pushGradesBeacon(lastToken.token, batch);
}

function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener("pagehide", onHide);
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("online", () => {
    if (current) void sendGrades(current.owner, current.getToken);
  });
}

/**
 * 적어 둔 채점을 보낸다. 보내는 중이면 그 요청이 끝난 뒤 이어서 보낸다.
 * 테스트 화면을 열 때도 부른다 — 지난번에 못 보낸 것이 있으면 그때 간다.
 */
export function sendGrades(owner: string, getToken: GetToken): Promise<void> {
  current = { owner, getToken };
  listen();
  if (sending) return sending;
  clearTimeout(retryTimer);
  retryTimer = undefined;
  sending = run(owner, getToken).finally(() => {
    sending = null;
    // 다른 계정으로 바뀌었으면 그쪽 것도 보낸다.
    if (current && current.owner !== owner)
      void sendGrades(current.owner, current.getToken);
  });
  return sending;
}

/** 채점 하나를 적고 바로 보낸다. */
export function recordGrade(
  owner: string,
  getToken: GetToken,
  item: ReviewGradeItem,
): Promise<void> {
  save(owner, [...load(owner), item]);
  return sendGrades(owner, getToken);
}

/** 아직 서버가 받았다고 답하지 않은 채점 수 — 테스트용. */
export function pendingGradeCount(owner: string): number {
  return load(owner).length;
}
