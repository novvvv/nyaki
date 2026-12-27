// 복습 — 웹 테스트와 같은 서버 기록(/v1/review/*)을 맥에서도 쓴다. 맥에서 채점해도 웹 통계에 들어간다.
//
// 알림: 1분마다 깨어나 설정(reviewRemind · reviewEvery분 · reviewQuiet)을 보고, 지난 확인에서 간격만큼
// 지났으면 복습할 단어 수를 센다. 있으면 onDue(total). 맥이 잠든 동안은 타이머도 멈춰서 깨어난 뒤
// 한 번만 알린다. 켠 뒤 처음은 1분 뒤에 센다. 밤에는 쉬기를 켜면 밤 11시~아침 8시에는 세지 않는다.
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

  async function tick() {
    const prefs = getPrefs();
    if (!prefs.reviewRemind || checking || !isLoggedIn()) return;
    const at = now();
    if (prefs.reviewQuiet && isQuietHour(new Date(at))) return;
    if (lastCheck === null ? at < firstCheckAt : at - lastCheck < prefs.reviewEvery * 60_000) return;
    checking = true;
    lastCheck = at;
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

module.exports = { createReview, isQuietHour, pickCards };
