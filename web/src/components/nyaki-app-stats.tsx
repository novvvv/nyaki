"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { smoothPath } from "@/components/charts/smooth-path";
import { LyingNyaki } from "@/components/lying-nyaki";
import { AppSheet } from "@/components/nyaki-app-sheets";
import { gainTicket, RollingNumber } from "@/components/ticket-burst";
import { TicketIcon } from "@/components/ticket-icon";
import {
  ApiError,
  checkIn,
  claimRewardEffect,
  fetchDailyAdded,
  fetchDailyReviewed,
  fetchDueCounts,
  fetchMasteryHistory,
  fetchProgress,
  petNyaki,
  type Attendance,
  type DailyAdded,
  type MasteryPoint,
  type Quest,
  type Quests,
  type Wallet,
} from "@/lib/api-client";
import { loadReviewPrefs } from "@/lib/phone-review";
import { resetLabel, studyNow } from "@/lib/study-day";

/**
 * 휴대폰 냐키(/app)의 기록 시트 — 맥 냐키 기록 화면(desktop/renderer/renderer.js의 renderStats)과 같다.
 *
 * 위에서부터: 오늘의 티켓(남은 장수 · 받는 법) → 출석(이번 주 출석한 날 점 일곱 개 · 연속 출석 · 출석 단추) →
 * Todo(오늘 할 일 세 가지) → 오늘(엎드린 냐키가 걸터앉은 카드: 복습 · 새 단어 · 남은 복습) → 14일 그래프(복습 | 추가 | 기억).
 * 숫자는 모두 서버가 센다. 하루는 오전 5시에 바뀐다.
 * 티켓을 받으면 큰 티켓이 이 화면 가운데에서 남은 장수로 날아가고, 닿을 때 숫자가 굴러 오른다(RollingNumber가 기다린다).
 */

const CHART_DAYS = 14;
/** 기록 화면의 냐키는 반응 없이 엎드려 있다 — 맥 기록 화면과 같다. */
const RESTING = { reaction: null, n: 0 } as const;
const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];

const SAY = {
  loading: "기록을 가져오는 중이다냥…",
  failed: "기록을 못 가져왔다냥. 조금 뒤 다시 해 달라냥.",
  ticketsIntro: (attendance: number, quests: number) =>
    `출석하면 ${attendance}장, 오늘 할 일을 다 하면 ${quests}장 더 준다냥. 티켓 한 장이면 한 번 물어볼 수 있다냥.`,
  checkInLine: (reward: number) => `하루 한 번, 누르면 ${reward}장이다냥`,
  checkInFull: "가득 찼다냥 · 티켓을 쓰면 다시 받을 수 있다냥",
  checkInAgain: (when: string) => `${when}에 다시 받을 수 있다냥`,
  checkInFullDone: "출석했다냥 · 티켓이 가득 차서 이번엔 못 받았다냥",
  checkInFailed: "출석을 못 했다냥. 조금 뒤 다시 눌러 달라냥.",
  questPetHint: "나를 한 번 쓰다듬어 달라냥",
  questAddHint: "단어나 빈칸 노트 하나면 된다냥",
  questReviewEmpty: "복습할 카드가 없다냥 · 단어를 하나 넣어 달라냥",
  allDone: "오늘 복습은 다 했다냥!",
  nothingDue: "지금 복습할 단어가 없다냥.",
  streak: (days: number) => `${days}일 연속`,
  noStreak: "오늘 시작해 보자냥",
  empty: "아직 기록이 없다냥.",
} as const;

/** 로컬 날짜 YYYY-MM-DD — 서버가 시차를 받아 주는 날짜와 같은 꼴 */
function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 냐키의 오늘에서 offset일 떨어진 날(정오 — 서머타임에도 날짜가 안 밀리게) */
function dayAt(today: Date, offset: number): Date {
  const date = new Date(today);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return date;
}

function countsByDay(rows: DailyAdded[]): Map<string, number> {
  return new Map(rows.map((row) => [row.date, row.count]));
}

/** 그날 끝의 외운 카드 수와 전체 카드 수 — 모든 단어장을 더한 값 */
interface Memory {
  ok: number;
  cards: number;
}

/** 단어장별 날짜별 기억(/v1/stats/mastery-history)을 날짜마다 더한다. 카드가 없던 날은 오지 않는다. */
function memoryByDay(history: Record<string, MasteryPoint[]>): Map<string, Memory> {
  const byDay = new Map<string, Memory>();
  for (const points of Object.values(history)) {
    for (const point of points) {
      const sum = byDay.get(point.date) ?? { ok: 0, cards: 0 };
      sum.ok += point.ok;
      sum.cards += point.cards;
      byDay.set(point.date, sum);
    }
  }
  return byDay;
}

type ChartTab = "reviewed" | "added" | "memory";

interface Daily {
  attendance: Attendance;
  quests: Quests;
  tickets: Wallet;
}

type Load =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      daily: Daily | null;
      reviewed: DailyAdded[];
      added: DailyAdded[];
      memory: Map<string, Memory>;
      due: number | null;
    };

/** 지금 복습할 카드 — 복습에서 고른 단어장 것만(고르지 않았으면 전체). 맥 기록 화면과 같다. */
function chosenDue(total: number, byBook: Record<string, number>): number {
  const books = loadReviewPrefs().books;
  if (books === null) return total;
  return books.reduce((sum, id) => sum + (byBook[id] ?? 0), 0);
}

export function StatsSheet({
  onClose,
  onReview,
  onAddWord,
  onTickets,
}: {
  onClose: () => void;
  /** 복습 시트를 연다 */
  onReview: () => void;
  /** 단어장에 추가 폼을 연다 */
  onAddWord: () => void;
  /** 남은 티켓이 바뀌었다 — 채팅 머리말 숫자도 맞춘다 */
  onTickets: (tickets: Wallet) => void;
}) {
  const { getToken } = useAuth();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [tab, setTab] = useState<ChartTab>("reviewed");
  const [checkingIn, setCheckingIn] = useState(false);
  const [fullOnCheckIn, setFullOnCheckIn] = useState(false);
  const [checkInError, setCheckInError] = useState(false);
  const [today] = useState(() => studyNow());
  const rootRef = useRef<HTMLDivElement>(null);
  const balanceRef = useRef<HTMLSpanElement>(null);
  const petting = useRef(false);
  // 부모가 다시 그려도 받기를 처음부터 다시 하지 않게 — 늘 최신 onTickets를 부른다.
  const ticketsTo = useRef(onTickets);
  useEffect(() => {
    ticketsTo.current = onTickets;
  });

  /** 받은 티켓 — 큰 티켓을 이 시트 가운데에 띄워 남은 장수로 날린다. 숫자는 닿을 때 구른다. */
  const showGain = useCallback((amount: number) => {
    gainTicket(
      rootRef.current?.closest<HTMLElement>(".nyk-sheet") ?? null,
      balanceRef.current,
      amount,
    );
  }, []);

  const setDaily = useCallback(
    (change: (daily: Daily) => Daily) =>
      setLoad((prev) =>
        prev.status === "ready" && prev.daily
          ? { ...prev, daily: change(prev.daily) }
          : prev,
      ),
    [],
  );

  const fetchAll = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) throw new ApiError(SAY.failed, 401);
      const [progress, reviewed, added, memory, due] = await Promise.allSettled([
        fetchProgress(token),
        fetchDailyReviewed(token, CHART_DAYS),
        fetchDailyAdded(token, CHART_DAYS),
        fetchMasteryHistory(token, CHART_DAYS),
        fetchDueCounts(token),
      ]);
      if (reviewed.status === "rejected") throw reviewed.reason;
      const p = progress.status === "fulfilled" ? progress.value : null;
      const daily =
        p?.attendance && p.quests && p.tickets
          ? { attendance: p.attendance, quests: p.quests, tickets: p.tickets }
          : null;
      setLoad({
        status: "ready",
        daily,
        reviewed: reviewed.value,
        added: added.status === "fulfilled" ? added.value : [],
        memory:
          memory.status === "fulfilled"
            ? memoryByDay(memory.value)
            : new Map(),
        due:
          due.status === "fulfilled"
            ? chosenDue(due.value.total, due.value.byBook)
            : null,
      });
      if (daily) ticketsTo.current(daily.tickets);
    } catch (error) {
      setLoad({
        status: "error",
        message: error instanceof ApiError ? error.message : SAY.failed,
      });
    }
  }, [getToken]);

  // 처음 열 때 받는다 — 이펙트 본문에서 곧바로 setState가 일어나지 않게 async로 감싼다.
  useEffect(() => {
    void (async () => {
      await fetchAll();
    })();
  }, [fetchAll]);

  // 다른 화면(웹 · 맥 · 복습 · 단어 추가)에서 오늘 할 일을 다 해 조용히 받은 티켓 — 아직 아무 데서도
  // 안 보여 줬으면 여기서 한 번(계정에 한 번 — 서버가 센다). 남은 장수가 화면에 그려진 뒤에 잡아야
  // 티켓이 날아갈 곳이 있다.
  const unseen =
    load.status === "ready" && load.daily?.quests.rewardUnseen === true;
  const claimed = useRef(false);
  useEffect(() => {
    if (!unseen || claimed.current) return;
    claimed.current = true;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const claim = await claimRewardEffect(token);
        setDaily((value) => ({
          ...value,
          quests: { ...value.quests, rewardUnseen: false },
          tickets: claim.tickets,
        }));
        ticketsTo.current(claim.tickets);
        if (claim.show && claim.amount > 0) showGain(claim.amount);
      } catch {
        // 못 잡으면 보여 주지 않는다 — 다음에 열 때 다시 묻는다.
      }
    })();
  }, [getToken, setDaily, showGain, unseen]);

  async function doCheckIn() {
    if (load.status !== "ready" || !load.daily) return;
    if (checkingIn || load.daily.attendance.checkedInToday) return;
    setCheckingIn(true);
    setCheckInError(false);
    try {
      const token = await getToken();
      if (!token) return;
      const result = await checkIn(token);
      setDaily((value) => ({
        ...value,
        attendance: result.attendance,
        tickets: result.tickets,
      }));
      ticketsTo.current(result.tickets);
      setFullOnCheckIn(result.first && result.granted === 0);
      if (result.granted > 0) showGain(result.granted);
    } catch {
      setCheckInError(true);
    } finally {
      setCheckingIn(false);
    }
  }

  async function doPet() {
    if (load.status !== "ready" || !load.daily || petting.current) return;
    petting.current = true;
    try {
      const token = await getToken();
      if (!token) return;
      const result = await petNyaki(token);
      setDaily((value) => ({
        ...value,
        quests: result.quests,
        tickets: result.tickets,
      }));
      ticketsTo.current(result.tickets);
      if (result.granted > 0) showGain(result.granted);
    } catch {
      // 다시 누르면 된다.
    } finally {
      petting.current = false;
    }
  }

  let body;
  if (load.status === "loading") {
    body = <p className="nyk-review-note">{SAY.loading}</p>;
  } else if (load.status === "error") {
    body = (
      <>
        <p className="nyk-review-note">{load.message}</p>
        <button
          type="button"
          className="nyk-stats-retry"
          onClick={() => {
            setLoad({ status: "loading" });
            void fetchAll();
          }}
        >
          다시 하기
        </button>
      </>
    );
  } else {
    const { daily } = load;
    body = (
      <>
        {daily ? (
          <>
            <TicketsCard daily={daily} balanceRef={balanceRef} />
            <AttendanceCard
              today={today}
              attendance={daily.attendance}
              tickets={daily.tickets}
              checkingIn={checkingIn}
              fullOnCheckIn={fullOnCheckIn}
              failed={checkInError}
              onCheckIn={() => void doCheckIn()}
            />
            <TodoCard
              quests={daily.quests}
              onPet={() => void doPet()}
              onAddWord={onAddWord}
              onReview={onReview}
            />
          </>
        ) : null}
        <TodayCard
          today={today}
          reviewed={load.reviewed}
          added={load.added}
          due={load.due}
          onReview={onReview}
        />
        <ChartCard
          today={today}
          reviewed={load.reviewed}
          added={load.added}
          memory={load.memory}
          tab={tab}
          onTab={setTab}
        />
      </>
    );
  }

  return (
    <AppSheet title="기록" onClose={onClose}>
      <div ref={rootRef} className="nyk-stats">
        {body}
      </div>
    </AppSheet>
  );
}

/** 오늘의 티켓 — 이름과 남은 티켓, 받는 법. 무료면 아래에 Pro 한 줄. */
function TicketsCard({
  daily,
  balanceRef,
}: {
  daily: Daily;
  balanceRef: React.RefObject<HTMLSpanElement | null>;
}) {
  const { attendance, quests, tickets } = daily;
  return (
    <section className="nyk-stats-section" aria-label="오늘의 티켓">
      <div className="nyk-stats-head">
        <p className="nyk-stats-label">오늘의 티켓</p>
        <p
          className="nyk-stats-balance"
          aria-label={`AI 티켓 ${tickets.left}장 남음`}
        >
          <TicketIcon />
          <span ref={balanceRef} className="nyk-stats-left">
            <RollingNumber value={tickets.left} />
          </span>
          <span>/ {tickets.limit.toLocaleString("ko-KR")}</span>
        </p>
      </div>
      <p className="nyk-stats-note">
        {SAY.ticketsIntro(attendance.reward, quests.reward)}
      </p>
      {tickets.plan === "free" ? (
        <Link href="/pricing" className="nyk-stats-pro">
          Pro는 출석 · 오늘 할 일마다 5장
        </Link>
      ) : null}
    </section>
  );
}

/** 출석 — 이번 주 출석한 날(점 일곱 개, 서버가 센다)과 연속 출석 일수, 그 아래 출석 단추. */
function AttendanceCard({
  today,
  attendance,
  tickets,
  checkingIn,
  fullOnCheckIn,
  failed,
  onCheckIn,
}: {
  today: Date;
  attendance: Attendance;
  tickets: Wallet;
  checkingIn: boolean;
  fullOnCheckIn: boolean;
  failed: boolean;
  onCheckIn: () => void;
}) {
  const checked = new Set(attendance.week);
  const back = (today.getDay() + 6) % 7;
  const full = tickets.left >= tickets.limit;
  const hint = failed
    ? SAY.checkInFailed
    : attendance.checkedInToday
      ? fullOnCheckIn
        ? SAY.checkInFullDone
        : SAY.checkInAgain(resetLabel(attendance.nextResetAt))
      : full
        ? SAY.checkInFull
        : SAY.checkInLine(attendance.reward);
  const label = attendance.checkedInToday
    ? "출석 완료"
    : checkingIn
      ? "출석하는 중…"
      : full
        ? "출석하기"
        : `출석하고 ${attendance.reward}장 받기`;
  return (
    <section className="nyk-stats-section" aria-label="출석">
      <div className="nyk-stats-head">
        <p className="nyk-stats-label">출석</p>
        <span
          className={
            attendance.streak > 0 ? "nyk-stats-streak on" : "nyk-stats-streak"
          }
        >
          {attendance.streak > 0 ? SAY.streak(attendance.streak) : SAY.noStreak}
        </span>
      </div>
      <div className="nyk-stats-week">
        {WEEKDAYS.map((name, index) => {
          const offset = index - back;
          const on = checked.has(dayKey(dayAt(today, offset)));
          return (
            <span
              key={name}
              className={[
                "nyk-stats-day",
                on && "on",
                offset === 0 && "today",
                offset > 0 && "future",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <i />
              {name}
            </span>
          );
        })}
      </div>
      <div className="nyk-stats-checkin">
        <p className="nyk-stats-hint">{hint}</p>
        <button
          type="button"
          className="nyk-stats-checkin-go"
          disabled={attendance.checkedInToday || checkingIn}
          onClick={onCheckIn}
        >
          {label}
        </button>
      </div>
    </section>
  );
}

/** 할 일 한 줄 — 동그라미(다 하면 체크) · 이름 · 도움말 · 단추(다 하면 단추 없음). */
function QuestRow({
  quest,
  title,
  hint,
  action,
}: {
  quest: Quest;
  title: string;
  hint: string;
  action: [string, () => void] | null;
}) {
  return (
    <li className={`nyk-stats-quest ${quest.status}`}>
      <span className="nyk-stats-check" aria-hidden>
        {quest.status === "done" ? (
          <svg viewBox="0 0 16 16">
            <path d="m3.5 8.5 3 3 6-6.5" />
          </svg>
        ) : null}
      </span>
      <div className="nyk-stats-quest-text">
        <p className="nyk-stats-quest-title">{title}</p>
        {hint ? <p className="nyk-stats-hint">{hint}</p> : null}
      </div>
      {quest.status !== "done" && action ? (
        <button
          type="button"
          className="nyk-stats-quest-go"
          onClick={action[1]}
        >
          {action[0]}
        </button>
      ) : null}
    </li>
  );
}

/** Todo — 오늘 할 일 세 가지. 오른쪽엔 한 개수만. */
function TodoCard({
  quests,
  onPet,
  onAddWord,
  onReview,
}: {
  quests: Quests;
  onPet: () => void;
  onAddWord: () => void;
  onReview: () => void;
}) {
  const done = [quests.pet, quests.addWord, quests.review].filter(
    (quest) => quest.status === "done",
  ).length;
  return (
    <section className="nyk-stats-section" aria-label="Todo">
      <div className="nyk-stats-head">
        <p className="nyk-stats-label">Todo</p>
        <span
          className={done === 3 ? "nyk-stats-streak on" : "nyk-stats-streak"}
        >
          {done}/3
        </span>
      </div>
      <ul className="nyk-stats-quests">
        <QuestRow
          quest={quests.pet}
          title="냐키 쓰다듬기"
          hint={quests.pet.status === "done" ? "" : SAY.questPetHint}
          action={["쓰다듬기", onPet]}
        />
        <QuestRow
          quest={quests.addWord}
          title="단어 추가하기"
          hint={quests.addWord.status === "done" ? "" : SAY.questAddHint}
          action={["추가하기", onAddWord]}
        />
        <QuestRow
          quest={quests.review}
          title="복습하기"
          hint={quests.review.status === "empty" ? SAY.questReviewEmpty : ""}
          action={
            quests.review.status === "open" ? ["복습하기", onReview] : null
          }
        />
      </ul>
    </section>
  );
}

/** 오늘 — 엎드린 냐키가 걸터앉은 카드. 복습 · 새 단어 · 남은 복습, 그리고 지금 복습하기. */
function TodayCard({
  today,
  reviewed,
  added,
  due,
  onReview,
}: {
  today: Date;
  reviewed: DailyAdded[];
  added: DailyAdded[];
  due: number | null;
  onReview: () => void;
}) {
  const key = dayKey(today);
  const done = countsByDay(reviewed).get(key) ?? 0;
  const fresh = countsByDay(added).get(key) ?? 0;
  return (
    <div className="nyk-review-stage done nyk-stats-stage">
      <span className="nyk-review-cat" aria-hidden>
        <LyingNyaki play={RESTING} />
      </span>
      <div className="nyk-stats-today">
        <p className="nyk-stats-label">오늘</p>
        <div className="nyk-stats-numbers">
          {(
            [
              ["복습", done],
              ["새 단어", fresh],
              ["남은 복습", due ?? "–"],
            ] as const
          ).map(([label, value]) => (
            <p key={label} className="nyk-stats-number">
              <b>{value}</b>
              <span>{label}</span>
            </p>
          ))}
        </div>
        {due !== null && due > 0 ? (
          <button type="button" className="nyk-stats-go" onClick={onReview}>
            지금 복습하기 · {due}
          </button>
        ) : due === 0 ? (
          <p className="nyk-stats-note">
            {done > 0 ? SAY.allDone : SAY.nothingDue}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * 14일 그래프 — 복습 | 추가 | 기억을 칸 단추로 바꾼다.
 * 복습 · 추가는 날마다 막대(가장 많았던 날은 진하게 + MAX), 기억은 그날 끝의 외운 카드 곡선이다.
 */
function ChartCard({
  today,
  reviewed,
  added,
  memory,
  tab,
  onTab,
}: {
  today: Date;
  reviewed: DailyAdded[];
  added: DailyAdded[];
  memory: Map<string, Memory>;
  tab: ChartTab;
  onTab: (tab: ChartTab) => void;
}) {
  const dates = Array.from({ length: CHART_DAYS }, (_, index) =>
    dayAt(today, index - CHART_DAYS + 1),
  );
  const first = dates[0];
  let total: string;
  let chart: React.ReactNode;
  if (tab === "memory") {
    // 카드가 없던 날은 서버가 보내지 않는다 — 그날은 0장이다.
    const days = dates.map((date) => ({
      date,
      ...(memory.get(dayKey(date)) ?? { ok: 0, cards: 0 }),
    }));
    const last = days[days.length - 1];
    total = `외운 카드 ${last.ok} / 전체 ${last.cards}`;
    chart = <MemoryChart days={days} />;
  } else {
    const counts = countsByDay(tab === "added" ? added : reviewed);
    const days = dates.map((date) => ({
      date,
      count: counts.get(dayKey(date)) ?? 0,
    }));
    total = `${CHART_DAYS}일 · ${days.reduce((sum, day) => sum + day.count, 0)}`;
    chart = <DayBars days={days} />;
  }
  return (
    <section className="nyk-stats-section">
      <div className="nyk-stats-head">
        <div className="nyk-stats-tabs" role="group" aria-label="그래프">
          {(
            [
              ["reviewed", "복습"],
              ["added", "추가"],
              ["memory", "기억"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => onTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="nyk-stats-total">{total}</span>
      </div>
      <div key={tab}>{chart}</div>
      <div className="nyk-stats-axis">
        <span>
          {first.getMonth() + 1}/{first.getDate()}
        </span>
        <span>오늘</span>
      </div>
    </section>
  );
}

/** 날마다 막대 — 가장 많았던 날만 진하게 + MAX. 열 때와 칸을 바꿀 때 왼쪽부터 차례로 자란다. */
function DayBars({ days }: { days: { date: Date; count: number }[] }) {
  const max = Math.max(0, ...days.map((day) => day.count));
  const maxAt = max > 0 ? days.map((day) => day.count).lastIndexOf(max) : -1;
  if (max === 0) {
    return (
      <div className="nyk-stats-chart empty">
        <p className="nyk-stats-note">{SAY.empty}</p>
      </div>
    );
  }
  return (
    <div className="nyk-stats-chart">
      {days.map((day, index) => (
        <span
          key={index}
          className={index === maxAt ? "nyk-stats-col max" : "nyk-stats-col"}
          title={`${day.date.getMonth() + 1}/${day.date.getDate()} · ${day.count}`}
        >
          <i
            className="nyk-stats-bar"
            style={
              {
                height: `${day.count > 0 ? Math.max((day.count / max) * 100, 4) : 0}%`,
                "--i": index,
              } as React.CSSProperties
            }
          >
            {index === maxAt ? (
              <span className="nyk-stats-max">MAX {max}</span>
            ) : null}
          </i>
        </span>
      ))}
    </div>
  );
}

/**
 * 기억 — 그날 끝의 외운 카드(진한 곡선)와 전체 카드(옅은 점선)를 겹쳐 그린다. 둘 사이 틈이
 * 아직 못 외운 카드다. 처음 날이 왼쪽 끝, 오늘이 오른쪽 끝이고 오늘에 점을 찍는다.
 * 열 때와 칸을 바꿀 때 왼쪽부터 그려진다. SVG는 0~100 좌표로 그리고 늘려 쓴다(선 굵기는 그대로).
 */
function MemoryChart({
  days,
}: {
  days: { date: Date; ok: number; cards: number }[];
}) {
  const top = Math.max(0, ...days.map((day) => day.cards));
  if (top === 0) {
    return (
      <div className="nyk-stats-chart empty">
        <p className="nyk-stats-note">{SAY.empty}</p>
      </div>
    );
  }
  const n = days.length;
  const x = (index: number) => (index / (n - 1)) * 100;
  const y = (value: number) => 100 - (value / top) * 100;
  const okLine = smoothPath(days.map((day, i) => ({ x: x(i), y: y(day.ok) })));
  const cardLine = smoothPath(
    days.map((day, i) => ({ x: x(i), y: y(day.cards) })),
  );
  const last = days[n - 1];
  return (
    <div
      className="nyk-stats-chart memory"
      role="img"
      aria-label={`최근 ${n}일 외운 카드 — 오늘 ${last.ok}장, 전체 ${last.cards}장`}
    >
      <div className="nyk-memory-plot">
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none">
          <path
            d={`${cardLine} L100,100 L0,100 Z`}
            className="nyk-memory-cards-fill"
          />
          <path
            d={cardLine}
            className="nyk-memory-cards"
            vectorEffect="non-scaling-stroke"
          />
          <path d={`${okLine} L100,100 L0,100 Z`} className="nyk-memory-ok-fill" />
          <path
            d={okLine}
            className="nyk-memory-ok"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <i
          aria-hidden
          className="nyk-memory-dot"
          style={{ top: `${y(last.ok)}%` }}
        />
        <div aria-hidden className="nyk-memory-hits">
          {days.map((day, index) => (
            <span
              key={index}
              title={`${day.date.getMonth() + 1}/${day.date.getDate()} · 외운 카드 ${day.ok} / ${day.cards}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
