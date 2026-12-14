"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import {
  MemoryCurve,
  type MemoryPoint,
} from "@/components/charts/memory-curve";
import { IndexLabel, SleepingNyaki } from "@/components/minimal-ui";
import type { TodayViewProps } from "@/components/today-view";
import { fetchMasteryHistory, type MasteryPoint } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { activeWords, useVocab } from "@/lib/vocab-store";

/** 최근 적은 단어 한 장. */
export interface RecentWord {
  id: string;
  term: string;
  reading?: string;
  meaning: string;
  bookId: string;
  /** YYYY-MM-DD(로컬) */
  date: string;
}

/**
 * 기억 단계 — 서버가 단어장마다 센 "다음 복습까지 남은 간격" 6칸을 합친 것.
 * 새 카드 · 익히는 중 · 1일 · 3일 · 1주 · 1달+ 순(api-client의 BookSummary.stages).
 * 간격이 길수록 오래 기억하는 카드다. 맨 끝 칸(1달+)을 장기 기억으로 본다.
 */
const STAGES = ["새 카드", "익히는 중", "1일", "3일", "1주", "1달+"];
/** 칸마다 먹의 진하기 — 짧은 기억은 옅게, 긴 기억은 진하게(한 색의 단계). */
const STAGE_INK = [
  "bg-ink/15",
  "bg-ink/25",
  "bg-ink/40",
  "bg-ink/55",
  "bg-ink/75",
  "bg-ink",
];
const RECENT_LIMIT = 6;
const CURVE_DAYS = 30;

function localDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

function dateLabel(key: string): string {
  const [, m, d] = key.split("-");
  return `${Number(m)}월 ${Number(d)}일`;
}

/** 단어장별 날짜별 기록을 날짜마다 더한다 — 모든 단어장을 합친 곡선. */
function sumByDate(history: Record<string, MasteryPoint[]>): MemoryPoint[] {
  const byDate = new Map<string, MemoryPoint>();
  for (const points of Object.values(history)) {
    for (const point of points) {
      const sum = byDate.get(point.date) ?? {
        date: point.date,
        ok: 0,
        cards: 0,
      };
      sum.ok += point.ok;
      sum.cards += point.cards;
      byDate.set(point.date, sum);
    }
  }
  return [...byDate.values()]
    .filter((point) => point.cards > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

interface MemoryNote {
  stages: number[] | null;
  /** 받는 중이면 null */
  curve: MemoryPoint[] | null;
  recent: RecentWord[];
}

/**
 * 메인의 노트 데이터. 기억 단계와 최근 단어는 이미 받아 둔 것으로 만들고,
 * 기억 곡선만 통계 화면과 같은 API(/v1/stats/mastery-history)로 받는다.
 */
function useMemoryNote(): MemoryNote {
  const { getToken } = useAuth();
  const { wordBooks, summaries } = useVocab();
  const [history, setHistory] = useState<Record<string, MasteryPoint[]> | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await getToken();
      if (!token) return;
      try {
        const rows = await fetchMasteryHistory(token, CURVE_DAYS);
        if (!cancelled) setHistory(rows);
      } catch {
        // 곡선 하나 때문에 메인을 못 보게 만들지 않는다 — 빈 곡선으로 둔다.
        if (!cancelled) setHistory({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken]);

  const curve = useMemo(() => (history ? sumByDate(history) : null), [history]);

  const { stages, recent } = useMemo(() => {
    const stages = STAGES.map(() => 0);
    let counted = false;
    for (const book of wordBooks) {
      const row = summaries[book.id]?.stages ?? [];
      if (row.length === 0) continue;
      counted = true;
      row.forEach((n, i) => {
        if (i < stages.length) stages[i] += n;
      });
    }
    const recent = wordBooks
      .flatMap((book) =>
        activeWords(book).map((word) => ({
          id: word.id,
          term: word.term,
          reading: word.pronunciation,
          meaning: word.meaning,
          bookId: book.id,
          createdAt: word.createdAt,
        })),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, RECENT_LIMIT)
      .map(({ createdAt, ...word }) => ({
        ...word,
        date: localDate(createdAt),
      }));
    return { stages: counted ? stages : null, recent };
  }, [wordBooks, summaries]);

  return { stages, curve, recent };
}

/** 미니멀 스킨의 브라우저 메인(로그인한 사람). 데이터를 모아 아래 모양에 넘긴다. */
export function MinimalHome(today: TodayViewProps) {
  const note = useMemoryNote();
  return <MinimalHomeView {...today} {...note} />;
}

/**
 * 미니멀 스킨의 메인 — 한 화면 대시보드.
 * 맨 위 띠: 오늘 복습할 카드(큰 숫자) · 시작 · 복습이 쌓인 단어장. 띠의 밑줄 위에 냐키가 잔다.
 * 가운데: 기억 단계(단기 → 장기)와 30일 기억 곡선.
 * 아래: 최근 적은 단어 카드 한 줄.
 */
export function MinimalHomeView({
  due,
  books,
  booksLoading,
  stages,
  curve,
  recent,
}: TodayViewProps & MemoryNote) {
  const done = due === 0;
  const totalCards = stages?.reduce((sum, n) => sum + n, 0) ?? 0;
  const longTerm = stages?.at(-1) ?? 0;
  const maxStage = Math.max(1, ...(stages ?? []));
  const dueBooks = books.filter((book) => book.due > 0);
  const latest = curve?.at(-1);
  const gained = curve && curve.length > 1 ? latest!.ok - curve[0]!.ok : null;

  return (
    <main className="mx-auto w-full max-w-5xl break-keep px-6 pb-16 text-sm">
      {/* 오늘 — 큰 숫자와 시작. 오른쪽 끝, 띠의 밑줄 위에 냐키가 누워 잔다. */}
      <section
        aria-label="오늘 복습"
        className="relative border-b border-taupe pb-7 pr-28 pt-8 sm:pr-52"
      >
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <p
            className={cn(
              "font-display text-[96px] font-medium leading-[0.8] tabular-nums sm:text-[112px]",
              done ? "text-ink/20" : "text-ink",
            )}
          >
            {due ?? "–"}
          </p>
          <div className="min-w-0 pb-1">
            <p className="text-base text-ink">
              {due === null
                ? "복습할 카드를 세는 중…"
                : done
                  ? "오늘은 복습할 단어가 없다냥"
                  : "오늘 복습할 카드"}
            </p>
            {dueBooks.length > 0 ? (
              <p className="mt-1 truncate text-xs text-ink/55">
                {dueBooks
                  .slice(0, 3)
                  .map((book) => `${book.title} ${book.due}`)
                  .join(" · ")}
                {dueBooks.length > 3 ? ` 외 ${dueBooks.length - 3}권` : ""}
              </p>
            ) : null}
            <div className="mt-4 flex items-center gap-5">
              {due !== null && !done ? (
                <Link
                  href="/review"
                  className="inline-flex h-10 items-center bg-ink px-5 text-cream transition-colors hover:bg-ink/85"
                >
                  테스트 시작
                </Link>
              ) : null}
              <Link
                href="/review/practice"
                className="text-ink/60 underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
              >
                {done ? "연습 모드로 넘겨 보기" : "연습 모드"}
              </Link>
            </div>
          </div>
        </div>
        <SleepingNyaki className="absolute bottom-0 right-0 w-24 sm:w-44" />
      </section>

      {/* 기억 — 왼쪽 단계(지금), 오른쪽 곡선(지난 30일). */}
      <div className="grid border-b border-taupe md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section aria-labelledby="memory-title" className="py-6 md:pr-8">
          <IndexLabel id="memory-title">Memory</IndexLabel>
          {stages ? (
            <>
              <p className="mt-3 flex items-baseline gap-2 text-ink">
                <span>장기 기억</span>
                <b className="font-display text-3xl font-medium leading-none tabular-nums">
                  {longTerm}
                </b>
                <span className="text-ink/50">/ {totalCards}장</span>
              </p>
              <ul className="mt-4 space-y-2">
                {stages.map((n, i) => (
                  <li
                    key={STAGES[i]}
                    className="grid grid-cols-[4rem_minmax(0,1fr)_2.5rem] items-center gap-3"
                  >
                    <span
                      className={
                        i === stages.length - 1 ? "text-ink" : "text-ink/55"
                      }
                    >
                      {STAGES[i]}
                    </span>
                    <span aria-hidden className="h-1.5">
                      <span
                        className={cn("block h-full", STAGE_INK[i])}
                        style={{ width: `${(n / maxStage) * 100}%` }}
                      />
                    </span>
                    <span className="text-right tabular-nums text-ink">
                      {n}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-ink/45">
                다음 복습까지 남은 날로 나눈 카드
              </p>
            </>
          ) : (
            <p className="mt-3 text-ink/50">
              {booksLoading ? "불러오는 중…" : "아직 복습한 카드가 없어요."}
            </p>
          )}
        </section>

        <section
          aria-labelledby="curve-title"
          className="border-t border-taupe py-6 md:border-l md:border-t-0 md:pl-8"
        >
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <IndexLabel id="curve-title">Memory curve</IndexLabel>
            <span className="text-xs text-ink/45">최근 {CURVE_DAYS}일</span>
          </div>
          {latest ? (
            <p className="mt-3 flex flex-wrap items-baseline gap-x-2 text-ink">
              <span>외운 카드</span>
              <b className="font-display text-3xl font-medium leading-none tabular-nums">
                {latest.ok}
              </b>
              {gained !== null && gained !== 0 ? (
                <span className="text-ink/55">
                  {CURVE_DAYS}일 새 {gained > 0 ? "+" : ""}
                  {gained}
                </span>
              ) : null}
            </p>
          ) : null}
          <div className="mt-4 pl-7">
            {curve ? (
              <MemoryCurve points={curve} />
            ) : (
              <p className="flex h-40 items-center text-ink/45">불러오는 중…</p>
            )}
          </div>
        </section>
      </div>

      {/* 최근 적은 단어 — 단어 카드 한 줄. */}
      <section aria-labelledby="recent-title" className="pt-6">
        <div className="flex items-baseline justify-between">
          <IndexLabel id="recent-title">Recent words</IndexLabel>
          <Link
            href="/word-books"
            className="text-xs text-ink/50 transition-colors hover:text-ink"
          >
            단어장 전체 보기
          </Link>
        </div>
        {recent.length > 0 ? (
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {recent.map((word) => (
              <li key={word.id}>
                <Link
                  href={`/word-books/${word.bookId}`}
                  className="block h-full border border-taupe px-3.5 py-3 transition-colors hover:border-ink/50"
                >
                  <p className="text-[11px] text-ink/45">
                    {dateLabel(word.date)}
                  </p>
                  <p className="mt-1.5 truncate text-xl text-ink">
                    {word.term}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-ink/50">
                    {word.reading || " "}
                  </p>
                  <p className="mt-1 truncate text-ink/80">{word.meaning}</p>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-ink/50">
            {booksLoading ? (
              "불러오는 중…"
            ) : (
              <>
                아직 적은 단어가 없어요.{" "}
                <Link
                  href="/downloads"
                  className="text-ink underline decoration-ink/25 underline-offset-4 hover:decoration-ink"
                >
                  새 단어 받기
                </Link>
              </>
            )}
          </p>
        )}
      </section>
    </main>
  );
}
