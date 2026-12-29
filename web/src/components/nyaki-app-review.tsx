"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "@/components/auth-provider";
import {
  LyingNyaki,
  pickReaction,
  REACTION_MS,
  type ExtraReaction,
  type NyakiPlay,
  type Reaction,
} from "@/components/lying-nyaki";
import { Marked } from "@/components/marked";
import {
  ApiError,
  fetchDailyReviewed,
  fetchDueCounts,
  fetchDueWords,
  setClozeNoteBookmark,
  type DueCard,
  type ReviewGrade,
} from "@/lib/api-client";
import { parseInline } from "@/lib/cloze";
import { recordGrade, sendGrades } from "@/lib/grade-outbox";
import {
  booksLabel,
  fetchSize,
  liveBooks,
  loadReviewPrefs,
  pickCards,
  saveReviewPrefs,
  useReviewPrefs,
} from "@/lib/phone-review";
import { studyNow } from "@/lib/study-day";
import { useVocab } from "@/lib/vocab-store";

/**
 * 휴대폰 냐키(/app)의 복습 시트 — 맥 냐키 복습(desktop/renderer/renderer.js의 renderReview)을 그대로 옮겼다.
 *
 * 카드를 누르면(또는 Space · Enter) 뒤집히고 모름(1) · 외움(2)으로 채점한다. 채점은 웹 테스트와 같이
 * 브라우저에 먼저 적고 바로 보낸다(lib/grade-outbox.ts). 카드 왼쪽 위에 엎드린 냐키가 반응한다 —
 * 뒤집으면 기웃, 외움이면 기쁜 반응(3번 연속이면 축하), 모름이면 머쓱(귀만 처지고 땀방울은 없다),
 * 다 보면 기지개(80% 넘게 맞히면 반짝까지).
 *
 * 머리말 그만하기(나가는 아이콘) 오른쪽 별로 즐겨찾기한다(웹 테스트의 '저장'과 같다 — 단어 카드는 단어, 빈칸 카드는 그 문장).
 *
 * 머리말 '전체 ▾'로 복습할 단어장을 고른다(이 기기에 남는다 — lib/phone-review.ts). 고르면 그 단어장
 * 카드로 다시 받는다. 다 보면 외움 · 모름 수와 맞힌 비율, 이번 주 며칠째, 이번에 본 단어(모름 먼저).
 */

const SAY = {
  loading: "카드를 가져오는 중이다냥…",
  login: "다시 로그인해 달라냥.",
  empty: "지금 복습할 단어가 없다냥.\n다음에 알려 주겠다냥.",
  emptyBooks:
    "고른 단어장에는 지금 복습할 단어가 없다냥.\n다른 단어장도 골라 보겠냥?",
  noBooks: "복습할 단어장을 골라 달라냥.\n위 단추에서 고를 수 있다냥.",
  failed: "카드를 못 가져왔다냥. 조금 뒤 다시 해 달라냥.",
  doneTitle: "다 봤다냥!",
  week: (days: number) => `이번 주 ${days}일째 공부했다냥`,
};

/** 반응 한 번의 길이 — globals.css의 ln-* 애니메이션과 같다. 적혀 있지 않으면 1.4초. */
const CAT_MS: Partial<Record<ExtraReaction, number>> = {
  peek: 1100,
  streak: 1800,
  stretch: 1800,
  "stretch-star": 1800,
};
/** 외움이 이만큼 이어질 때마다 축하 */
const CAT_STREAK = 3;

type Status = "loading" | "ready" | "done" | "empty" | "error" | "login";

/** 뒤집는 방향 — 앞면에서 뒷면으로(to-back), 뒷면에서 앞면으로(to-front, 반대로 돈다) */
type FlipSide = "to-back" | "to-front";

// 카드 뒤집기 — 세로축으로 반 바퀴. 지금 면이 돌아 얇아지는 데(나가기) · 새 면이 돌아 나오는 데(들어오기).
// nyaki-app.css의 nyk-review-flip-* 길이와 같다(맥 냐키와 같은 움직임).
const FLIP_OUT_MS = 160;
const FLIP_IN_MS = 200;

const reducedMotion = () =>
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

interface Session {
  status: Status;
  cards: DueCard[];
  index: number;
  flipped: boolean;
  /** 뒤집는 중 — 지금 면이 옆으로 돌아 얇아지는 중(앞 → 뒤면 to-back, 뒤 → 앞이면 to-front) */
  turning: FlipSide | null;
  /** 방금 뒤집었나 — 새 면이 반대쪽에서 한 번만 돌아 나온다 */
  turned: FlipSide | null;
  good: number;
  again: number;
  /** 이번에 채점한 카드와 점수 — 결과 목록과, 더 하기에서 같은 카드를 빼는 데 쓴다 */
  results: [DueCard, ReviewGrade][];
  message: string;
  /** 이번 주 며칠째(결과 화면) — 받으면 채운다 */
  week: number | null;
}

const START: Session = {
  status: "loading",
  cards: [],
  index: 0,
  flipped: false,
  turning: null,
  turned: null,
  good: 0,
  again: 0,
  results: [],
  message: "",
  week: null,
};

/** 엎드린 냐키 — 반응을 정하면 그 길이만큼 보이고 다시 엎드린다. */
function useReviewCat() {
  const [play, setPlay] = useState<NyakiPlay>({ reaction: null, n: 0 });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const last = useRef<Reaction | null>(null);
  const streak = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const show = useCallback((reaction: Reaction | ExtraReaction) => {
    clearTimeout(timer.current);
    setPlay((prev) => ({ reaction, n: prev.n + 1 }));
    timer.current = setTimeout(
      () => setPlay((prev) => ({ ...prev, reaction: null })),
      CAT_MS[reaction as ExtraReaction] ?? REACTION_MS,
    );
  }, []);

  /** 채점 반응 — 외움 3번 연속이면 축하, 아니면 웹과 같이 고른다(방금 나온 반응은 빼고). */
  const forGrade = useCallback(
    (grade: ReviewGrade) => {
      streak.current = grade === "good" ? streak.current + 1 : 0;
      if (streak.current > 0 && streak.current % CAT_STREAK === 0) {
        show("streak");
        return;
      }
      const reaction = pickReaction(grade, last.current);
      last.current = reaction;
      show(reaction);
    },
    [show],
  );

  return { play, show, forGrade };
}

/** 서식 기호를 뺀 글자 — 결과 목록 한 줄에 쓴다. */
function plain(text: string | undefined): string {
  return parseInline(text ?? "")
    .map((token) => token.text)
    .join("");
}

/** 이번 주(월~일) 중 복습한 날 수 — 오늘은 방금 채점했으니 서버에 아직 없어도 센다. */
function weekCount(byDate: Map<string, number>): number {
  const today = studyNow();
  const back = (today.getDay() + 6) % 7;
  let days = 0;
  for (let offset = -back; offset <= 0; offset += 1) {
    const date = new Date(today);
    date.setDate(today.getDate() + offset);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    if (offset === 0 || (byDate.get(key) ?? 0) > 0) days += 1;
  }
  return days;
}

export interface ReviewClosed {
  /** 이번에 채점한 장수 */
  graded: number;
  /** 마지막 채점을 보내는 일 — 끝나면 서버에 '복습하기'가 남아 있다 */
  sent: Promise<void>;
}

export function ReviewSheet({
  onClose,
  onStats,
}: {
  onClose: (closed: ReviewClosed) => void;
  /** 결과 화면의 '기록 보기' */
  onStats: () => void;
}) {
  const { user, getToken } = useAuth();
  const owner = user?.uid;
  const { wordBooks, loading: booksLoading, updateWord } = useVocab();
  const prefs = useReviewPrefs();
  const [session, setSession] = useState<Session>(START);
  // 복습 중 즐겨찾기한 것 — 카드가 실어 온 값 위에 덮어 쓴다. 누르자마자 바뀌어 보이고,
  // 같은 단어가 다시 나와도 맞게 보이게(웹 테스트와 같다).
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [picking, setPicking] = useState(false);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const lastSend = useRef<Promise<void>>(Promise.resolve());
  const loadSeq = useRef(0);
  // 뒤집는 동안(나가기 + 들어오기)에는 또 눌러도 무시한다.
  const flipBusy = useRef(false);
  const flipTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(flipTimer.current), []);
  const cat = useReviewCat();

  const bookIds = wordBooks.map((book) => book.id);
  // 단어장을 받는 중에는 고른 것을 그대로 쓴다 — 빈 목록으로 걸러 '전체'로 바뀌지 않게.
  const chosen = booksLoading ? prefs.books : liveBooks(prefs.books, bookIds);

  const graded = session.good + session.again;

  function close() {
    onClose({ graded, sent: lastSend.current });
  }

  /** 카드를 (다시) 받는다 — 이미 본 카드는 빼고. 단어장 고르기 · 더 하기 · 다시 하기가 부른다. */
  const load = useCallback(
    async (books: string[] | null, seen: string[]) => {
      const seq = ++loadSeq.current;
      setSession((prev) => ({ ...prev, status: "loading", message: "" }));
      const { size, shuffle } = loadReviewPrefs();
      if (books !== null && books.length === 0) {
        setSession((prev) => ({ ...prev, status: "empty", cards: [] }));
        return;
      }
      try {
        const token = await getToken();
        if (!token) throw new ApiError(SAY.login, 401);
        const due = await fetchDueWords(
          token,
          fetchSize(size, seen.length, shuffle),
          books ?? undefined,
        );
        if (seq !== loadSeq.current) return;
        const cards = pickCards(due.cards, {
          limit: size,
          exclude: seen,
          shuffle,
        });
        setSession((prev) => {
          const next = {
            ...prev,
            cards,
            index: 0,
            flipped: false,
            turning: null,
            turned: null,
          };
          if (cards.length > 0) return { ...next, status: "ready" };
          if (prev.good + prev.again > 0) return { ...next, status: "done" };
          return { ...next, status: "empty" };
        });
      } catch (error) {
        if (seq !== loadSeq.current) return;
        setSession((prev) => ({
          ...prev,
          status:
            error instanceof ApiError && error.status === 401
              ? "login"
              : "error",
          message: SAY.failed,
        }));
      }
    },
    [getToken],
  );

  // 처음 한 번 받는다. 지난번에 못 보낸 채점이 있으면 같이 보낸다.
  // 단어장 목록이 늦게 와도 다시 받지 않는다 — 처음 값으로(useEffectEvent).
  const firstLoad = useEffectEvent(() => load(chosen, []));
  useEffect(() => {
    if (owner) void sendGrades(owner, getToken);
    void (async () => {
      await firstLoad();
    })();
  }, [owner, getToken]);

  // 단어장 고르기를 열면 단어장마다 지금 복습할 수를 센다.
  useEffect(() => {
    if (!picking) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const due = await fetchDueCounts(token);
        if (!cancelled) setCounts(due.byBook);
      } catch {
        // 숫자 없이 고를 수 있다.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [picking, getToken]);

  // 결과 화면 아래 한 줄 — 이번 주 며칠째.
  const finished = session.status === "done";
  useEffect(() => {
    if (!finished) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const rows = await fetchDailyReviewed(token, 7);
        if (cancelled) return;
        const byDate = new Map(rows.map((row) => [row.date, row.count]));
        setSession((prev) => ({ ...prev, week: weekCount(byDate) }));
      } catch {
        // 한 줄이 빠질 뿐이다.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [finished, getToken]);

  /** 다 봤을 때(또는 그만하기) — 결과 화면으로. 고양이는 기지개, 80% 넘게 맞혔으면 반짝까지. */
  function finish(good: number, again: number) {
    const total = good + again;
    cat.show(total > 0 && good / total >= 0.8 ? "stretch-star" : "stretch");
  }

  /**
   * 카드 뒤집기 — 지금 면이 세로축으로 돌아 얇아지면(나가기) 다른 면이 반대쪽에서 돌아 나온다(들어오기).
   * 앞면으로 돌아갈 때는 반대로 돈다. 동작 줄이기면 움직임 없이 바로 바꾼다.
   */
  function flip() {
    if (session.status !== "ready" || flipBusy.current) return;
    const toBack = !session.flipped;
    const side: FlipSide = toBack ? "to-back" : "to-front";
    if (toBack) cat.show("peek");
    if (reducedMotion()) {
      setSession((prev) => ({
        ...prev,
        flipped: toBack,
        turning: null,
        turned: null,
      }));
      return;
    }
    flipBusy.current = true;
    const index = session.index;
    setSession((prev) => ({ ...prev, turning: side, turned: null }));
    flipTimer.current = setTimeout(() => {
      // 그사이 채점 · 그만하기 · 다시 받기로 카드가 바뀌었으면 그대로 둔다.
      setSession((prev) =>
        prev.status === "ready" && prev.index === index && prev.turning === side
          ? { ...prev, flipped: toBack, turning: null, turned: side }
          : prev,
      );
      flipTimer.current = setTimeout(() => {
        flipBusy.current = false;
      }, FLIP_IN_MS);
    }, FLIP_OUT_MS);
  }

  function grade(value: ReviewGrade) {
    if (session.status !== "ready") return;
    const card = session.cards[session.index];
    if (!card) return;
    if (owner) {
      lastSend.current = recordGrade(owner, getToken, {
        id: crypto.randomUUID(),
        wordId: card.word?.id ?? card.cloze?.noteId ?? card.id,
        cardId: card.id,
        grade: value,
        reviewedAt: new Date().toISOString(),
      }).catch(() => {});
    }
    const good = session.good + (value === "good" ? 1 : 0);
    const again = session.again + (value === "again" ? 1 : 0);
    const last = session.index + 1 >= session.cards.length;
    if (last) finish(good, again);
    else cat.forGrade(value);
    // 뒤집는 중에 채점했으면 그 뒤집기는 버린다 — 다음 카드는 앞면으로 바로.
    clearTimeout(flipTimer.current);
    flipBusy.current = false;
    setSession((prev) => ({
      ...prev,
      good,
      again,
      results: [...prev.results, [card, value]],
      index: prev.index + 1,
      flipped: false,
      turning: null,
      turned: null,
      status: last ? "done" : prev.status,
    }));
  }

  /** 그만하기 — 채점한 것까지로 결과를 본다. 아직 하나도 안 했으면 그냥 닫는다. */
  function stop() {
    if (session.status !== "ready") return;
    if (graded === 0) {
      close();
      return;
    }
    finish(session.good, session.again);
    setSession((prev) => ({ ...prev, status: "done" }));
  }

  function again() {
    void load(
      chosen,
      session.results.map(([card]) => card.id),
    );
  }

  function choose(next: string[] | null) {
    saveReviewPrefs({ books: next });
    void load(
      next,
      session.results.map(([card]) => card.id),
    );
  }

  // Space · Enter 뒤집기, 1 모름, 2 외움(글을 적는 칸 · 단어장 고르기에서는 그대로).
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (picking) return;
    if (
      event.target instanceof Element &&
      event.target.closest("input, textarea, [contenteditable]")
    )
      return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === " " || event.key === "Enter") {
      if (session.status !== "ready") return;
      event.preventDefault();
      flip();
    } else if (event.key === "1") grade("again");
    else if (event.key === "2") grade("good");
  });
  useEffect(() => {
    const handler = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  function isSaved(card: DueCard): boolean {
    return (
      saved[saveKey(card)] ??
      card.cloze?.isBookmarked ??
      card.word?.isBookmarked ??
      false
    );
  }

  /**
   * 즐겨찾기 — 단어 카드는 단어 즐겨찾기, 빈칸 카드는 노트 즐겨찾기를 켜고 끈다. 단어장의 즐겨찾기 탭에
   * 모인다. 먼저 바꿔 보여 주고, 못 보내면 되돌린다(웹 테스트의 '저장'과 같다).
   */
  async function toggleSave(card: DueCard) {
    const key = saveKey(card);
    const next = !isSaved(card);
    setSaved((prev) => ({ ...prev, [key]: next }));
    try {
      if (card.cloze) {
        const token = await getToken();
        if (!token) throw new Error("로그인이 필요합니다.");
        await setClozeNoteBookmark(
          token,
          card.wordBookId,
          card.cloze.noteId,
          next,
        );
      } else if (card.word) {
        const word = card.word;
        // 단어 수정은 모든 칸을 다시 보낸다 — 빠진 칸은 비워진다. 카드에 실려 온 값을 그대로 넘기고
        // 즐겨찾기만 바꾼다.
        const updated = await updateWord(card.wordBookId, word.id, {
          term: word.term,
          meaning: word.meaning,
          pronunciation: word.pronunciation,
          description: word.description,
          example: word.example,
          exampleMeaning: word.exampleMeaning,
          tags: word.tags,
          memorizationStatus: word.memorizationStatus,
          isBookmarked: next,
        });
        if (!updated) throw new Error("단어를 찾지 못했어요.");
      }
    } catch {
      setSaved((prev) => ({ ...prev, [key]: !next }));
    }
  }

  const label = booksLoading ? "전체" : booksLabel(chosen, wordBooks);
  const card =
    session.status === "ready" ? session.cards[session.index] : undefined;

  let body: ReactNode;
  let foot: ReactNode = null;
  if (session.status === "loading") {
    body = <p className="nyk-review-note">{SAY.loading}</p>;
  } else if (session.status === "login") {
    body = <p className="nyk-review-note">{SAY.login}</p>;
    foot = <Foot actions={[["닫기", close, true]]} />;
  } else if (session.status === "error") {
    body = <p className="nyk-review-note">{session.message}</p>;
    foot = (
      <Foot
        actions={[
          ["닫기", close],
          ["다시 하기", again, true],
        ]}
      />
    );
  } else if (session.status === "empty") {
    body = (
      <p className="nyk-review-note">
        {chosen !== null && chosen.length === 0
          ? SAY.noBooks
          : chosen !== null
            ? SAY.emptyBooks
            : SAY.empty}
      </p>
    );
    foot = <Foot actions={[["닫기", close, true]]} />;
  } else if (session.status === "done") {
    body = (
      <>
        <div className="nyk-review-stage done">
          <span className="nyk-review-cat" aria-hidden>
            <LyingNyaki play={cat.play} />
          </span>
          <Summary good={session.good} again={session.again} />
        </div>
        <div className="nyk-review-week">
          <span>{session.week ? SAY.week(session.week) : ""}</span>
          <button type="button" onClick={onStats}>
            기록 보기 →
          </button>
        </div>
        <ResultGroups results={session.results} />
      </>
    );
    foot = (
      <Foot
        actions={[
          ["닫기", close],
          ["더 하기", again, true],
        ]}
      />
    );
  } else if (card) {
    body = (
      <div className="nyk-review-stage">
        <span className="nyk-review-cat" aria-hidden>
          <LyingNyaki play={cat.play} />
        </span>
        <CardFace
          key={`${card.id}:${session.index}`}
          card={card}
          flipped={session.flipped}
          turning={session.turning}
          turned={session.turned}
          photoBg={prefs.photoBg}
          exampleFront={prefs.exampleFront}
          onFlip={flip}
        />
      </div>
    );
    foot = (
      <Foot
        actions={[
          ["모름", () => grade("again")],
          ["외움", () => grade("good"), true],
        ]}
      />
    );
  }

  return (
    <section
      className="nyk-sheet nyk-review"
      role="dialog"
      aria-modal="true"
      aria-label="복습"
    >
      <header className="nyk-review-head">
        <button
          type="button"
          className="nyk-round"
          aria-label="채팅으로 돌아가기"
          title="닫기"
          onClick={close}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M14.5 5.5 8 12l6.5 6.5" />
          </svg>
        </button>
        <h2 className="nyk-sheet-title">복습</h2>
        <button
          type="button"
          className="nyk-review-books"
          aria-expanded={picking}
          aria-haspopup="true"
          title="복습할 단어장 고르기"
          onClick={() => setPicking((open) => !open)}
        >
          <span>{label}</span>
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="m7 10 5 5 5-5" />
          </svg>
        </button>
        <span className="nyk-review-tools">
          {session.status === "ready" ? (
            <>
              <span className="nyk-review-count">
                {session.index + 1} / {session.cards.length}
              </span>
              {/* 그만하기 — 나가는 아이콘. 바로 오른쪽에 즐겨찾기 별(켜면 채운다). */}
              <button
                type="button"
                className="nyk-review-icon"
                aria-label="그만하기"
                title="그만하기 — 여기까지 채점한 것으로 결과 보기"
                onClick={stop}
              >
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M10 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10" />
                  <path d="m15 8 4 4-4 4" />
                  <path d="M19 12H9.5" />
                </svg>
              </button>
              {card ? (
                <button
                  type="button"
                  className={
                    isSaved(card)
                      ? "nyk-review-icon star on"
                      : "nyk-review-icon star"
                  }
                  aria-label="즐겨찾기"
                  aria-pressed={isSaved(card)}
                  title={isSaved(card) ? "즐겨찾기 빼기" : "즐겨찾기"}
                  onClick={() => void toggleSave(card)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden>
                    <path d="m12 4.2 2.35 4.76 5.25.77-3.8 3.7.9 5.23L12 16.2l-4.7 2.47.9-5.23-3.8-3.7 5.25-.77z" />
                  </svg>
                </button>
              ) : null}
            </>
          ) : null}
        </span>
      </header>
      {session.status === "ready" ? (
        <div className="nyk-review-progress">
          {/* 위 숫자(3 / 10)와 같게 — 마지막 카드에서 가득 찬다. */}
          <span
            style={{
              width: `${((session.index + 1) / session.cards.length) * 100}%`,
            }}
          />
        </div>
      ) : null}
      {picking ? (
        <BookPicker
          books={wordBooks}
          chosen={chosen}
          counts={counts}
          onChange={choose}
          onClose={() => setPicking(false)}
        />
      ) : null}
      <div className="nyk-review-body">{body}</div>
      {foot}
    </section>
  );
}

/** 아래 단추 줄 — [이름, 누르면 할 일, 먹색(주된 단추)] */
function Foot({ actions }: { actions: [string, () => void, boolean?][] }) {
  return (
    <footer className="nyk-review-foot">
      {actions.map(([label, onClick, primary]) => (
        <button
          key={label}
          type="button"
          className={primary ? "primary" : undefined}
          onClick={onClick}
        >
          {label}
        </button>
      ))}
    </footer>
  );
}

/** 단어장 고르기 — 체크 · 전체 · 해제, 단어장마다 지금 복습할 수. 고르면 바로 다시 받는다. */
function BookPicker({
  books,
  chosen,
  counts,
  onChange,
  onClose,
}: {
  books: { id: string; title: string }[];
  chosen: string[] | null;
  counts: Record<string, number> | null;
  onChange: (next: string[] | null) => void;
  onClose: () => void;
}) {
  const all = books.map((book) => book.id);
  const on = (id: string) => chosen === null || chosen.includes(id);

  function toggle(id: string) {
    const current = chosen ?? all;
    const next = current.includes(id)
      ? current.filter((value) => value !== id)
      : [...current, id];
    onChange(next.length >= all.length ? null : next);
  }

  return (
    <div className="nyk-review-picker">
      <div className="nyk-review-picker-head">
        <span>단어장 고르기</span>
        <button type="button" onClick={() => onChange(null)}>
          전체
        </button>
        <span aria-hidden>·</span>
        <button type="button" onClick={() => onChange([])}>
          해제
        </button>
      </div>
      {books.length === 0 ? (
        <p className="nyk-review-note">단어장이 아직 없다냥.</p>
      ) : (
        <ul>
          {books.map((book) => (
            <li key={book.id}>
              <label>
                <input
                  type="checkbox"
                  checked={on(book.id)}
                  onChange={() => toggle(book.id)}
                />
                <span className="nyk-review-picker-title">{book.title}</span>
                <span className="nyk-review-picker-count">
                  {counts ? (counts[book.id] ?? 0) : ""}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="nyk-review-picker-done"
        onClick={onClose}
      >
        다 골랐다냥
      </button>
    </div>
  );
}

/** 빈칸 카드의 문장 — 빈칸은 가렸다가(힌트가 있으면 힌트) 뒤집으면 그 자리에서 답을 보여 준다. */
function ClozeLine({ card, flipped }: { card: DueCard; flipped: boolean }) {
  const segments = card.cloze?.segments ?? [];
  return (
    <p className="nyk-review-cloze">
      {segments.map((segment, index) =>
        segment.blank ? (
          <span
            key={index}
            className={flipped ? "nyk-review-blank shown" : "nyk-review-blank"}
          >
            {flipped ? (
              <Marked text={segment.text} />
            ) : segment.hint ? (
              `(${segment.hint})`
            ) : (
              "\u00a0"
            )}
          </span>
        ) : (
          <Marked key={index} text={segment.text} />
        ),
      )}
    </p>
  );
}

/** 즐겨찾기가 가리키는 것 — 단어 카드는 단어, 빈칸 카드는 노트(웹 테스트와 같다). */
function saveKey(card: DueCard): string {
  return card.cloze
    ? `note:${card.cloze.noteId}`
    : `word:${card.word?.id ?? card.id}`;
}

function CardFace({
  card,
  flipped,
  turning,
  turned,
  photoBg,
  exampleFront,
  onFlip,
}: {
  card: DueCard;
  flipped: boolean;
  turning: FlipSide | null;
  turned: FlipSide | null;
  photoBg: boolean;
  /** 설정 '예문 먼저 보기' — 앞면에 일본어 예문(뜻 → 단어 카드도). 예문 뜻은 뒤집으면 아래 예문 칸에 같이 나온다. */
  exampleFront: boolean;
  onFlip: () => void;
}) {
  const word = card.word;
  const recall = card.kind === "recall";
  const [photoFailed, setPhotoFailed] = useState(false);
  const photo = !card.cloze && !photoFailed ? word?.photoUrl : undefined;
  // 설정 '사진을 카드 배경으로' — 사진을 카드 전체에 깔고 위에 어두운 막을 씌운다(앞 · 뒤 모두).
  const background = Boolean(photoBg && photo);
  const kind = card.cloze ? "빈칸" : recall ? "뜻 → 단어" : null;
  const front = (recall ? word?.meaning : word?.term) ?? "";

  const classes = ["nyk-review-card"];
  if (turning) classes.push("flip-out", turning);
  else if (turned) classes.push("flip-in", turned);
  if (background) classes.push("photo-bg");

  return (
    <button
      type="button"
      className={classes.join(" ")}
      aria-label={flipped ? "카드 앞면 보기" : "카드 뒤집기"}
      onClick={onFlip}
    >
      {background ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- 서명 주소라 최적화 서버를 거치지 않는다 */}
          <img
            className="nyk-review-bg"
            src={photo ?? undefined}
            alt=""
            onError={() => setPhotoFailed(true)}
          />
          <span className="nyk-review-scrim" />
        </>
      ) : null}
      {kind ? <span className="nyk-review-kind">{kind}</span> : null}
      {card.cloze ? (
        <ClozeLine card={card} flipped={flipped} />
      ) : (
        <p
          className={[
            "nyk-review-front",
            recall ? "ko" : "",
            plain(front).length > 14 ? "long" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <Marked text={front} />
        </p>
      )}
      {!flipped && exampleFront && !card.cloze && word?.example ? (
        <span className="nyk-review-front-example">
          <Marked text={word.example} />
        </span>
      ) : null}
      {!flipped ? (
        <span className="nyk-review-hint">
          {card.cloze
            ? "눌러서 답 보기"
            : recall
              ? "눌러서 단어 보기"
              : "눌러서 뜻 보기"}
        </span>
      ) : !card.cloze && word ? (
        <span className="nyk-review-answer">
          {word.pronunciation ? (
            <span className="nyk-review-reading">
              <Marked text={word.pronunciation} />
            </span>
          ) : null}
          <span className={recall ? "nyk-review-back ja" : "nyk-review-back"}>
            <Marked text={recall ? word.term : word.meaning} />
          </span>
          {word.example || word.exampleMeaning ? (
            <span className="nyk-review-example">
              {word.example ? (
                <span className="nyk-review-example-ja">
                  <Marked text={word.example} />
                </span>
              ) : null}
              {word.exampleMeaning ? (
                <span className="nyk-review-example-ko">
                  <Marked text={word.exampleMeaning} />
                </span>
              ) : null}
            </span>
          ) : null}
          {photo && !background ? (
            // eslint-disable-next-line @next/next/no-img-element -- 서명 주소라 최적화 서버를 거치지 않는다
            <img
              className="nyk-review-photo"
              src={photo}
              alt=""
              onError={() => setPhotoFailed(true)}
            />
          ) : null}
        </span>
      ) : null}
    </button>
  );
}

/** 결과 맨 위 — 다 봤다는 말, 외움 · 모름 수, 맞힌 비율 막대 */
function Summary({ good, again }: { good: number; again: number }) {
  const total = good + again;
  const percent = total > 0 ? Math.round((good / total) * 100) : 0;
  return (
    <div className="nyk-review-done">
      <p className="nyk-review-done-title">{SAY.doneTitle}</p>
      <p className="nyk-review-score">
        <span>
          <b>{good}</b>외움
        </span>
        <span>
          <b>{again}</b>모름
        </span>
      </p>
      <div className="nyk-review-rate" aria-label={`맞힌 비율 ${percent}%`}>
        <span className="nyk-review-rate-bar">
          <span style={{ width: `${percent}%` }} />
        </span>
        <span className="nyk-review-rate-number">{percent}%</span>
      </div>
    </div>
  );
}

/** 이번에 본 단어 — 모름 먼저, 그다음 외움. 한 묶음이 비면 그 묶음은 빼고. */
function ResultGroups({ results }: { results: [DueCard, ReviewGrade][] }) {
  const groups: [ReviewGrade, string][] = [
    ["again", "모름"],
    ["good", "외움"],
  ];
  return (
    <>
      {groups.map(([value, label]) => {
        const cards = results
          .filter(([, grade]) => grade === value)
          .map(([card]) => card);
        if (cards.length === 0) return null;
        return (
          <section key={value} className="nyk-review-group">
            <p className="nyk-review-group-head">
              {label} <b>{cards.length}</b>
            </p>
            <ul className="nyk-review-rows">
              {cards.map((card, index) => {
                const [term, meaning] = resultRow(card);
                return (
                  <li key={`${card.id}:${index}`}>
                    <span className="nyk-review-row-term">{term}</span>
                    <span className="nyk-review-row-meaning">{meaning}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}

/** 결과 목록의 한 줄 — 왼쪽 단어(빈칸 카드는 빈칸의 답), 오른쪽 뜻(빈칸 카드는 문장) */
function resultRow(card: DueCard): [string, string] {
  if (card.cloze) {
    const segments = card.cloze.segments;
    return [
      segments
        .filter((segment) => segment.blank)
        .map((segment) => plain(segment.text))
        .join(" · "),
      plain(segments.map((segment) => segment.text).join("")),
    ];
  }
  return [plain(card.word?.term), plain(card.word?.meaning)];
}
