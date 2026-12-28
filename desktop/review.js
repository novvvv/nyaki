// 복습 — 웹 테스트와 같은 서버 기록(/v1/review/*)을 맥에서도 쓴다. 맥에서 채점해도 웹 통계에 들어간다.
//
// 알림: 1분마다 깨어나 설정(reviewRemind · reviewMode · reviewTimes · reviewEvery분 · reviewQuiet)을 본다.
// - 정한 시각(times, 처음 값 — 오후 6시): 맥 시각으로 다음 정한 시각이 지났으면 복습할 단어 수를 센다.
//   켤 때 · 시각을 바꿀 때 지금 뒤의 시각부터 센다(켜기 전에 지난 시각은 알리지 않는다).
// - 간격마다(every): 지난 확인에서 간격만큼 지났으면 센다. 켠 뒤 처음은 1분 뒤. 밤에는 쉬기를 켜면
//   밤 11시~아침 8시에는 세지 않는다.
// 어느 쪽이든 있으면 onDue(total). 맥이 잠든 동안은 타이머도 멈춰서 깨어난 뒤 한 번만 알린다.
//
// 카드: 랜덤 섞기(reviewShuffle)를 켜면 오늘 복습할 카드를 최대 200장 받아 그중에서 무작위로 고르고,
// 끄면 오래 밀린 순서 그대로. 어느 쪽이든 이번에 이미 본 카드(exclude)는 다시 내지 않는다
// — 더 하기를 눌렀을 때 채점이 아직 서버에 닿지 않았어도 같은 카드가 또 나오지 않게.
// 단어장: 복습할 단어장(reviewBooks)을 골랐으면 카드도 알림 숫자도 그 단어장 것만(null이면 전체,
// 빈 목록이면 낼 카드가 없다). 고른 단어장이 웹에서 지워졌으면 빼고, 다 지워졌으면 전체로 돌린다
// (onBooksChanged로 설정에 남긴다) — 지운 단어장 때문에 카드가 영영 안 나오지 않게.
//
// 채점: 보내기 전에 outbox 파일에 적어 두고 보낸다 — 보내다 실패하거나 앱을 꺼도 다음에 다시 보낸다
// (웹 grade-outbox와 같다). 서버가 id로 겹침을 거르니 두 번 보내도 한 번만 센다.

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { ApiError } = require("./vocab");

const TICK_MS = 60_000;
const FIRST_CHECK_MS = 60_000;
const QUIET_FROM = 23;
const QUIET_UNTIL = 8;
/** 서버 /v1/review/grades가 한 번에 받는 개수 */
const SEND_MAX = 100;
/** 랜덤 섞기 — 이만큼 받아 그 안에서 고른다(오늘 복습할 카드가 더 많으면 오래 밀린 200장 안에서). */
const SHUFFLE_POOL = 200;
const GRADES = ["again", "good"];

function isQuietHour(date) {
  const hour = date.getHours();
  return hour >= QUIET_FROM || hour < QUIET_UNTIL;
}

/** at(ms) 뒤에 오는 가장 이른 정한 시각(ms, 맥 시각) — 오늘 남은 게 없으면 내일 첫 시각. */
function nextTimeAt(at, times) {
  let best = Infinity;
  for (const time of times) {
    const [hour, minute] = time.split(":").map(Number);
    const when = new Date(at);
    when.setHours(hour, minute, 0, 0);
    if (when.getTime() <= at) when.setDate(when.getDate() + 1);
    best = Math.min(best, when.getTime());
  }
  return best;
}

/**
 * 받은 카드에서 이번에 낼 limit장. 이미 본 카드(exclude의 id)는 빼고, shuffle이면 무작위로 골라 섞는다.
 * @param {{ id: string }[]} cards
 * @param {{ limit: number, exclude?: string[], shuffle?: boolean, random?: () => number }} options
 */
function pickCards(cards, { limit, exclude = [], shuffle = false, random = Math.random }) {
  const seen = new Set(exclude);
  const left = cards.filter((card) => !seen.has(card.id));
  if (shuffle) {
    for (let i = left.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [left[i], left[j]] = [left[j], left[i]];
    }
  }
  return left.slice(0, limit);
}

function validGrade(item) {
  return (
    item &&
    typeof item.id === "string" &&
    typeof item.word_id === "string" &&
    GRADES.includes(item.grade) &&
    typeof item.reviewed_at === "string"
  );
}

/**
 * @param {{
 *   vocab: { dueCount: (bookIds: string[] | null) => Promise<number>, dueCards: (limit: number, bookIds: string[] | null) => Promise<object[]>, bookIds: () => Promise<string[]>, sendGrades: (grades: object[]) => Promise<unknown> },
 *   isLoggedIn: () => boolean,
 *   getPrefs: () => { reviewRemind: boolean, reviewEvery: number, reviewQuiet: boolean, reviewShuffle: boolean, reviewBooks: string[] | null },
 *   onDue: (total: number) => void,
 *   onBooksChanged?: (books: string[] | null) => void,
 *   file: string,
 *   now?: () => number,
 * }} options
 */
function createReview({ vocab, isLoggedIn, getPrefs, onDue, onBooksChanged = () => {}, file, now = () => Date.now() }) {
  let timer = null;
  let firstCheckAt = 0;
  /** 마지막으로 센(또는 복습을 끝낸) 때 — null이면 아직 한 번도 세지 않았다 */
  let lastCheck = null;
  let checking = false;
  // 정한 시각 — 지금 쓰는 시각 목록("08:30,18:00")과 그다음 차례(ms). 알림을 끄거나 로그아웃하거나
  // 간격으로 바꾸면 비워서, 다시 켤 때 지난 시각을 한꺼번에 알리지 않고 지금 뒤의 시각부터 센다.
  let timesPlan = null;
  let nextTimesAt = Infinity;
  let outbox = readOutbox();
  let sending = null;

  function readOutbox() {
    try {
      const saved = JSON.parse(fs.readFileSync(file, "utf8"));
      return Array.isArray(saved) ? saved.filter(validGrade) : [];
    } catch {
      return [];
    }
  }

  function writeOutbox() {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(outbox));
    } catch (error) {
      console.warn("채점 기록을 저장하지 못했어요.", error);
    }
  }

  /**
   * 복습할 단어장 — 고른 것 중 지금 있는 것만(다 지워졌으면 null — 전체). 바뀌면 onBooksChanged.
   * 단어장 목록을 못 받으면 고른 그대로 쓴다(서버가 없는 단어장은 알아서 뺀다).
   */
  async function chosenBooks() {
    const books = getPrefs().reviewBooks ?? null;
    if (!Array.isArray(books) || books.length === 0) return books;
    let have;
    try {
      have = new Set(await vocab.bookIds());
    } catch {
      return books;
    }
    const kept = books.filter((id) => have.has(id));
    const next = kept.length > 0 ? kept : null;
    if (next === null || next.length !== books.length) onBooksChanged(next);
    return next;
  }

  /** 복습할 단어 수 — 고른 단어장 것만(기록 화면 · 알림이 같은 수를 쓴다). */
  async function dueCount() {
    return vocab.dueCount(await chosenBooks());
  }

  /** 지금 차례인지 — 정한 시각이면 다음 시각이 지났는지, 간격이면 지난 확인에서 간격만큼 지났는지. */
  function due(prefs, at) {
    if (prefs.reviewMode === "every") {
      timesPlan = null;
      if (prefs.reviewQuiet && isQuietHour(new Date(at))) return false;
      return lastCheck === null ? at >= firstCheckAt : at - lastCheck >= prefs.reviewEvery * 60_000;
    }
    // 시각을 바꾸면(또는 처음이면) 지금 뒤의 시각부터 센다 — 1분마다 보니 바로 전 1분 안의 시각은 넣는다
    // (17:59:30에 켜고 18:00:30에 처음 볼 때 오후 6시를 놓치지 않게).
    const plan = prefs.reviewTimes.join(",");
    if (plan !== timesPlan) {
      timesPlan = plan;
      nextTimesAt = nextTimeAt(at - TICK_MS, prefs.reviewTimes);
    }
    return at >= nextTimesAt;
  }

  async function tick() {
    const prefs = getPrefs();
    if (!prefs.reviewRemind || !isLoggedIn()) {
      timesPlan = null;
      return;
    }
    if (checking) return;
    const at = now();
    if (!due(prefs, at)) return;
    checking = true;
    lastCheck = at;
    if (prefs.reviewMode !== "every") nextTimesAt = nextTimeAt(at, prefs.reviewTimes);
    try {
      const total = await dueCount();
      if (total > 0) onDue(total);
    } catch {
      // 서버 · 네트워크 오류 — 다음 간격에 다시 센다.
    } finally {
      checking = false;
    }
    void flush();
  }

  function start() {
    if (timer) return;
    firstCheckAt = now() + FIRST_CHECK_MS;
    timer = setInterval(() => void tick(), TICK_MS);
    void flush();
  }

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  /** 복습을 끝냈다 — 바로 다시 알리지 않게 간격을 지금부터 센다. */
  function reviewed() {
    lastCheck = now();
  }

  /** 못 보낸 채점을 보낸다. 이미 보내는 중이면 그 일을 기다린다. */
  function flush() {
    if (sending) return sending;
    sending = (async () => {
      while (outbox.length > 0 && isLoggedIn()) {
        const batch = outbox.slice(0, SEND_MAX);
        try {
          await vocab.sendGrades(batch);
        } catch (error) {
          // 400 · 422는 다시 보내도 받지 않는다 — 버린다. 그 밖(네트워크 · 401 · 5xx)은 다음에 다시.
          if (!(error instanceof ApiError && [400, 422].includes(error.status))) return;
        }
        const sent = new Set(batch.map((item) => item.id));
        outbox = outbox.filter((item) => !sent.has(item.id));
        writeOutbox();
      }
    })().finally(() => {
      sending = null;
    });
    return sending;
  }

  /** 한 장 채점 — 먼저 파일에 적고 보낸다. 보내기는 기다리지 않는다. */
  function grade({ wordId, cardId, grade: value }) {
    if (typeof wordId !== "string" || !wordId || !GRADES.includes(value)) return false;
    outbox.push({
      id: crypto.randomUUID(),
      word_id: wordId,
      ...(typeof cardId === "string" && cardId ? { card_id: cardId } : {}),
      grade: value,
      reviewed_at: new Date(now()).toISOString(),
    });
    writeOutbox();
    void flush();
    return true;
  }

  /** 이번에 낼 카드 limit장 — 랜덤 섞기면 넉넉히 받아 무작위로, 아니면 오래 밀린 순서대로. */
  async function cards(limit, exclude = []) {
    const shuffle = Boolean(getPrefs().reviewShuffle);
    const books = await chosenBooks();
    if (Array.isArray(books) && books.length === 0) return [];
    const fetch = shuffle ? SHUFFLE_POOL : Math.min(SHUFFLE_POOL, limit + exclude.length);
    return pickCards(await vocab.dueCards(fetch, books), { limit, exclude, shuffle });
  }

  return { start, stop, tick, reviewed, flush, grade, cards, dueCount };
}

module.exports = { createReview, isQuietHour, nextTimeAt, pickCards };
