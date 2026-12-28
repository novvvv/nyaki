"use client";

import { useRouter } from "next/navigation";
import {
  Fragment,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { AnswerText } from "@/components/answer-text";
import { useAuth } from "@/components/auth-provider";
import { BooksSheet } from "@/components/nyaki-app-books";
import { SittingCat, type CatMood } from "@/components/nyaki-app-cat";
import { NyakiFace } from "@/components/nyaki-face";
import { ReviewSheet, type ReviewClosed } from "@/components/nyaki-app-review";
import { AppSheet, SettingsSheet } from "@/components/nyaki-app-sheets";
import { StatsSheet } from "@/components/nyaki-app-stats";
import {
  burstTicket,
  gainTicket,
  RollingNumber,
} from "@/components/ticket-burst";
import { TicketIcon } from "@/components/ticket-icon";
import { WordForm, type SheetSaved } from "@/components/word-form";
import {
  addChatAdded,
  ApiError,
  claimRewardEffect,
  clearChatEntries,
  deleteChatEntry,
  listChatEntries,
  petNyaki,
  saveChatAsk,
  saveChatWord,
  streamChat,
  type AiTickets,
  type ChatAddedWord,
} from "@/lib/api-client";
import {
  ASK_DEFAULT,
  askHistory,
  dayLabel,
  introLabel,
  MAX_QUESTION,
  mergeEntries,
  newAskId,
  plainAnswer,
  sameDay,
  shorten,
  withContext,
  type AskContext,
  type LogEntry,
} from "@/lib/chat-log";
import { useFeatures } from "@/lib/features";
import { saveReviewPrefs } from "@/lib/phone-review";
import { PICK_MAX } from "@/lib/pick-word";
import { useVocab } from "@/lib/vocab-store";
import { loadLastBook, saveWordDraft } from "@/lib/word-draft";

/**
 * 휴대폰 냐키 — nyaki.kr/app. 홈 화면에 설치한 앱은 여기서 시작한다(manifest start_url).
 *
 * 맥 냐키 채팅 창을 휴대폰 화면 가득 본뜬다: 머리말(기록 · 냐키와 남은 티켓 · 설정), 냐키 말은
 * 왼쪽 흰 말풍선(얼굴 · 이름), 내 말은 오른쪽 먹색 말풍선, 아래 입력칸(+ 단어 · 복습 · 보내기),
 * 입력칸 위 오른쪽에 앉은 냐키(누르면 쓰다듬기 — 오늘 할 일). 색은 사이트 스킨(미니멀 · 냐키)과
 * 밝기를 따른다(app/app/nyaki-app.css).
 *
 * 기록은 서버(/v1/chat/entries)에 남아 맥과 같이 본다 — 맥에서 읽은 글(사진 · 원문 · 번역)과
 * 단어장에 넣었다는 알림도 여기 보이고, 여기서 물어본 것도 맥에 보인다. 끝까지 받은 답만
 * 남기고(못 받은 답은 이 화면에만), 앞 대화로는 최근 문답 넷을 같이 보낸다(맥과 같다).
 * 화면으로 돌아오면(다른 앱에 갔다 오면) 기록을 새로 받는다.
 *
 * 단어장에 추가 · 복습 · 단어장 · 기록 · 설정은 맥처럼 채팅을 덮는 시트로 연다(뒤로 가기 · ‹로 닫으면
 * 보던 채팅 그대로). 단어 추가는 웹 단어 추가 폼을 그대로 넣고, 넣은 단어는 냐키 알림 한 줄로 기록에
 * 남긴다(맥과 같다). 복습은 맥 냐키 복습 시트를 옮긴 것(nyaki-app-review.tsx), 단어장은 폴더 → 단어장
 * 목록 · 만들기 · 고치기 + 단어 보기(nyaki-app-books.tsx), 기록은 맥 기록 화면을 옮긴 것(nyaki-app-stats.tsx —
 * 오늘의 티켓 · 출석 · Todo · 오늘 · 14일 그래프)이다. 휴대폰에서는 아래 탭 바 없이 이 화면 하나다 —
 * 다른 웹 화면은 설정의 '더 보기'에서 연다.
 *
 * 오늘 할 일을 채점 · 단어 저장으로 다 해 조용히 들어간 티켓은, 화면을 열 때 · 돌아올 때 · 복습을
 * 닫을 때 · 단어를 넣은 뒤 서버에 '내가 보여 줄게'를 먼저 잡고 보여 준다(계정에 한 번 —
 * 다른 기기 · 맥에서 이미 보여 줬으면 나오지 않는다).
 * 말투는 냐키(하얀 고양이) 냥체다.
 */

/** 채팅을 덮는 시트 — 단어 추가는 열 때마다 새 폼(key), 읽은 줄에서 열었으면 그 줄(entryId)에 알림을 단다. */
type Sheet =
  | { kind: "word"; key: number; bookId: string; entryId: string | null }
  | { kind: "review"; key: number }
  | { kind: "books" }
  | { kind: "stats" }
  | { kind: "settings" };

const SHEET_TITLES: Record<Sheet["kind"], string> = {
  word: "단어장에 추가",
  review: "복습",
  books: "단어장",
  stats: "기록",
  settings: "설정",
};

const SAY = {
  hello: "안녕, 냐키다냥.",
  greetingTitle: "뭘 물어볼까냥?",
  greeting:
    "일본어 단어나 문장을 물어보면 알려 주겠다냥.\n맥에서 읽은 글도 여기 같이 보인다냥.",
  askPlaceholder: "일본어 단어나 문장을 물어봐 달라냥",
  askAboutPlaceholder: "이 글에서 궁금한 걸 물어봐 달라냥",
  noTickets: "티켓을 다 썼다냥 · 출석하면 다시 받는다냥",
  locked: "지금은 냐키가 대답할 수 없다냥",
  answering: "답을 쓰는 중이다냥",
  offline: "물어보지 못했다냥. 티켓은 그대로다냥.",
  read: "읽어 왔다냥!",
  added: (book: string) => `${book || "단어장"}에 저장했다냥!`,
  photoIncluded: "사진도 붙였다냥",
  historyError: (message: string) => `기록을 못 불러왔다냥.\n${message}`,
  saveError: "기록에 못 남겼다냥. 이 화면을 닫으면 사라진다냥.",
  deleteError: "못 지웠다냥. 조금 있다가 다시 해 달라냥.",
  copied: "복사했다냥",
  login: "다시 로그인해 달라냥.",
};

/** 기쁨 · 안 됨 표정은 잠깐만 */
const MOOD_MS = 2200;

export function NyakiApp() {
  const { user, getToken } = useAuth();
  const uid = user?.uid ?? null;
  const router = useRouter();
  const { wordBooks } = useVocab();
  const features = useFeatures();
  const aiChat = features?.aiChat === true;
  // 묻거나 쓰다듬을 때마다 서버가 남은 티켓을 알려 준다 — 기능 확인 값보다 새것이다.
  const [lastTickets, setLastTickets] = useState<{
    uid: string;
    value: AiTickets;
  } | null>(null);
  const tickets: AiTickets | null = aiChat
    ? lastTickets && lastTickets.uid === uid
      ? lastTickets.value
      : (features?.aiTickets ?? null)
    : null;
  const outOfTickets = tickets !== null && tickets.left <= 0;

  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  // 처음 기록을 받은 때 — 기록이 없을 때 대화 맨 위 시각(기록이 생기면 첫 대화 시각).
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [context, setContext] = useState<AskContext | null>(null);
  const [askingId, setAskingId] = useState<string | null>(null);
  const [mood, setMood] = useState<CatMood>("normal");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const wordFormKey = useRef(0);
  const reviewKey = useRef(0);

  // 묻는 동안은 한 장 쓴 것으로 보인다 — 못 받으면(거절 · 오류) 원래 수로 돌아간다.
  const shownLeft = tickets
    ? Math.max(tickets.left - (askingId ? 1 : 0), 0)
    : 0;

  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const ticketCountRef = useRef<HTMLSpanElement>(null);
  const stickToBottom = useRef(true);
  const asking = useRef<{ id: string; controller: AbortController } | null>(
    null,
  );
  const petted = useRef(false);

  const load = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) throw new ApiError(SAY.login, 401);
      const items = await listChatEntries(token);
      const server: LogEntry[] = items.map((item) => ({
        ...item,
        status: "done",
        saved: true,
      }));
      setEntries((prev) => mergeEntries(server, prev));
      setOpenedAt((prev) => prev ?? new Date().toISOString());
      setLoadError(null);
    } catch (error) {
      setLoadError(
        error instanceof ApiError
          ? error.message
          : "인터넷 연결을 확인해 달라냥.",
      );
    }
  }, [getToken]);

  /**
   * 오늘 할 일을 다 해 조용히 들어간 티켓 — 아직 어느 기기도 보여 주지 않았으면 서버에 먼저 잡고
   * 남은 장수로 날아가는 효과를 보여 준다. 계정에 한 번뿐이다(다른 기기가 먼저 잡았으면 숫자만 맞춘다).
   */
  const claimReward = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      const claim = await claimRewardEffect(token);
      if (uid) setLastTickets({ uid, value: claim.tickets });
      if (claim.show) {
        setMood("happy");
        gainTicket(frameRef.current, ticketCountRef.current, claim.amount);
      }
    } catch {
      // 못 잡으면 보여 주지 않는다 — 다음에 열 때 다시 묻는다.
    }
  }, [getToken, uid]);

  // 처음 · 계정이 바뀌면 받고, 다른 앱에 갔다 돌아오면 다시 받는다(맥에서 읽은 글이 들어와 있다).
  // 다시 받는 건 계정이 바뀔 때만 — 그사이 load가 새로 만들어져도 다시 받지 않는다(useEffectEvent).
  const loadEntries = useEffectEvent(() => load());
  const claimOnShow = useEffectEvent(() => claimReward());
  useEffect(() => {
    if (!uid) return;
    stickToBottom.current = true;
    // 이펙트 본문에서 곧바로 setState가 일어나지 않도록 async 블록으로 감싼다
    // (react-hooks/set-state-in-effect).
    void (async () => {
      await loadEntries();
      await claimOnShow();
    })();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void loadEntries();
      void claimOnShow();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [uid]);

  // 떠날 때 받는 중인 답은 끊는다.
  useEffect(() => () => asking.current?.controller.abort(), []);

  // 시트는 주소 끝(#word · #review · #books · #stats · #settings)에 한 칸 쌓는다 — 휴대폰 뒤로 가기로 닫힌다.
  // 다른 화면에 갔다 돌아와 주소 끝만 남았으면 지운다(시트는 닫힌 채로 시작한다).
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    const onPop = () => {
      if (!window.location.hash) setSheet(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // 기쁨 · 안 됨은 잠깐 뒤 원래 얼굴로.
  useEffect(() => {
    if (mood !== "happy" && mood !== "angry") return;
    const timer = setTimeout(() => setMood("normal"), MOOD_MS);
    return () => clearTimeout(timer);
  }, [mood]);

  useEffect(() => {
    if (!copiedKey) return;
    const timer = setTimeout(() => setCopiedKey(null), 1500);
    return () => clearTimeout(timer);
  }, [copiedKey]);

  // 맨 아래를 보고 있었으면 새 말이 오는 대로 따라 내려간다.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight;
  }, [entries, loadError]);

  // 입력칸은 쓴 만큼 늘어난다(네 줄쯤까지).
  useLayoutEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 92)}px`;
    box.style.overflowY = box.scrollHeight > 92 ? "auto" : "hidden";
  }, [draft]);

  // 휴대폰 키보드 — 화면에 보이는 높이(visualViewport)에 맞춰 창을 줄여 입력칸이 키보드 위에
  // 남게 한다. 키보드가 떠 있는 동안은 아래 탭 바 자리도 비우지 않는다(키보드에 가려 있다).
  useEffect(() => {
    const viewport = window.visualViewport;
    const root = rootRef.current;
    if (!viewport || !root) return;
    const fit = () => {
      root.style.setProperty("--nyk-vh", `${viewport.height}px`);
      root.style.setProperty("--nyk-top", `${viewport.offsetTop}px`);
      root.dataset.keyboard = String(
        window.innerHeight - viewport.height > 120,
      );
      if (stickToBottom.current && listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, []);

  function patch(id: string, change: Partial<LogEntry>) {
    setEntries((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, ...change } : entry)),
    );
  }

  async function send() {
    const question = draft.trim();
    if (!aiChat || outOfTickets || askingId || !question) return;
    if (question.length > MAX_QUESTION) return;
    const prompt = withContext(question, context);
    const history = askHistory(entries);
    const entry: LogEntry = {
      id: newAskId(),
      kind: "ask",
      createdAt: new Date().toISOString(),
      text: "",
      translation: null,
      sourceLang: null,
      photoUrl: null,
      photoRemoved: false,
      question,
      quote: context ? shorten(context.text, 60) : null,
      prompt,
      added: [],
      status: "waiting",
      saved: false,
    };
    setDraft("");
    setContext(null);
    burstTicket(frameRef.current, ticketCountRef.current);
    const controller = new AbortController();
    asking.current = { id: entry.id, controller };
    setAskingId(entry.id);
    setMood("fighting");
    stickToBottom.current = true;
    setEntries((prev) => [...prev, entry]);

    try {
      const token = await getToken();
      if (!token) throw new ApiError(SAY.login, 401);
      let text = "";
      const end = await streamChat(
        token,
        [...history, { role: "user", content: prompt }],
        (chunk) => {
          text += chunk;
          patch(entry.id, { text, status: "streaming" });
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (end.type !== "done") {
        patch(entry.id, { text: end.message, status: "failed" });
        setMood("angry");
        return;
      }
      patch(entry.id, { text, status: "done" });
      if (end.tickets && uid) setLastTickets({ uid, value: end.tickets });
      setMood("happy");
      // 맥에서도 보이게 기록에 남긴다. 못 남기면 이 화면에만 남는다고 알린다.
      try {
        await saveChatAsk(token, {
          id: entry.id,
          createdAt: entry.createdAt,
          question,
          quote: entry.quote,
          prompt,
          text,
        });
        patch(entry.id, { saved: true });
      } catch {
        patch(entry.id, { note: SAY.saveError });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      patch(entry.id, {
        text: error instanceof ApiError ? error.message : SAY.offline,
        status: "failed",
      });
      setMood("angry");
    } finally {
      if (asking.current?.controller === controller) {
        asking.current = null;
        setAskingId(null);
      }
    }
  }

  async function remove(entry: LogEntry) {
    if (asking.current?.id === entry.id) {
      asking.current.controller.abort();
      asking.current = null;
      setAskingId(null);
      setMood("normal");
    }
    setEntries((prev) => prev.filter((item) => item.id !== entry.id));
    if (!entry.saved) return;
    try {
      const token = await getToken();
      if (!token) throw new ApiError(SAY.login, 401);
      await deleteChatEntry(token, entry.id);
    } catch {
      // 못 지웠으면 제자리로 돌려놓고 알린다.
      setEntries((prev) =>
        [...prev, { ...entry, note: SAY.deleteError }].sort(
          (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
        ),
      );
    }
  }

  function copy(key: string, text: string) {
    void navigator.clipboard?.writeText(text).then(
      () => setCopiedKey(key),
      () => undefined,
    );
  }

  /** 읽은 줄의 "물어보기" — 원문 · 번역을 입력칸 위에 붙이고, 비어 있으면 기본 질문을 넣어 둔다. */
  function askAbout(entry: LogEntry) {
    if (!aiChat) return;
    setContext({ text: entry.text, translation: entry.translation ?? "" });
    const next = draft.trim() ? draft : ASK_DEFAULT;
    setDraft(next);
    requestAnimationFrame(() => {
      const box = inputRef.current;
      if (!box) return;
      box.focus();
      box.setSelectionRange(next.length, next.length);
    });
  }

  function openSheet(next: Sheet) {
    setSheet(next);
    if (window.location.hash !== `#${next.kind}`) {
      window.history.pushState(null, "", `#${next.kind}`);
    }
  }

  /** 시트에서 다른 시트로(복습 결과의 기록 보기, 단어장의 복습 · 단어 추가) — 쌓은 칸을 바꿔 끼운다. */
  function switchSheet(next: Sheet) {
    if (!window.location.hash) {
      openSheet(next);
      return;
    }
    setSheet(next);
    window.history.replaceState(null, "", `#${next.kind}`);
  }

  function openReview(switching = false) {
    reviewKey.current += 1;
    const next: Sheet = { kind: "review", key: reviewKey.current };
    if (switching) switchSheet(next);
    else openSheet(next);
  }

  /** 복습을 닫았다 — 채점했으면 보내기가 끝난 뒤 오늘 할 일 보상을 확인한다('복습하기'). */
  function reviewClosed({ graded, sent }: ReviewClosed) {
    closeSheet();
    if (graded === 0) return;
    void sent.then(() => claimReward());
  }

  const closeSheet = useCallback(() => {
    // 쌓아 둔 칸이 있으면 뒤로 가서 닫는다(popstate가 닫는다) — 뒤로 가기가 한 번 더 남지 않게.
    if (window.location.hash) window.history.back();
    else setSheet(null);
  }, []);

  /**
   * 단어 추가 폼에서 넣었으면 — 시트를 닫고 냐키가 알린다. 읽은 줄에서 열었으면 그 줄에 더하고,
   * 직접 넣었으면 알림 한 줄(kind word). 둘 다 기록에 남겨 맥에서도 보인다.
   */
  async function wordSaved(saved: SheetSaved, entryId: string | null) {
    closeSheet();
    setMood("happy");
    stickToBottom.current = true;
    const added: ChatAddedWord = {
      bookId: saved.bookId,
      bookTitle: saved.bookTitle,
      wordId: saved.wordId,
      term: saved.term,
      meaning: saved.meaning,
      photo: saved.photo,
      at: new Date().toISOString(),
    };
    const id = entryId ?? `word-${crypto.randomUUID()}`;
    if (entryId) {
      setEntries((prev) =>
        prev.map((entry) =>
          entry.id === entryId
            ? {
                ...entry,
                added: [
                  ...entry.added.filter((item) => item.wordId !== added.wordId),
                  added,
                ],
              }
            : entry,
        ),
      );
    } else {
      setEntries((prev) => [
        ...prev,
        {
          id,
          kind: "word",
          createdAt: added.at,
          text: "",
          translation: null,
          sourceLang: null,
          photoUrl: null,
          photoRemoved: false,
          question: null,
          quote: null,
          prompt: null,
          added: [added],
          status: "done",
          saved: false,
        },
      ]);
    }
    try {
      const token = await getToken();
      if (!token) throw new ApiError(SAY.login, 401);
      if (entryId) await addChatAdded(token, entryId, added);
      else {
        await saveChatWord(token, { id, createdAt: added.at, added });
        patch(id, { saved: true });
      }
    } catch {
      // 단어는 이미 단어장에 들어갔다 — 알림만 기록에 못 남긴 것(이 화면에는 보인다).
    }
    // '단어 추가하기'로 오늘 할 일을 다 했으면 여기서 보여 준다.
    void claimReward();
  }

  /** 기록 모두 지우기(설정) — 받는 중인 답만 남긴다. */
  async function clearAll(): Promise<boolean> {
    try {
      const token = await getToken();
      if (!token) throw new ApiError(SAY.login, 401);
      await clearChatEntries(token);
      setEntries((prev) =>
        prev.filter((entry) => entry.id === asking.current?.id),
      );
      return true;
    } catch {
      return false;
    }
  }

  /** 단어 추가 폼 — 마지막에 넣은 단어장(없으면 첫 단어장)에서 시트로 연다. switching: 다른 시트(기록)에서 바꿔 끼운다. */
  function openWordForm(entry: LogEntry | null, switching = false) {
    if (entry) {
      const text = entry.text.trim();
      // 짧은 한 줄은 단어로, 긴 글은 예문(번역은 예문 뜻)으로.
      const short = text.length <= PICK_MAX && !text.includes("\n");
      saveWordDraft({
        term: short ? text : "",
        example: short ? "" : text,
        exampleMeaning: short ? "" : (entry.translation ?? ""),
        ai: false,
      });
    }
    const last = loadLastBook();
    const target =
      wordBooks.find((book) => book.id === last) ?? wordBooks[0] ?? null;
    // 단어장이 하나도 없으면 단어장 만들기부터(웹 화면).
    if (!target) {
      router.push("/word-books");
      return;
    }
    wordFormKey.current += 1;
    (switching ? switchSheet : openSheet)({
      kind: "word",
      key: wordFormKey.current,
      bookId: target.id,
      entryId: entry?.id ?? null,
    });
  }

  /** 단어장 시트의 '단어 추가' — 그 단어장으로 단어 추가 폼을 연다. */
  function addWordTo(bookId: string) {
    wordFormKey.current += 1;
    switchSheet({
      kind: "word",
      key: wordFormKey.current,
      bookId,
      entryId: null,
    });
  }

  /** 단어장 시트의 '이 단어장 복습하기' — 복습할 단어장을 그것 하나로 바꾸고 복습을 연다. */
  function reviewBook(bookId: string) {
    saveReviewPrefs({ books: [bookId] });
    openReview(true);
  }

  /** 쓰다듬기 — 고양이가 깡총. 오늘 할 일은 이 화면에서 한 번만 알린다(서버도 하루 한 번). */
  function pet() {
    setMood("happy");
    if (petted.current) return;
    petted.current = true;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const result = await petNyaki(token);
        if (result.granted > 0) {
          gainTicket(frameRef.current, ticketCountRef.current, result.granted);
        }
        if (uid) setLastTickets({ uid, value: result.tickets });
      } catch {
        petted.current = false;
      }
    })();
  }

  /** 사진이 늦게 뜨면 높이가 바뀐다 — 맨 아래를 보고 있었으면 계속 맨 아래로. */
  function followBottom() {
    const list = listRef.current;
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight;
  }

  const canSend = aiChat && !outOfTickets && !askingId && draft.trim() !== "";
  // 대화 맨 위 시각 — 첫 대화(남아 있는 가장 오래된 줄), 기록이 없으면 처음 연 때.
  const introAt = entries[0]?.createdAt ?? openedAt;

  return (
    <div ref={rootRef} className="nyk">
      <div ref={frameRef} className="nyk-frame">
        {/* 머리말 — 왼쪽 기록, 가운데 이름과 남은 티켓, 오른쪽 설정 */}
        <header className="nyk-head">
          <div className="nyk-head-tools start">
            <button
              type="button"
              className="nyk-round"
              title="기록"
              aria-label="기록"
              onClick={() => openSheet({ kind: "stats" })}
            >
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M6 19v-6M12 19V6M18 19v-9" />
              </svg>
            </button>
          </div>
          <div className="nyk-title">
            <h1 className="nyk-name">냐키</h1>
            {tickets ? (
              <p
                className={outOfTickets ? "nyk-plan empty" : "nyk-plan"}
                aria-label={`AI 티켓 ${shownLeft}장 남음`}
                title={ticketHelp(tickets)}
              >
                <TicketIcon />
                <span ref={ticketCountRef}>
                  <RollingNumber value={shownLeft} />
                </span>
                <span className="nyk-plan-limit">
                  / {tickets.limit.toLocaleString("ko-KR")}
                </span>
              </p>
            ) : null}
          </div>
          <div className="nyk-head-tools">
            <button
              type="button"
              className="nyk-round"
              title="설정"
              aria-label="설정"
              onClick={() => openSheet({ kind: "settings" })}
            >
              <svg viewBox="0 0 24 24" aria-hidden>
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
          </div>
        </header>

        {loadError ? (
          <div className="nyk-notice" role="alert">
            <p>{SAY.historyError(loadError)}</p>
            <Actions list={[["다시 불러오기", () => void load(), "strong"]]} />
          </div>
        ) : null}

        <ol
          ref={listRef}
          className="nyk-list"
          aria-live="polite"
          onScroll={(event) => {
            const list = event.currentTarget;
            stickToBottom.current =
              list.scrollHeight - list.scrollTop - list.clientHeight < 24;
          }}
        >
          {/* 맨 위 — 동그란 큰 냐키 얼굴과 첫 대화 시각, 그 아래 얼굴 · 이름이 붙은 인사(웹 채팅처럼).
              시각이 첫 줄의 날짜를 말하니 같은 날이면 날짜 줄을 또 넣지 않는다. */}
          <li className="nyk-intro">
            <span className="nyk-intro-face" aria-hidden>
              <NyakiFace className="size-full" />
            </span>
            {introAt ? (
              <p className="nyk-intro-time">{introLabel(introAt)}</p>
            ) : null}
          </li>
          <NyakiRow
            bubbles={[[SAY.hello], [SAY.greetingTitle], [SAY.greeting]]}
          />
          {entries.map((entry, index) => (
            <Fragment key={entry.id}>
              {(
                index === 0
                  ? !introAt || !sameDay(introAt, entry.createdAt)
                  : !sameDay(entries[index - 1].createdAt, entry.createdAt)
              ) ? (
                <li className="nyk-day">{dayLabel(entry.createdAt)}</li>
              ) : null}
              {entry.kind === "read" ? (
                <ReadRows
                  entry={entry}
                  copiedKey={copiedKey}
                  canAsk={aiChat && !outOfTickets}
                  onCopy={copy}
                  onRemove={remove}
                  onAsk={askAbout}
                  onWord={openWordForm}
                  onPhoto={followBottom}
                />
              ) : entry.kind === "ask" ? (
                <AskRows
                  entry={entry}
                  copiedKey={copiedKey}
                  onCopy={copy}
                  onRemove={remove}
                />
              ) : (
                entry.added.map((added) => (
                  <AddedRow key={added.wordId} added={added} />
                ))
              )}
            </Fragment>
          ))}
        </ol>

        {/* 아래 — 흰 입력칸. 위: 붙여 둔 읽은 글 · 질문, 아래 오른쪽: 단어 · 복습 · 보내기.
            냐키는 입력칸 바로 위 오른쪽에 앉는다(입력칸이 늘면 같이 올라간다). */}
        <footer className="nyk-foot">
          <SittingCat mood={mood} onPet={pet} />
          <div className={aiChat ? "nyk-composer ai" : "nyk-composer"}>
            {aiChat && context ? (
              <div className="nyk-context">
                <span className="nyk-context-label">읽은 글</span>
                <span className="nyk-context-text">
                  {shorten(context.text, 40)}
                </span>
                <button
                  type="button"
                  aria-label="붙인 글 빼기"
                  title="빼기"
                  onClick={() => {
                    setContext(null);
                    inputRef.current?.focus();
                  }}
                >
                  ×
                </button>
              </div>
            ) : null}
            {aiChat ? (
              <textarea
                ref={inputRef}
                className="nyk-input"
                rows={1}
                maxLength={MAX_QUESTION}
                aria-label="냐키에게 질문"
                value={draft}
                disabled={outOfTickets}
                placeholder={
                  outOfTickets
                    ? SAY.noTickets
                    : context
                      ? SAY.askAboutPlaceholder
                      : SAY.askPlaceholder
                }
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  // 한글 조합 중 Enter는 글자를 끝내는 것이라 보내지 않는다.
                  if (
                    event.key !== "Enter" ||
                    event.shiftKey ||
                    event.nativeEvent.isComposing
                  )
                    return;
                  event.preventDefault();
                  void send();
                }}
              />
            ) : (
              <p className="nyk-lock">
                <svg viewBox="0 0 24 24" aria-hidden>
                  <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
                  <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
                </svg>
                <span>{SAY.locked}</span>
              </p>
            )}
            <div className="nyk-tools">
              <button
                type="button"
                className="nyk-add"
                title="단어 추가"
                onClick={() => openWordForm(null)}
              >
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M12 6v12M6 12h12" />
                </svg>
                <span>단어</span>
              </button>
              <button
                type="button"
                className="nyk-add"
                title="복습할 단어 테스트"
                onClick={() => openReview()}
              >
                <svg viewBox="0 0 24 24" aria-hidden>
                  <rect x="4.5" y="7.5" width="12" height="12.5" rx="2" />
                  <path d="M8 4.5h9.5a2 2 0 0 1 2 2V16" />
                </svg>
                <span>복습</span>
              </button>
              <button
                type="button"
                className="nyk-add"
                title="단어장 보기"
                onClick={() => openSheet({ kind: "books" })}
              >
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M5 4.5h11a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z" />
                  <path d="M5 17a3 3 0 0 1 3-3h11" />
                </svg>
                <span>단어장</span>
              </button>
              {aiChat ? (
                <button
                  type="button"
                  className="nyk-send"
                  aria-label="보내기"
                  title="보내기"
                  disabled={!canSend}
                  onClick={() => void send()}
                >
                  <svg viewBox="0 0 24 24" aria-hidden>
                    <path d="M12 19V5M6 11l6-6 6 6" />
                  </svg>
                </button>
              ) : null}
            </div>
          </div>
        </footer>

        {sheet?.kind === "word" ? (
          <AppSheet title={SHEET_TITLES.word} site onClose={closeSheet}>
            <WordForm
              key={sheet.key}
              mode="create"
              sheet={{
                bookId: sheet.bookId,
                onSaved: (saved) => void wordSaved(saved, sheet.entryId),
                onCancel: closeSheet,
              }}
            />
          </AppSheet>
        ) : sheet?.kind === "review" ? (
          <ReviewSheet
            key={sheet.key}
            onClose={reviewClosed}
            onStats={() => switchSheet({ kind: "stats" })}
          />
        ) : sheet?.kind === "books" ? (
          <BooksSheet
            onClose={closeSheet}
            onReview={reviewBook}
            onAddWord={addWordTo}
            canScan={aiChat}
            onTickets={(tickets) => {
              if (uid) setLastTickets({ uid, value: tickets });
            }}
          />
        ) : sheet?.kind === "stats" ? (
          <StatsSheet
            onClose={closeSheet}
            onReview={() => openReview(true)}
            onAddWord={() => openWordForm(null, true)}
            onTickets={(tickets) => {
              if (uid) setLastTickets({ uid, value: tickets });
            }}
          />
        ) : sheet?.kind === "settings" ? (
          <SettingsSheet onClose={closeSheet} onClear={clearAll} />
        ) : null}
      </div>
    </div>
  );
}

/** 말풍선 하나 — [넣을 것, 덧붙일 클래스] */
type Bubble = [ReactNode, string?];

/** 말풍선 아래 알약 — [이름, 누르면 할 일, 굵게(strong) · 먹색 알약(accent)] */
type Action = [string, () => void, ("strong" | "accent")?];

/**
 * 냐키가 보내는 말 — 왼쪽 얼굴과 이름, 흰 말풍선을 차례로, 그 아래 알약 줄(children).
 * 냐키 말이 이어지면 얼굴 · 이름은 첫 묶음에만(nyaki-app.css).
 */
function NyakiRow({
  bubbles,
  face = true,
  children,
}: {
  bubbles: Bubble[];
  face?: boolean;
  children?: ReactNode;
}) {
  const body = (
    <>
      {bubbles.map(([content, extra], index) => (
        <div key={index} className={extra ? `nyk-msg ${extra}` : "nyk-msg"}>
          {typeof content === "string" ? (
            <div className="nyk-text">{content}</div>
          ) : (
            content
          )}
        </div>
      ))}
      {children}
    </>
  );
  if (!face) return <li className="nyk-row bot">{body}</li>;
  return (
    <li className="nyk-row bot with-face">
      <span className="nyk-face" aria-hidden>
        <NyakiFace className="size-full" />
      </span>
      <div className="nyk-stack">
        <p className="nyk-bot-name">냐키</p>
        {body}
      </div>
    </li>
  );
}

/** 말풍선 아래 알약 줄 */
function Actions({ list }: { list: Action[] }) {
  return (
    <div className="nyk-actions">
      {list.map(([label, onClick, style], index) => (
        <button key={index} type="button" className={style} onClick={onClick}>
          {label}
        </button>
      ))}
    </div>
  );
}

function copyLabel(copiedKey: string | null, key: string, label: string) {
  return copiedKey === key ? SAY.copied : label;
}

/** 맥에서 읽은 것 한 줄 → 내 사진 + 냐키 답(읽어 왔다 · 원문 · 번역) + 그 줄에서 넣은 단어 */
function ReadRows({
  entry,
  copiedKey,
  canAsk,
  onCopy,
  onRemove,
  onAsk,
  onWord,
  onPhoto,
}: {
  entry: LogEntry;
  copiedKey: string | null;
  canAsk: boolean;
  onCopy: (key: string, text: string) => void;
  onRemove: (entry: LogEntry) => Promise<void>;
  onAsk: (entry: LogEntry) => void;
  onWord: (entry: LogEntry) => void;
  onPhoto: () => void;
}) {
  const translation = entry.translation?.trim() ? entry.translation : null;
  const under: Action[] = [["단어장에 추가", () => onWord(entry), "accent"]];
  if (canAsk && entry.text) under.push(["물어보기", () => onAsk(entry)]);
  under.push([
    copyLabel(copiedKey, `${entry.id}:o`, translation ? "원문 복사" : "복사"),
    () => onCopy(`${entry.id}:o`, entry.text),
    "strong",
  ]);
  if (translation) {
    under.push([
      copyLabel(copiedKey, `${entry.id}:t`, "번역 복사"),
      () => onCopy(`${entry.id}:t`, translation),
    ]);
  }
  under.push(["지우기", () => void onRemove(entry)]);
  const bubbles: Bubble[] = [
    [SAY.read],
    [
      <div key="r" className="nyk-reading">
        {entry.text}
      </div>,
      "original",
    ],
  ];
  if (translation)
    bubbles.push([
      <div key="t" className="nyk-translation">
        {translation}
      </div>,
    ]);
  return (
    <>
      <li className="nyk-row me">
        <div className="nyk-me">
          {entry.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="nyk-photo"
              src={entry.photoUrl}
              alt="고른 화면"
              draggable={false}
              onLoad={onPhoto}
            />
          ) : (
            <div className="nyk-photo-gone">사진 없음</div>
          )}
          <div className="nyk-me-text">이 부분 읽어 줘</div>
        </div>
      </li>
      <NyakiRow bubbles={bubbles}>
        <Actions list={under} />
        {entry.note ? <p className="nyk-note">{entry.note}</p> : null}
      </NyakiRow>
      {entry.added.map((added) => (
        <AddedRow key={added.wordId} added={added} />
      ))}
    </>
  );
}

/** AI 문답 한 번 → 내 질문(먹색 말풍선, 붙인 읽은 글은 위에 작게) + 냐키 답 */
function AskRows({
  entry,
  copiedKey,
  onCopy,
  onRemove,
}: {
  entry: LogEntry;
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
  onRemove: (entry: LogEntry) => Promise<void>;
}) {
  const remove: Action = ["지우기", () => void onRemove(entry)];
  return (
    <>
      <li className="nyk-row me">
        <div className="nyk-me text-only">
          {entry.quote ? (
            <div className="nyk-me-quote">{entry.quote}</div>
          ) : null}
          <div className="nyk-me-text">{entry.question}</div>
        </div>
      </li>
      {entry.status === "waiting" ? (
        <NyakiRow
          bubbles={[[<Typing key="t" label={SAY.answering} />, "typing"]]}
        />
      ) : (
        <NyakiRow
          bubbles={[
            [
              <div key="a" className="nyk-text">
                <AnswerText text={entry.text} />
              </div>,
              entry.status === "failed" ? "answer muted" : "answer",
            ],
          ]}
        >
          {entry.status === "done" ? (
            <Actions
              list={[
                [
                  copyLabel(copiedKey, entry.id, "복사"),
                  () => onCopy(entry.id, plainAnswer(entry.text)),
                  "strong",
                ],
                remove,
              ]}
            />
          ) : entry.status === "failed" ? (
            <Actions list={[remove]} />
          ) : null}
          {entry.note ? <p className="nyk-note">{entry.note}</p> : null}
        </NyakiRow>
      )}
    </>
  );
}

/** 단어장에 넣은 단어 하나 → 냐키가 알려 주는 말(어느 단어장 · 단어 · 의미 · 사진) */
function AddedRow({ added }: { added: ChatAddedWord }) {
  return (
    <NyakiRow
      bubbles={[
        [SAY.added(added.bookTitle)],
        [
          <div key="c" className="nyk-added">
            {added.term ? (
              <div className="nyk-added-term">{shorten(added.term, 60)}</div>
            ) : null}
            {added.meaning ? (
              <div className="nyk-added-meaning">
                {shorten(added.meaning, 80)}
              </div>
            ) : null}
            {added.photo ? (
              <div className="nyk-added-meta">{SAY.photoIncluded}</div>
            ) : null}
          </div>,
        ],
      ]}
    />
  );
}

function Typing({ label }: { label: string }) {
  return (
    <>
      <span>{label}</span>
      <span className="nyk-dots" aria-hidden>
        <i />
        <i />
        <i />
      </span>
    </>
  );
}

/** 티켓 받는 법 — 웹 냐키 채팅 · 맥과 같은 말 */
function ticketHelp(tickets: AiTickets): string {
  const limit = tickets.limit.toLocaleString("ko-KR");
  if (tickets.resetsAt && tickets.monthly > 0) {
    const day = new Intl.DateTimeFormat("ko-KR", {
      month: "long",
      day: "numeric",
      timeZone: "Asia/Seoul",
    }).format(new Date(tickets.resetsAt));
    return `${day}에 ${tickets.monthly.toLocaleString("ko-KR")}장이 채워져요 · 출석 · 오늘 할 일로도 받아요(최대 ${limit}장)`;
  }
  return `출석 · 오늘 할 일로 받아요(최대 ${limit}장)`;
}
