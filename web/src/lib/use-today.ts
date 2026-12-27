"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import type { DailyTicketsData } from "@/components/today-tickets";
import type {
  TodayBook,
  TodayViewProps,
  WeekDay,
} from "@/components/today-view";
import {
  checkIn,
  claimRewardEffect,
  fetchDailyReviewed,
  fetchDueCounts,
  fetchProgress,
  petNyaki,
  type Attendance,
  type DailyReviewed,
  type DueCounts,
  type Quests,
  type Wallet,
} from "@/lib/api-client";
import { studyNow } from "@/lib/study-day";
import { useVocab } from "@/lib/vocab-store";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 로컬 날짜 YYYY-MM-DD — 서버도 보낸 시차 기준으로 같은 꼴을 준다. */
function localDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 이번 주 월요일부터 일요일까지. 복습 기록은 지난 7일치만 있으면 다 덮인다. */
function buildWeek(today: Date, reviewed: DailyReviewed[]): WeekDay[] {
  const byDate = new Map(
    reviewed.map((row) => [row.date, row.reviews ?? row.count]),
  );
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const todayKey = localDate(today);

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const key = localDate(date);
    return {
      date: key,
      weekday: WEEKDAYS[date.getDay()],
      day: date.getDate(),
      reviews: byDate.get(key) ?? 0,
      isToday: key === todayKey,
      isFuture: key > todayKey,
    };
  });
}

/**
 * 오늘 화면의 데이터 — 앱의 오늘 화면(app/today)과 브라우저 메인이 같이 쓴다.
 * 숫자는 모두 서버가 센 값이다 — 복습 수, 이번 주 기록, 출석, 오늘 할 일, 티켓, 단어장 암기율.
 * 하루는 오전 5시에 바뀐다(lib/study-day.ts).
 * `bookLimit`: 보여 줄 단어장 수(복습할 카드가 많은 순).
 */
export function useToday(bookLimit: number): TodayViewProps {
  const { getToken } = useAuth();
  const { wordBooks, summaries, loading } = useVocab();
  const [due, setDue] = useState<DueCounts | null>(null);
  const [reviewed, setReviewed] = useState<DailyReviewed[]>([]);
  const [attendance, setAttendance] = useState<Attendance | null>(null);
  const [quests, setQuests] = useState<Quests | null>(null);
  const [tickets, setTickets] = useState<Wallet | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const [fullOnCheckIn, setFullOnCheckIn] = useState(false);
  const [gain, setGain] = useState<DailyTicketsData["gain"]>(null);
  const gainKey = useRef(0);
  const petting = useRef(false);
  // 날짜는 화면을 연 순간으로 고정한다 — 그리는 중에 하루가 바뀌어도 흔들리지 않게.
  const [today] = useState(() => studyNow());
  // 오전 5시가 지나면 출석 · 할 일을 다시 받는다.
  const [refresh, setRefresh] = useState(0);

  function showGain(amount: number) {
    if (amount <= 0) return;
    gainKey.current += 1;
    setGain({ amount, key: gainKey.current });
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await getToken();
      if (!token) return;
      // 하나가 실패해도 나머지는 보여 준다.
      const [dueResult, reviewedResult, progressResult] =
        await Promise.allSettled([
          fetchDueCounts(token),
          fetchDailyReviewed(token, 7),
          fetchProgress(token),
        ]);
      if (cancelled) return;
      if (dueResult.status === "fulfilled") setDue(dueResult.value);
      if (reviewedResult.status === "fulfilled")
        setReviewed(reviewedResult.value);
      if (progressResult.status === "fulfilled") {
        const progress = progressResult.value;
        setAttendance(progress.attendance ?? null);
        setQuests(progress.quests ?? null);
        setTickets(progress.tickets ?? null);
        setFullOnCheckIn(false);
        // 단어 추가 · 복습으로 할 일을 다 해 조용히 들어간 티켓 — 아직 어느 기기도 보여 주지
        // 않았으면 서버에 먼저 잡고 보여 준다. 계정에 한 번뿐이라 다른 기기 · 다시 열어도 안 나온다.
        if (progress.quests?.rewardUnseen) {
          try {
            const claim = await claimRewardEffect(token);
            if (cancelled) return;
            setTickets(claim.tickets);
            if (claim.show) showGain(claim.amount);
          } catch {
            // 못 잡으면 보여 주지 않는다 — 다음에 열 때 다시 묻는다.
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken, refresh]);

  // 다음 오전 5시가 지나면 서버에 다시 묻는다. 몇 초 어긋날 수 있어 조금 늦게.
  const nextResetAt = attendance?.nextResetAt;
  useEffect(() => {
    if (!nextResetAt) return;
    const wait = new Date(nextResetAt).getTime() - Date.now();
    // setTimeout은 24.8일을 넘기면 바로 불린다 — 하루 안쪽이라 걱정 없다.
    const timer = window.setTimeout(
      () => setRefresh((n) => n + 1),
      Math.max(wait, 0) + 2_000,
    );
    return () => window.clearTimeout(timer);
  }, [nextResetAt]);

  const week = useMemo(() => buildWeek(today, reviewed), [today, reviewed]);

  // 복습할 카드가 많은 단어장부터, 같으면 내가 정한 순서대로.
  const books = useMemo<TodayBook[]>(() => {
    const byBook = due?.byBook ?? {};
    return [...wordBooks]
      .map((book, order) => ({
        order,
        id: book.id,
        title: book.title,
        items: summaries[book.id]?.itemCount ?? book.words.length,
        mastery: summaries[book.id]?.masteryRate ?? 0,
        due: byBook[book.id] ?? 0,
      }))
      .sort((a, b) => b.due - a.due || a.order - b.order)
      .slice(0, bookLimit)
      .map((book) => ({
        id: book.id,
        title: book.title,
        items: book.items,
        mastery: book.mastery,
        due: book.due,
      }));
  }, [wordBooks, summaries, due, bookLimit]);

  async function handleCheckIn() {
    if (checkingIn || attendance?.checkedInToday) return;
    setCheckingIn(true);
    try {
      const token = await getToken();
      if (!token) return;
      const result = await checkIn(token);
      setAttendance(result.attendance);
      setTickets(result.tickets);
      setFullOnCheckIn(result.first && result.granted === 0);
      showGain(result.granted);
    } catch {
      // 버튼이 그대로 남아 다시 누를 수 있다.
    } finally {
      setCheckingIn(false);
    }
  }

  async function handlePet() {
    // 이미 쓰다듬었으면 고양이만 반응한다.
    if (petting.current || quests?.pet.status === "done") return;
    petting.current = true;
    try {
      const token = await getToken();
      if (!token) return;
      const result = await petNyaki(token);
      setQuests(result.quests);
      setTickets(result.tickets);
      // 쓰다듬어서 그 자리에서 받은 보상 — 서버가 '보여 줬음'을 남겨 다른 기기에서는 다시 안 나온다.
      showGain(result.granted);
    } catch {
      // 다시 누르면 된다.
    } finally {
      petting.current = false;
    }
  }

  const firstBook = wordBooks[0]?.id;
  const daily: DailyTicketsData | null =
    attendance && quests && tickets
      ? {
          attendance,
          quests,
          tickets,
          checkingIn,
          gain,
          fullOnCheckIn,
          addHref: firstBook
            ? `/word-books/${firstBook}/words/new`
            : "/word-books/new",
          onCheckIn: () => void handleCheckIn(),
          onPet: () => void handlePet(),
        }
      : null;

  return {
    dateLabel: `${today.getMonth() + 1}월 ${today.getDate()}일 ${WEEKDAYS[today.getDay()]}요일`,
    due: due?.total ?? null,
    week,
    streak: attendance?.streak ?? null,
    checkedIn: attendance?.checkedInToday ?? false,
    checkingIn,
    onCheckIn: () => void handleCheckIn(),
    daily,
    books,
    booksLoading: loading,
  };
}
