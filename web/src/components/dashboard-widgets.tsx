"use client";

import Link from "next/link";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { useAuth } from "@/components/auth-provider";
import {
  MEMORY_SPANS,
  MemoryCurve,
  longCount,
  type MemoryPoint,
  type MemorySeries,
  type MemorySpan,
} from "@/components/charts/memory-curve";
import { IndexLabel } from "@/components/minimal-ui";
import type { TodayBook, WeekDay } from "@/components/today-view";
import {
  fetchDailyAdded,
  fetchDailyReviewed,
  fetchMasteryHistory,
  type DailyAdded,
  type DailyReviewed,
  type MasteryPoint,
} from "@/lib/api-client";
import {
  WIDGET_NAMES,
  type DashboardLayout,
  type DashboardSkin,
  type WidgetId,
} from "@/lib/dashboard-layout";
import {
  computeOverviewSummary,
  fillDailyCounts,
  type DailyCount,
} from "@/lib/stats";
import { cn } from "@/lib/utils";
import { useVocab } from "@/lib/vocab-store";

/** 그래프가 보는 기간(일) */
export const CURVE_DAYS = 30;

/** 장기 기억 곡선에서 고른 기준(일)을 이 브라우저에 기억해 둔다. */
const SPAN_STORAGE_KEY = "nyaki.home.longTermSpan";
/** 처음 기준 — '외움' 간격이 1 → 3 → 8일로 느는 세 번째 칸. 30일은 처음엔 너무 멀다. */
const DEFAULT_SPAN: MemorySpan = 5;

/**
 * 스킨마다 다른 글자 — 미니멀은 구획 이름을 doildev의 PAPERS · AWARDS처럼 작게, 자간을
 * 넓게(IndexLabel), 숫자는 제목 글꼴(Cormorant)로. 냐키 스킨은 한글 제목을 둥근 제목
 * 글꼴(Jua)로, 큰 숫자도 Jua로.
 */
const WIDGET_TEXT = {
  minimal: {
    label: "text-[11px] tracking-[0.25em] text-ink/60",
    value: "font-display text-base font-medium",
    big: "font-display text-3xl font-medium",
  },
  nyaki: {
    label: "font-display text-[19px] text-ink",
    value: "text-[15px] font-semibold",
    big: "font-display text-[28px]",
  },
} as const;

/** 지금 그리는 판의 스킨 — WidgetBoard가 알려 준다. */
const WidgetSkin = createContext<DashboardSkin>("minimal");

function useWidgetText() {
  return WIDGET_TEXT[useContext(WidgetSkin)];
}

// ── 데이터 ──────────────────────────────────────────────────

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
      // 장기 기억은 예전 서버가 안 보낸다 — 온 것만 더하고, 하나도 없으면 비워 둔다.
      if (point.long !== undefined) sum.long = (sum.long ?? 0) + point.long;
      if (point.spans) {
        const spans = (sum.spans ??= {});
        for (const [span, count] of Object.entries(point.spans)) {
          spans[span] = (spans[span] ?? 0) + count;
        }
      }
      byDate.set(point.date, sum);
    }
  }
  return [...byDate.values()]
    .filter((point) => point.cards > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * 서버에서 한 번 받아 오는 그래프 자료. enabled가 false면 받지 않는다(그 그래프를 뺐을 때).
 * 받다가 실패하면 빈 값으로 둔다 — 그래프 하나 때문에 대시보드를 못 보게 만들지 않는다.
 */
function useStat<T>(
  enabled: boolean,
  load: (token: string) => Promise<T>,
  empty: T,
): T | null {
  const { getToken } = useAuth();
  const [value, setValue] = useState<T | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      const token = await getToken();
      if (!token) return;
      try {
        const next = await load(token);
        if (!cancelled) setValue(next);
      } catch {
        if (!cancelled) setValue(empty);
      }
    })();
    return () => {
      cancelled = true;
    };
    // load · empty는 부르는 쪽에서 매번 새로 만드는 값이라 지켜보지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, getToken]);

  return value;
}

export interface MemoryNote {
  /** 받는 중이면 null */
  curve: MemoryPoint[] | null;
}

/** 기억 곡선 — 통계 화면과 같은 API(/v1/stats/mastery-history)로 받는다. */
export function useMemoryNote(enabled = true): MemoryNote {
  const history = useStat<Record<string, MasteryPoint[]>>(
    enabled,
    (token) => fetchMasteryHistory(token, CURVE_DAYS),
    {},
  );
  const curve = useMemo(() => (history ? sumByDate(history) : null), [history]);
  return { curve };
}

export interface AddedNote {
  /** 날짜별 추가한 단어 수(빈 날도 0으로 채움). 받는 중이면 null */
  added: DailyCount[] | null;
}

/** 단어 추가 막대 — 통계 화면과 같은 API(/v1/stats/daily-added), 곡선과 같은 30일. */
export function useAddedNote(enabled = true): AddedNote {
  const rows = useStat<DailyAdded[]>(
    enabled,
    (token) => fetchDailyAdded(token, CURVE_DAYS),
    [],
  );
  const added = useMemo(
    () => (rows ? fillDailyCounts(rows, CURVE_DAYS) : null),
    [rows],
  );
  return { added };
}

export interface ReviewedNote {
  /** 날짜별 복습한 카드 수(빈 날도 0으로 채움). 받는 중이면 null */
  reviewed: DailyCount[] | null;
}

/** 복습한 단어 막대 — 통계 화면과 같은 API(/v1/stats/daily-reviewed). 카드 수로 센다. */
export function useReviewedNote(enabled = true): ReviewedNote {
  const rows = useStat<DailyReviewed[]>(
    enabled,
    (token) => fetchDailyReviewed(token, CURVE_DAYS),
    [],
  );
  const reviewed = useMemo(
    () =>
      rows
        ? fillDailyCounts(
            rows.map((row) => ({ date: row.date, count: row.count })),
            CURVE_DAYS,
          )
        : null,
    [rows],
  );
  return { reviewed };
}

/** 숫자 요약 칸 — 단어장 · 전체 항목 · 즐겨찾기 · 최근 30일에 공부한 날 */
export interface DashboardNumbers {
  books: number;
  items: number;
  bookmarked: number;
  studyDays: number | null;
}

/** 대시보드 그래프가 쓰는 자료 */
export interface DashboardData {
  curve: MemoryPoint[] | null;
  added: DailyCount[] | null;
  reviewed: DailyCount[] | null;
  numbers: DashboardNumbers | null;
}

/**
 * 고른 그래프에 필요한 자료만 받는다 — 뺀 그래프 때문에 서버를 부르지 않게.
 * 단어장 수 · 항목 수는 단어장 목록(useVocab)에서 센다(통계 화면과 같은 값).
 */
export function useDashboardData(widgets: readonly WidgetId[]): DashboardData {
  const on = (id: WidgetId) => widgets.includes(id);
  const { curve } = useMemoryNote(on("long") || on("mastery"));
  const { added } = useAddedNote(on("added"));
  const { reviewed } = useReviewedNote(on("reviewed") || on("numbers"));
  const { wordBooks, summaries, loading } = useVocab();
  const numbers = useMemo<DashboardNumbers | null>(() => {
    if (loading && wordBooks.length === 0) return null;
    const summary = computeOverviewSummary(wordBooks, summaries);
    return {
      books: summary.totalBooks,
      items: summary.totalItems,
      bookmarked: summary.bookmarkedCount,
      studyDays: reviewed
        ? reviewed.filter((day) => day.count > 0).length
        : null,
    };
  }, [loading, wordBooks, summaries, reviewed]);
  return { curve, added, reviewed, numbers };
}

// ── 장기 기억 기준(5일 · 14일 · 30일) ─────────────────────────

/** 이 곡선으로 고를 수 있는 기준 — 기준별 값을 안 보내는 예전 서버면 30일(long)만. */
function availableSpans(curve: MemoryPoint[]): readonly MemorySpan[] {
  if (curve.some((point) => point.spans)) return MEMORY_SPANS;
  if (curve.some((point) => point.long !== undefined)) return [30];
  return [];
}

/** 같은 탭에서 기준을 바꾼 걸 알린다(다른 탭은 storage 이벤트). */
const SPAN_EVENT = "nyaki:long-term-span";
/** 저장이 막힌 브라우저 — 이 화면에서만 바뀌게 들고 있는다. */
let spanFallback: MemorySpan = DEFAULT_SPAN;

function readSpan(): MemorySpan {
  try {
    const saved = Number(window.localStorage.getItem(SPAN_STORAGE_KEY));
    return MEMORY_SPANS.find((value) => value === saved) ?? spanFallback;
  } catch {
    return spanFallback;
  }
}

function subscribeSpan(onChange: () => void): () => void {
  const handle = (event: StorageEvent) => {
    if (event.key === SPAN_STORAGE_KEY) onChange();
  };
  window.addEventListener(SPAN_EVENT, onChange);
  window.addEventListener("storage", handle);
  return () => {
    window.removeEventListener(SPAN_EVENT, onChange);
    window.removeEventListener("storage", handle);
  };
}

function saveSpan(span: MemorySpan) {
  spanFallback = span;
  try {
    window.localStorage.setItem(SPAN_STORAGE_KEY, String(span));
  } catch {
    // 못 남겨도 이번 화면에서는 바뀐다(spanFallback).
  }
  window.dispatchEvent(new Event(SPAN_EVENT));
}

/** 장기 기억 기준 — 고른 값을 이 브라우저에 남긴다. 처음(과 서버에서 그릴 때)은 5일. */
export function useLongTermSpan(): [MemorySpan, (span: MemorySpan) => void] {
  const span = useSyncExternalStore(
    subscribeSpan,
    readSpan,
    () => DEFAULT_SPAN,
  );
  return [span, saveSpan];
}

/** 장기 기억 기준 칩 — 5일 · 14일 · 30일. 고른 칸만 진하게 밑줄. */
function SpanChips({
  spans,
  value,
  onChange,
}: {
  spans: readonly MemorySpan[];
  value: MemorySpan;
  onChange: (span: MemorySpan) => void;
}) {
  return (
    <div
      role="group"
      aria-label="장기 기억 기준 — 다음 복습까지 남은 날"
      className="ml-auto flex gap-2.5 text-[11px] tabular-nums"
    >
      {spans.map((span) => (
        <button
          key={span}
          type="button"
          aria-pressed={span === value}
          onClick={() => onChange(span)}
          className={cn(
            "border-b pb-px transition-colors",
            span === value
              ? "border-ink text-ink"
              : "border-transparent text-ink/40 hover:text-ink/70",
          )}
        >
          {span}일+
        </button>
      ))}
    </div>
  );
}

// ── 그래프 한 칸씩 ───────────────────────────────────────────

/** 칸 머리 — 작은 이름 · 기간, 오른쪽 끝에 고르기(있으면). */
function WidgetHead({
  id,
  title,
  sub,
  children,
}: {
  id: string;
  title: string;
  sub?: string;
  children?: ReactNode;
}) {
  const skin = useContext(WidgetSkin);
  const text = WIDGET_TEXT[skin];
  return (
    // 세 단이 좁은 폭(1024px 언저리)에서는 칩이 다음 줄 오른쪽으로 내려간다.
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      {skin === "minimal" ? (
        <IndexLabel id={id} className={text.label}>
          {title}
        </IndexLabel>
      ) : (
        <h2 id={id} className={text.label}>
          {title}
        </h2>
      )}
      {sub ? <span className="text-[11px] text-ink/40">{sub}</span> : null}
      {children}
    </div>
  );
}

/**
 * 곡선 한 칸 — 구획 이름 · 뜻 한 줄 · 오늘 값과 30일 동안 는 수 · 곡선.
 * 장기 기억을 안 보내는 예전 서버면 빈 곡선(기록이 쌓이면 그려진다는 문구)으로 둔다.
 * 장기 기억 칸은 기준(5일 · 14일 · 30일)을 칩으로 고른다.
 */
export function CurveColumn({
  id,
  title,
  note,
  label,
  series,
  curve,
  span: chosenSpan = 30,
  onSpan,
}: {
  id: string;
  title: string;
  note: string | ((span: MemorySpan) => string);
  label: string;
  series: MemorySeries;
  curve: MemoryPoint[] | null;
  span?: MemorySpan;
  onSpan?: (span: MemorySpan) => void;
}) {
  const text = useWidgetText();
  const spans = curve && series === "long" ? availableSpans(curve) : [];
  // 고른 기준을 이 서버가 안 보내면(예전 서버) 보내는 기준으로 그린다.
  const span = spans.includes(chosenSpan) ? chosenSpan : (spans.at(-1) ?? 30);
  const points =
    curve && (series === "ok" || spans.length > 0) ? curve : curve ? [] : null;
  const value = (point: MemoryPoint) =>
    series === "long" ? longCount(point, span) : point.ok;
  const latest = points?.at(-1);
  const gained =
    points && points.length > 1 ? value(latest!) - value(points[0]!) : null;

  return (
    <section aria-labelledby={id}>
      <WidgetHead id={id} title={title} sub={`최근 ${CURVE_DAYS}일`}>
        {onSpan && spans.length > 1 ? (
          <SpanChips spans={spans} value={span} onChange={onSpan} />
        ) : null}
      </WidgetHead>
      <p className="mt-1 text-[11px] text-ink/45">
        {typeof note === "function" ? note(span) : note}
      </p>
      {latest ? (
        <p className="mt-4 text-ink/70">
          {label}{" "}
          <b className={cn(text.value, "tabular-nums text-ink")}>
            {value(latest)}
          </b>
          장
          {gained !== null && gained !== 0 ? (
            <span className="text-ink/45">
              {" "}
              · {CURVE_DAYS}일 새 {gained > 0 ? "+" : ""}
              {gained}
            </span>
          ) : null}
        </p>
      ) : null}
      <div className="mt-4 pl-7">
        {points ? (
          <MemoryCurve points={points} series={series} span={span} />
        ) : (
          <p className="flex h-40 items-center text-ink/45">불러오는 중…</p>
        )}
      </div>
    </section>
  );
}

/** 깔끔한 값으로 올린다 (1, 2, 5, 10, 20, 50 …) — 기억 곡선과 같은 눈금. */
function niceCeil(value: number): number {
  if (value <= 1) return 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
  const normalized = value / magnitude;
  const step =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

/** "2026-11-19" → "11/19" */
function shortDate(date: string): string {
  const [, month, day] = date.split("-");
  return `${Number(month)}/${Number(day)}`;
}

/**
 * 날짜별 막대 — 옆 기억 곡선(MemoryCurve)과 같은 틀.
 * 그림 칸 높이(160px) · 오른쪽 이름표 자리 · 옅은 가로 눈금 셋 · 처음 날과 "오늘"만
 * 적는 날짜 줄 · 말풍선을 곡선과 똑같이 둔다. 오늘 막대만 진하게(곡선의 오늘 점),
 * 나머지는 옅게. 올린 날도 진하게 하고 그날 숫자를 보여 준다.
 * 화면 읽기 프로그램에는 같은 내용을 표로 준다.
 */
function DayBars({
  days,
  label,
  caption,
  empty,
}: {
  days: DailyCount[];
  /** 말풍선 · 표의 이름 — "추가" */
  label: string;
  /** 표 제목 — "날짜별 추가한 단어" */
  caption: string;
  /** 하나도 없을 때 */
  empty: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const n = days.length;
  const top = Math.max(0, ...days.map((day) => day.count));

  if (n === 0 || top === 0) {
    return (
      <p className="flex h-40 items-center justify-center border border-dashed border-taupe text-ink/50">
        {empty}
      </p>
    );
  }

  const step = niceCeil(top / 3);
  const maxY = Math.max(step, Math.ceil(top / step) * step);
  const band = 100 / n;
  const height = (count: number) => (count / maxY) * 100;
  const last = days[n - 1]!;
  const shown = hover === null ? null : days[hover]!;

  function pick(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    setHover(Math.min(n - 1, Math.max(0, Math.floor(ratio * n))));
  }

  return (
    <figure>
      <div className="relative mr-24 h-40">
        {/* 가로 눈금 — 0 · 절반 · 상한. 아주 옅게. 절반이 정수가 아니면 숫자는 뺀다. */}
        {[0, 0.5, 1].map((t) => (
          <div
            key={t}
            aria-hidden
            className="absolute inset-x-0 border-t border-ink/10"
            style={{ top: `${(1 - t) * 100}%` }}
          >
            {Number.isInteger(maxY * t) ? (
              <span className="absolute -top-2 right-full mr-2 text-[10px] tabular-nums text-ink/40">
                {maxY * t}
              </span>
            ) : null}
          </div>
        ))}

        {/* 막대 — 칸 가운데 60% 폭. 0인 날은 그리지 않는다. */}
        {days.map((day, i) =>
          day.count === 0 ? null : (
            <span
              key={day.date}
              aria-hidden
              className={cn(
                "absolute bottom-0 transition-colors duration-150",
                i === n - 1 || i === hover ? "bg-ink" : "bg-ink/25",
              )}
              style={{
                left: `${(i + 0.2) * band}%`,
                width: `${band * 0.6}%`,
                height: `${height(day.count)}%`,
                minHeight: 2,
              }}
            />
          ),
        )}

        {/* 끝 이름표 — 범례 대신. 오늘 막대 꼭대기 높이에. */}
        <span
          aria-hidden
          className="absolute left-full ml-3 -translate-y-1/2 whitespace-nowrap text-xs text-ink"
          style={{ top: `${100 - height(last.count)}%` }}
        >
          오늘 <b className="font-semibold tabular-nums">{last.count}</b>
        </span>

        {/* 올렸을 때 — 그날 숫자 */}
        {shown && hover !== null ? (
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 border border-taupe bg-cream px-2.5 py-1.5 text-xs shadow-sm"
            style={{
              left: `${Math.min(85, Math.max(15, (hover + 0.5) * band))}%`,
            }}
          >
            <p className="text-ink/50">{shortDate(shown.date)}</p>
            <p className="tabular-nums text-ink">
              {label} <b className="font-semibold">{shown.count}</b>
            </p>
          </div>
        ) : null}

        {/* 올림 판정 칸 — 그래프 전체 */}
        <div
          aria-hidden
          className="absolute inset-0 cursor-crosshair"
          onPointerMove={pick}
          onPointerLeave={() => setHover(null)}
        />
      </div>

      <div
        aria-hidden
        className="mr-24 mt-2 flex justify-between text-[11px] tabular-nums text-ink/45"
      >
        <span>{shortDate(days[0]!.date)}</span>
        <span>오늘</span>
      </div>

      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th>날짜</th>
            <th>{label}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.date}>
              <td>{day.date}</td>
              <td>{day.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/**
 * 단어 추가 한 칸 — 곡선 칸(CurveColumn)과 같은 모양: 구획 이름 · 뜻 한 줄 ·
 * 30일 동안 추가한 수와 오늘 추가한 수 · 막대.
 */
export function AddedColumn({ title, added }: AddedNote & { title: string }) {
  const text = useWidgetText();
  const total = added?.reduce((sum, day) => sum + day.count, 0) ?? 0;
  const today = added?.at(-1)?.count ?? 0;
  return (
    <section aria-labelledby="added-title">
      <WidgetHead id="added-title" title={title} sub={`최근 ${CURVE_DAYS}일`} />
      <p className="mt-1 text-[11px] text-ink/45">하루에 새로 추가한 단어</p>
      {total > 0 ? (
        <p className="mt-4 text-ink/70">
          추가한 단어{" "}
          <b className={cn(text.value, "tabular-nums text-ink")}>{total}</b>개
          {today > 0 ? (
            <span className="text-ink/45"> · 오늘 +{today}</span>
          ) : null}
        </p>
      ) : null}
      <div className="mt-4 pl-7">
        {added ? (
          <DayBars
            days={added}
            label="추가"
            caption="날짜별 추가한 단어"
            empty="단어를 추가하면 여기에 막대가 그려져요."
          />
        ) : (
          <p className="flex h-40 items-center text-ink/45">불러오는 중…</p>
        )}
      </div>
    </section>
  );
}

/** 복습한 단어 한 칸 — 단어 추가 칸과 같은 모양. 같은 카드는 하루에 여러 번 봐도 한 장. */
export function ReviewedColumn({
  title,
  reviewed,
}: ReviewedNote & { title: string }) {
  const text = useWidgetText();
  const total = reviewed?.reduce((sum, day) => sum + day.count, 0) ?? 0;
  const today = reviewed?.at(-1)?.count ?? 0;
  return (
    <section aria-labelledby="reviewed-title">
      <WidgetHead
        id="reviewed-title"
        title={title}
        sub={`최근 ${CURVE_DAYS}일`}
      />
      <p className="mt-1 text-[11px] text-ink/45">하루에 복습한 카드</p>
      {total > 0 ? (
        <p className="mt-4 text-ink/70">
          복습한 카드{" "}
          <b className={cn(text.value, "tabular-nums text-ink")}>{total}</b>장
          {today > 0 ? (
            <span className="text-ink/45"> · 오늘 {today}장</span>
          ) : null}
        </p>
      ) : null}
      <div className="mt-4 pl-7">
        {reviewed ? (
          <DayBars
            days={reviewed}
            label="복습"
            caption="날짜별 복습한 카드"
            empty="복습하면 여기에 막대가 그려져요."
          />
        ) : (
          <p className="flex h-40 items-center text-ink/45">불러오는 중…</p>
        )}
      </div>
    </section>
  );
}

/** 이번 주 기록 한 칸 — 월요일부터 일요일까지 하루에 넘긴 카드. 오늘 줄만 진하게. */
export function WeekColumn({
  title,
  week,
}: {
  title: string;
  week: WeekDay[];
}) {
  const text = useWidgetText();
  const studied = week.filter((day) => day.reviews > 0).length;
  const most = Math.max(1, ...week.map((day) => day.reviews));
  return (
    <section aria-labelledby="week-title">
      <WidgetHead id="week-title" title={title} sub="이번 주" />
      <p className="mt-1 text-[11px] text-ink/45">하루에 넘긴 카드</p>
      <p className="mt-4 text-ink/70">
        복습한 날{" "}
        <b className={cn(text.value, "tabular-nums text-ink")}>{studied}</b>일
      </p>
      <ol className="mt-4 flex flex-col gap-1.5">
        {week.map((day) => (
          <li
            key={day.date}
            className="grid grid-cols-[1.25rem_1.5rem_minmax(0,1fr)_2.5rem] items-center gap-3 tabular-nums"
          >
            <span className={day.isToday ? "text-ink" : "text-ink/50"}>
              {day.weekday}
            </span>
            <span
              className={cn(
                day.isFuture ? "text-ink/25" : "text-ink/70",
                day.isToday && "font-semibold text-ink",
              )}
            >
              {day.day}
            </span>
            <span aria-hidden className="h-1.5 bg-ink/10">
              {day.reviews > 0 ? (
                <span
                  className={cn(
                    "block h-full",
                    day.isToday ? "bg-ink" : "bg-ink/40",
                  )}
                  style={{ width: `${(day.reviews / most) * 100}%` }}
                />
              ) : null}
            </span>
            <span
              className={cn(
                "text-right",
                day.reviews > 0 ? "text-ink" : "text-ink/30",
              )}
            >
              {day.reviews > 0 ? day.reviews : day.isFuture ? "" : "–"}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** 내 단어장 한 칸 — 이름 · 개수 · 오늘 복습할 카드. 누르면 그 단어장으로. */
export function BooksColumn({
  title,
  books,
  loading,
}: {
  title: string;
  books: TodayBook[];
  loading: boolean;
}) {
  return (
    <section aria-labelledby="books-title">
      <WidgetHead id="books-title" title={title}>
        <Link
          href="/word-books"
          className="ml-auto text-[11px] text-ink/50 underline-offset-4 transition-colors hover:text-ink hover:underline"
        >
          전체 보기
        </Link>
      </WidgetHead>
      <p className="mt-1 text-[11px] text-ink/45">복습할 카드가 많은 순서</p>
      {books.length > 0 ? (
        <ul className="mt-4 divide-y divide-ink/10 border-y border-ink/10">
          {books.map((book) => (
            <li key={book.id}>
              <Link
                href={`/word-books/${book.id}`}
                className="flex items-center gap-3 py-3 transition-colors hover:bg-subtle"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ink">{book.title}</span>
                  <span className="text-[11px] tabular-nums text-ink/45">
                    {book.items}개 · 외운 비율 {book.mastery}%
                  </span>
                </span>
                {book.due > 0 ? (
                  <span className="shrink-0 tabular-nums text-ink">
                    복습 {book.due}
                  </span>
                ) : (
                  <span className="shrink-0 text-ink/35">끝</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Link
          href="/word-books/new"
          className="mt-4 flex h-24 items-center justify-center border border-dashed border-taupe text-ink/55 transition-colors hover:border-ink/40 hover:text-ink"
        >
          {loading ? "불러오는 중…" : "+ 첫 단어장 만들기"}
        </Link>
      )}
    </section>
  );
}

/** 숫자 요약 한 칸 — 네 칸짜리 숫자판. */
export function NumbersColumn({
  title,
  numbers,
}: {
  title: string;
  numbers: DashboardNumbers | null;
}) {
  const text = useWidgetText();
  const cells: [string, number | null, string][] = [
    ["단어장", numbers?.books ?? null, "개"],
    ["전체 항목", numbers?.items ?? null, "개"],
    ["즐겨찾기", numbers?.bookmarked ?? null, "개"],
    [`공부한 날 · ${CURVE_DAYS}일`, numbers?.studyDays ?? null, "일"],
  ];
  return (
    <section aria-labelledby="numbers-title">
      <WidgetHead id="numbers-title" title={title} />
      <p className="mt-1 text-[11px] text-ink/45">모든 단어장을 합친 수</p>
      <dl className="mt-4 grid grid-cols-2 gap-px bg-ink/10">
        {cells.map(([label, value, unit]) => (
          <div key={label} className="bg-cream px-1 py-4 pr-3">
            <dt className="text-[11px] text-ink/50">{label}</dt>
            <dd className="mt-1 text-ink">
              <span className={cn(text.big, "tabular-nums")}>
                {value ?? "–"}
              </span>
              {value !== null ? (
                <span className="ml-1 text-ink/55">{unit}</span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** 그래프 하나 — id에 맞는 칸을 그린다. 자료가 아직 없으면 그 칸만 "불러오는 중…". */
export function DashboardWidget({
  id,
  title,
  data,
  week,
  books,
  booksLoading,
  span,
  onSpan,
}: {
  id: WidgetId;
  title: string;
  data: Partial<DashboardData>;
  week?: WeekDay[];
  books?: TodayBook[];
  booksLoading?: boolean;
  span: MemorySpan;
  onSpan: (span: MemorySpan) => void;
}) {
  switch (id) {
    case "long":
      return (
        <CurveColumn
          id="long-term-title"
          title={title}
          note={(days) => `다음 복습이 ${days}일 이상 남은 카드`}
          label="장기 기억"
          series="long"
          curve={data.curve ?? null}
          span={span}
          onSpan={onSpan}
        />
      );
    case "mastery":
      return (
        <CurveColumn
          id="mastery-title"
          title={title}
          note="다음 복습이 하루 이상 남은 카드"
          label="외운 카드"
          series="ok"
          curve={data.curve ?? null}
        />
      );
    case "added":
      return <AddedColumn title={title} added={data.added ?? null} />;
    case "reviewed":
      return <ReviewedColumn title={title} reviewed={data.reviewed ?? null} />;
    case "week":
      return <WeekColumn title={title} week={week ?? []} />;
    case "books":
      return (
        <BooksColumn
          title={title}
          books={books ?? []}
          loading={booksLoading ?? false}
        />
      );
    case "numbers":
      return <NumbersColumn title={title} numbers={data.numbers ?? null} />;
  }
}

// ── 고르기 ───────────────────────────────────────────────────

/**
 * 대시보드 그래프 판 — 고른 그래프를 세 단(넓은 화면) · 두 단 · 한 단으로 깐다.
 * "그래프 고르기"를 누르면 칸마다 앞으로 · 뒤로 · 빼기가 붙고, 뺀 것은 아래에서 다시 넣는다.
 * 고른 것과 순서는 이 브라우저에 남는다(lib/dashboard-layout.ts).
 * 미니멀은 상자 없이 여백으로, 냐키 스킨은 둥근 카드로 칸을 나눈다.
 */
export function WidgetBoard({
  skin,
  layout,
  render,
}: {
  skin: DashboardSkin;
  layout: DashboardLayout;
  render: (id: WidgetId, title: string) => ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const minimal = skin === "minimal";
  const title = (id: WidgetId) =>
    minimal ? WIDGET_NAMES[id].en : WIDGET_NAMES[id].ko;
  const odd = layout.widgets.length % 2 === 1;
  const button = minimal
    ? "text-[12px] text-ink/55 underline decoration-ink/20 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
    : "rounded-full border border-ink/15 px-3.5 py-1.5 text-sm text-ink/70 transition-colors hover:border-ink/40 hover:text-ink";

  return (
    <section aria-label="대시보드 그래프">
      <div className="flex min-h-8 flex-wrap items-center justify-end gap-x-4 gap-y-2">
        {editing ? (
          <p className="mr-auto text-[13px] text-ink/60">
            보고 싶은 것만 남겨 두세요. 순서도 바꿀 수 있어요.
          </p>
        ) : null}
        {editing ? (
          <button type="button" onClick={layout.reset} className={button}>
            처음대로
          </button>
        ) : null}
        <button
          type="button"
          aria-pressed={editing}
          onClick={() => setEditing((value) => !value)}
          className={cn(
            button,
            editing &&
              (minimal
                ? "text-ink decoration-ink"
                : "border-ink bg-ink text-cream hover:bg-ink/85 hover:text-cream"),
          )}
        >
          {editing ? "다 골랐어요" : "그래프 고르기"}
        </button>
      </div>

      <WidgetSkin.Provider value={skin}>
        {layout.widgets.length > 0 ? (
          <div
            className={cn(
              "mt-6 grid md:grid-cols-2 lg:grid-cols-3",
              minimal ? "gap-x-12 gap-y-14" : "gap-6",
            )}
          >
            {layout.widgets.map((id, index) => (
              <div
                key={id}
                className={cn(
                  odd &&
                    index === layout.widgets.length - 1 &&
                    "md:col-span-2 lg:col-span-1",
                  !minimal &&
                    "rounded-[24px] border border-ink/10 bg-card p-6 text-[13px] leading-relaxed",
                  editing &&
                    (minimal
                      ? "outline outline-1 outline-offset-[12px] outline-dashed outline-taupe"
                      : "border-dashed border-ink/30"),
                )}
              >
                {editing ? (
                  <div className="mb-4 flex items-center gap-3 text-[12px]">
                    <span className="mr-auto font-medium text-ink">
                      {WIDGET_NAMES[id].ko}
                    </span>
                    <button
                      type="button"
                      onClick={() => layout.move(id, -1)}
                      disabled={index === 0}
                      aria-label={`${WIDGET_NAMES[id].ko} 앞으로`}
                      className="text-ink/60 transition-colors hover:text-ink disabled:text-ink/20"
                    >
                      ← 앞으로
                    </button>
                    <button
                      type="button"
                      onClick={() => layout.move(id, 1)}
                      disabled={index === layout.widgets.length - 1}
                      aria-label={`${WIDGET_NAMES[id].ko} 뒤로`}
                      className="text-ink/60 transition-colors hover:text-ink disabled:text-ink/20"
                    >
                      뒤로 →
                    </button>
                    <button
                      type="button"
                      onClick={() => layout.remove(id)}
                      aria-label={`${WIDGET_NAMES[id].ko} 빼기`}
                      className="text-ink/60 transition-colors hover:text-ink"
                    >
                      빼기
                    </button>
                  </div>
                ) : null}
                <div
                  inert={editing || undefined}
                  className={editing ? "select-none opacity-50" : undefined}
                >
                  {render(id, title(id))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-6 flex h-32 items-center justify-center border border-dashed border-taupe text-ink/55">
            {editing
              ? "아래에서 보고 싶은 그래프를 넣어 주세요."
              : "그래프를 다 뺐어요. ‘그래프 고르기’에서 다시 넣을 수 있어요."}
          </p>
        )}
      </WidgetSkin.Provider>

      {editing && layout.hidden.length > 0 ? (
        <div className="mt-12 border-t border-taupe pt-6">
          <p className="text-[13px] text-ink/60">더 넣을 수 있어요</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {layout.hidden.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => layout.add(id)}
                className={cn(
                  "border px-3.5 py-2 text-[13px] text-ink transition-colors",
                  minimal
                    ? "border-taupe hover:border-ink"
                    : "rounded-full border-ink/15 hover:border-ink/40",
                )}
              >
                + {WIDGET_NAMES[id].ko}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
