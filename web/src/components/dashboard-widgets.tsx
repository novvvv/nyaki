"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DraggableSyntheticListeners,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS, getEventCoordinates } from "@dnd-kit/utilities";
import Link from "next/link";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { useAuth } from "@/components/auth-provider";
import {
  MEMORY_SPANS,
  MemoryCurve,
  TodayBand,
  longCount,
  spreadLabels,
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
  periodLabel,
  periodShort,
  useChartPrefs,
  type ChartPeriod,
} from "@/lib/chart-prefs";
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
 * days(기간)가 바뀌면 다시 받고, 새 값이 올 때까지는 "불러오는 중"으로 둔다 — 30일 자료를
 * "최근 90일" 머리글 아래 잠깐 보여 주지 않게. 받다가 실패하면 빈 값으로 둔다 — 그래프
 * 하나 때문에 대시보드를 못 보게 만들지 않는다.
 */
function useStat<T>(
  enabled: boolean,
  days: number,
  load: (token: string) => Promise<T>,
  empty: T,
): T | null {
  const { getToken } = useAuth();
  const [state, setState] = useState<{ days: number; value: T } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      const token = await getToken();
      if (!token) return;
      try {
        const next = await load(token);
        if (!cancelled) setState({ days, value: next });
      } catch {
        if (!cancelled) setState({ days, value: empty });
      }
    })();
    return () => {
      cancelled = true;
    };
    // load · empty는 부르는 쪽에서 매번 새로 만드는 값이라 지켜보지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, days, getToken]);

  return state && state.days === days ? state.value : null;
}

export interface MemoryNote {
  /** 받는 중이면 null */
  curve: MemoryPoint[] | null;
}

/** 기억 곡선 — 통계 화면과 같은 API(/v1/stats/mastery-history)로 받는다. */
export function useMemoryNote(
  enabled = true,
  days: ChartPeriod = 30,
): MemoryNote {
  const history = useStat<Record<string, MasteryPoint[]>>(
    enabled,
    days,
    (token) => fetchMasteryHistory(token, days),
    {},
  );
  const curve = useMemo(() => (history ? sumByDate(history) : null), [history]);
  return { curve };
}

export interface AddedNote {
  /** 날짜별 추가한 단어 수(빈 날도 0으로 채움). 받는 중이면 null */
  added: DailyCount[] | null;
}

/** 단어 추가 막대 — 통계 화면과 같은 API(/v1/stats/daily-added), 곡선과 같은 기간. */
export function useAddedNote(
  enabled = true,
  days: ChartPeriod = 30,
): AddedNote {
  const rows = useStat<DailyAdded[]>(
    enabled,
    days,
    (token) => fetchDailyAdded(token, days),
    [],
  );
  const added = useMemo(
    () => (rows ? fillDailyCounts(rows, days) : null),
    [rows, days],
  );
  return { added };
}

export interface ReviewedNote {
  /** 날짜별 복습한 카드 수(빈 날도 0으로 채움). 받는 중이면 null */
  reviewed: DailyCount[] | null;
}

/** 복습한 단어 막대 — 통계 화면과 같은 API(/v1/stats/daily-reviewed). 카드 수로 센다. */
export function useReviewedNote(
  enabled = true,
  days: ChartPeriod = 30,
): ReviewedNote {
  const rows = useStat<DailyReviewed[]>(
    enabled,
    days,
    (token) => fetchDailyReviewed(token, days),
    [],
  );
  const reviewed = useMemo(
    () =>
      rows
        ? fillDailyCounts(
            rows.map((row) => ({ date: row.date, count: row.count })),
            days,
          )
        : null,
    [rows, days],
  );
  return { reviewed };
}

/** 숫자 요약 칸 — 단어장 · 전체 항목 · 즐겨찾기 · 고른 기간에 공부한 날 */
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
 * 기간은 마이페이지의 그래프 설정(lib/chart-prefs.ts)을 따른다.
 * 단어장 수 · 항목 수는 단어장 목록(useVocab)에서 센다(통계 화면과 같은 값).
 */
export function useDashboardData(widgets: readonly WidgetId[]): DashboardData {
  const on = (id: WidgetId) => widgets.includes(id);
  const { days } = useChartPrefs();
  const { curve } = useMemoryNote(on("long") || on("mastery"), days);
  const { added } = useAddedNote(on("added"), days);
  const { reviewed } = useReviewedNote(on("reviewed") || on("numbers"), days);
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
  const { days, todayColor } = useChartPrefs();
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
      <WidgetHead id={id} title={title} sub={periodLabel(days)}>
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
              · {periodShort(days)} 새 {gained > 0 ? "+" : ""}
              {gained}
            </span>
          ) : null}
        </p>
      ) : null}
      <div className="mt-4 pl-7">
        {points ? (
          <MemoryCurve
            points={points}
            series={series}
            span={span}
            todayColor={todayColor}
          />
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
 * 날짜별 개수 — 옆 기억 곡선(MemoryCurve)과 같은 틀.
 * 그림 칸 높이(160px) · 오른쪽 이름표 자리 · 옅은 가로 눈금 셋 · 처음 날과 "오늘"만
 * 적는 날짜 줄 · 말풍선을 곡선과 똑같이 둔다. 마이페이지의 그래프 설정을 따른다:
 * - 모양: 막대(칸 가운데 60% 폭) 또는 꺾은선(처음 날이 왼쪽 끝, 오늘이 오른쪽 끝)
 * - 오늘 강조색: 오늘 막대 · 점의 색(없으면 먹색). 나머지 막대는 옅게.
 * - 가장 많았던 날: 그 높이에 점선을 긋고 오른쪽에 "최고 N"(오늘이 최고면 오늘 이름표에).
 * 올린 날은 진하게 하고 그날 숫자를 보여 준다. 화면 읽기 프로그램에는 같은 내용을 표로 준다.
 */
/** 그래프 끝 이름표의 작은 영문 — 칸 제목(REVIEWED · MASTERY)과 같은 대문자 자간. */
const MARK_LABEL =
  "font-display text-[10px] font-medium uppercase tracking-[0.18em] text-ink/50";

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
  const { style, todayColor, showPeak } = useChartPrefs();
  const [hover, setHover] = useState<number | null>(null);
  const line = style === "line";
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
  const y = (count: number) => 100 - height(count);
  const x = (i: number) =>
    line ? (n === 1 ? 100 : (i / (n - 1)) * 100) : (i + 0.5) * band;
  const last = days[n - 1]!;
  const shown = hover === null ? null : days[hover]!;

  // 가장 많았던 날 — 같은 날이 여럿이면 가장 최근 날. 오늘이면 오늘 이름표에 붙인다.
  let peak = 0;
  days.forEach((day, i) => {
    if (day.count >= days[peak]!.count) peak = i;
  });
  const peakMark = showPeak && peak !== n - 1;
  const peakTodayMark = showPeak && peak === n - 1;
  const [todayLabelY, peakLabelY] = peakMark
    ? spreadLabels(y(last.count), y(days[peak]!.count))
    : [y(last.count), 0];

  const path = days
    .map((day, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(day.count)}`)
    .join(" ");

  function pick(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    const index = line ? Math.round(ratio * (n - 1)) : Math.floor(ratio * n);
    setHover(Math.min(n - 1, Math.max(0, index)));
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

        {/* 오늘 칸 — 막대는 칸 가운데, 꺾은선은 맨 끝 점에 옅은 띠 */}
        <TodayBand
          center={x(n - 1)}
          width={line ? 100 / Math.max(1, n - 1) : band}
          color={todayColor}
        />

        {/* 가장 많았던 날 — 그 높이에서 오른쪽 이름표까지 옅은 점선 */}
        {peakMark ? (
          <span
            aria-hidden
            className="absolute right-0 border-t border-dashed border-ink/25"
            style={{ left: `${x(peak)}%`, top: `${y(days[peak]!.count)}%` }}
          />
        ) : null}

        {line ? (
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            <path d={`${path} L100,100 L0,100 Z`} className="fill-ink/[0.06]" />
            <path
              d={path}
              fill="none"
              className="stroke-ink/70"
              strokeWidth={1.5}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        ) : (
          // 막대 — 칸 가운데 60% 폭. 0인 날은 그리지 않는다.
          days.map((day, i) => {
            if (day.count === 0) return null;
            const today = i === n - 1;
            return (
              <span
                key={day.date}
                aria-hidden
                className={cn(
                  "absolute bottom-0 transition-colors duration-150",
                  today
                    ? "bg-ink"
                    : i === hover
                      ? "bg-ink"
                      : peakMark && i === peak
                        ? "bg-ink/55"
                        : "bg-ink/25",
                )}
                style={{
                  left: `${(i + 0.2) * band}%`,
                  width: `${band * 0.6}%`,
                  height: `${height(day.count)}%`,
                  minHeight: 2,
                }}
              />
            );
          })
        )}

        {/* 꺾은선의 점 — 가장 많았던 날(작게), 선 끝(먹색). 오늘은 뒤의 띠가 짚는다. */}
        {line && peakMark ? (
          <span
            aria-hidden
            className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink/50"
            style={{ left: `${x(peak)}%`, top: `${y(days[peak]!.count)}%` }}
          />
        ) : null}
        {line ? (
          <span
            aria-hidden
            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cream bg-ink"
            style={{ left: "100%", top: `${y(last.count)}%` }}
          />
        ) : null}

        {/* 끝 이름표 — 범례 대신. 오늘 값 높이에, 가장 많았던 날은 그 아래 · 위로 벌려서. */}
        <span
          aria-hidden
          className="absolute left-full ml-3 -translate-y-1/2 whitespace-nowrap text-xs text-ink"
          style={{ top: `${todayLabelY}%` }}
        >
          <span className={MARK_LABEL}>Today</span>{" "}
          <b className="font-semibold tabular-nums">{last.count}</b>
          {peakTodayMark ? (
            <span className={cn(MARK_LABEL, "ml-1.5 text-ink/40")}>Max</span>
          ) : null}
        </span>
        {peakMark ? (
          <span
            aria-hidden
            className="absolute left-full ml-3 -translate-y-1/2 whitespace-nowrap text-xs text-ink/55"
            style={{ top: `${peakLabelY}%` }}
          >
            <span className={MARK_LABEL}>Max</span>{" "}
            <b className="font-semibold tabular-nums">{days[peak]!.count}</b>
          </span>
        ) : null}

        {/* 올렸을 때 — 꺾은선은 세로선 · 점, 막대는 그 막대를 진하게. 그날 숫자. */}
        {line && hover !== null ? (
          <>
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 w-px bg-ink/30"
              style={{ left: `${x(hover)}%` }}
            />
            <span
              aria-hidden
              className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink"
              style={{ left: `${x(hover)}%`, top: `${y(days[hover]!.count)}%` }}
            />
          </>
        ) : null}
        {shown && hover !== null ? (
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 border border-taupe bg-cream px-2.5 py-1.5 text-xs shadow-sm"
            style={{ left: `${Math.min(85, Math.max(15, x(hover)))}%` }}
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
  const { days } = useChartPrefs();
  const total = added?.reduce((sum, day) => sum + day.count, 0) ?? 0;
  const today = added?.at(-1)?.count ?? 0;
  return (
    <section aria-labelledby="added-title">
      <WidgetHead id="added-title" title={title} sub={periodLabel(days)} />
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
  const { days } = useChartPrefs();
  const total = reviewed?.reduce((sum, day) => sum + day.count, 0) ?? 0;
  const today = reviewed?.at(-1)?.count ?? 0;
  return (
    <section aria-labelledby="reviewed-title">
      <WidgetHead id="reviewed-title" title={title} sub={periodLabel(days)} />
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
  const { todayColor } = useChartPrefs();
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
            className="relative isolate grid grid-cols-[1.25rem_1.5rem_minmax(0,1fr)_2.5rem] items-center gap-3 tabular-nums"
          >
            {/* 오늘 줄 — 그래프의 오늘 칸과 같은 옅은 띠 */}
            {day.isToday ? (
              <span
                aria-hidden
                className={cn(
                  "pointer-events-none absolute -inset-x-2 -inset-y-0.5 -z-10",
                  !todayColor && "bg-ink/[0.07]",
                )}
                style={
                  todayColor
                    ? { backgroundColor: todayColor, opacity: 0.22 }
                    : undefined
                }
              />
            ) : null}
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
  const { days } = useChartPrefs();
  const cells: [string, number | null, string][] = [
    ["단어장", numbers?.books ?? null, "개"],
    ["전체 항목", numbers?.items ?? null, "개"],
    ["즐겨찾기", numbers?.bookmarked ?? null, "개"],
    [`공부한 날 · ${periodShort(days)}`, numbers?.studyDays ?? null, "일"],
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

/** 아래 칩을 끌 때의 id — 칸 id(WidgetId)와 겹치지 않게 앞에 붙인다. */
const ADD_PREFIX = "add:";
/** 칸들을 담은 판 — 칩을 칸이 아닌 빈 곳에 놓으면 맨 뒤에 넣는다. */
const BOARD_ID = "widget-board";

function chipWidget(id: UniqueIdentifier): WidgetId | null {
  const value = String(id);
  return value.startsWith(ADD_PREFIX)
    ? (value.slice(ADD_PREFIX.length) as WidgetId)
    : null;
}

function widgetName(id: UniqueIdentifier): string {
  const widget = (chipWidget(id) ?? id) as WidgetId;
  return WIDGET_NAMES[widget]?.ko ?? "";
}

/**
 * 끌어서 놓을 자리 찾기. 칩은 포인터가 실제로 칸 · 판 위에 있을 때만 자리로 본다 —
 * 집자마자 가장 가까운 칸에 끼어들지 않게. 칸끼리는 가장 가까운 칸 가운데로(판은 빼고).
 */
const findDrop: CollisionDetection = (args) => {
  if (chipWidget(args.active.id) !== null) {
    const within = pointerWithin(args);
    const card = within.find((hit) => hit.id !== BOARD_ID);
    return card ? [card] : within;
  }
  return closestCenter({
    ...args,
    droppableContainers: args.droppableContainers.filter(
      (container) => container.id !== BOARD_ID,
    ),
  });
};

/** 화면 읽기 프로그램에 읽어 줄 말 — 키보드로 옮길 때. */
const SCREEN_READER = {
  draggable:
    "스페이스나 엔터로 집고, 방향키로 옮긴 뒤 다시 스페이스나 엔터로 놓아요. 그만두려면 Esc를 눌러요.",
};

const ANNOUNCEMENTS: Announcements = {
  onDragStart: ({ active }) => `‘${widgetName(active.id)}’ 칸을 집었어요.`,
  onDragOver: ({ over }) =>
    over && over.id !== BOARD_ID
      ? `‘${widgetName(over.id)}’ 자리 위에 있어요.`
      : undefined,
  onDragEnd: ({ active, over }) =>
    over
      ? `‘${widgetName(active.id)}’ 칸을 놓았어요.`
      : `‘${widgetName(active.id)}’ 칸을 제자리에 뒀어요.`,
  onDragCancel: ({ active }) =>
    `‘${widgetName(active.id)}’ 옮기기를 그만뒀어요.`,
};

/**
 * 끌기 리스너를 나눈다 — 마우스 · 터치는 칸 전체에, 키보드는 손잡이 버튼에만.
 * 칸 전체에 role="button"을 씌우면 그 안의 '빼기' 버튼과 겹친다(버튼 안의 버튼).
 */
function splitListeners(listeners: DraggableSyntheticListeners) {
  const map = (listeners ?? {}) as Record<
    string,
    ((event: unknown) => void) | undefined
  >;
  return {
    pointer: { onMouseDown: map.onMouseDown, onTouchStart: map.onTouchStart },
    onKeyDown: map.onKeyDown,
  };
}

/** 손잡이 점 여섯 개 */
function GripIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 10 16"
      className="h-3.5 w-2.5 shrink-0 fill-current text-ink/40"
    >
      {[3, 8, 13].map((cy) =>
        [2.5, 7.5].map((cx) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={1.3} />
        )),
      )}
    </svg>
  );
}

/** 칩을 칸 · 빈 곳에 놓을 수 있게 하는 판(칩을 끄는 동안만 켠다). */
function BoardDrop({
  enabled,
  className,
  children,
}: {
  enabled: boolean;
  className?: string;
  children: ReactNode;
}) {
  const { setNodeRef } = useDroppable({ id: BOARD_ID, disabled: !enabled });
  return (
    <div ref={setNodeRef} className={className}>
      {children}
    </div>
  );
}

/**
 * 판의 칸 하나. 고르는 중이면 칸 전체를 끌어서 옮긴다(터치는 꾹 눌러서). 머리의 손잡이는
 * 키보드로 옮길 때 쓰고, 옆 '빼기'로 뺀다. 그래프는 흐리게 두고 누를 수 없게(inert).
 */
function SortableWidget({
  id,
  editing,
  minimal,
  className,
  onRemove,
  children,
}: {
  id: WidgetId;
  editing: boolean;
  minimal: boolean;
  className?: string;
  onRemove: () => void;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id,
    disabled: !editing,
    attributes: { roleDescription: "옮길 수 있는 칸" },
  });
  const { pointer, onKeyDown } = splitListeners(listeners);
  const name = WIDGET_NAMES[id].ko;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...(editing ? pointer : {})}
      className={cn(
        className,
        editing &&
          "cursor-grab touch-manipulation select-none [-webkit-touch-callout:none]",
        // 집은 칸은 점선 대신 실선 테두리로 들어 올린 듯이(미니멀), 그림자로(냐키 스킨).
        isDragging &&
          (minimal
            ? "relative z-10 cursor-grabbing bg-cream outline-solid outline-ink/50 ring-[12px] ring-cream"
            : "relative z-10 cursor-grabbing shadow-xl"),
      )}
    >
      {editing ? (
        <div className="mb-4 flex items-center gap-3 text-[12px]">
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            onKeyDown={onKeyDown}
            aria-label={`${name} 옮기기`}
            className="mr-auto inline-flex cursor-grab items-center gap-2 font-medium text-ink"
          >
            <GripIcon />
            {name}
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`${name} 빼기`}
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
        {children}
      </div>
    </div>
  );
}

/** 칩을 끌고 판 위에 왔을 때 들어갈 자리 — 놓으면 그 칸이 이 자리에 생긴다. */
function DropSpot({
  id,
  minimal,
  className,
}: {
  id: WidgetId;
  minimal: boolean;
  className?: string;
}) {
  const { setNodeRef } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex min-h-48 items-center justify-center text-[13px] text-ink/60",
        // 미니멀 칸의 점선은 12px 바깥에 긋는다 — 자리표도 같은 자리에.
        minimal
          ? "outline outline-1 outline-offset-[12px] outline-dashed outline-ink/50"
          : "rounded-[24px] border border-dashed border-ink/30",
        className,
      )}
    >
      여기에 ‘{WIDGET_NAMES[id].ko}’
    </div>
  );
}

const CHIP = {
  minimal: "border-taupe hover:border-ink",
  nyaki: "rounded-full border-ink/15 hover:border-ink/40",
} as const;

/** 아래 '더 넣을 수 있어요'의 칩 — 끌어서 원하는 자리에 놓거나, 누르면 맨 뒤에 넣는다. */
function AddChip({
  id,
  skin,
  onAdd,
}: {
  id: WidgetId;
  skin: DashboardSkin;
  onAdd: () => void;
}) {
  const { listeners, setNodeRef, isDragging } = useDraggable({
    id: `${ADD_PREFIX}${id}`,
  });
  // 키보드는 누르기(맨 뒤에 넣기)로 충분하다 — 엔터가 끌기를 시작하지 않게 포인터만.
  const { pointer } = splitListeners(listeners);
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...pointer}
      onClick={onAdd}
      className={cn(
        "cursor-grab touch-manipulation select-none border px-3.5 py-2 text-[13px] text-ink transition-colors [-webkit-touch-callout:none]",
        CHIP[skin],
        isDragging && "opacity-40",
      )}
    >
      + {WIDGET_NAMES[id].ko}
    </button>
  );
}

/**
 * 대시보드 그래프 판 — 고른 그래프를 세 단(넓은 화면) · 두 단 · 한 단으로 깐다.
 * "그래프 고르기"를 누르면 칸을 끌어서 순서를 바꾸고(터치는 꾹 눌러서, 키보드는 손잡이에서
 * 스페이스 · 방향키), '빼기'로 뺀다. 뺀 것은 아래 칩을 끌어다 원하는 자리에 놓거나 눌러서
 * 맨 뒤에 넣는다. 고른 것과 순서는 이 브라우저에 남는다(lib/dashboard-layout.ts).
 * 그래프 모양 · 기간 · 색은 마이페이지에서 고른다(lib/chart-prefs.ts).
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
  /** 칩을 끄는 동안 — 그 칸이 들어갈 자리를 넣은 순서. 놓으면 이대로 남긴다. */
  const [preview, setPreview] = useState<WidgetId[] | null>(null);
  const [dragging, setDragging] = useState<UniqueIdentifier | null>(null);
  /** 칩을 끌어 놓은 직후 그 칩에 눌림이 들어가 맨 뒤에 한 번 더 넣지 않게. */
  const justDropped = useRef(false);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // 터치는 꾹 눌러야 집는다 — 그냥 밀면 화면이 내려간다.
    useSensor(TouchSensor, {
      activationConstraint: { delay: 220, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const minimal = skin === "minimal";
  const items = preview ?? layout.widgets;
  const placing = dragging === null ? null : chipWidget(dragging);
  const title = (id: WidgetId) =>
    minimal ? WIDGET_NAMES[id].en : WIDGET_NAMES[id].ko;
  const odd = items.length % 2 === 1;
  const button = minimal
    ? "text-[12px] text-ink/55 underline decoration-ink/20 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
    : "rounded-full border border-ink/15 px-3.5 py-1.5 text-sm text-ink/70 transition-colors hover:border-ink/40 hover:text-ink";

  function handleDragOver({
    active,
    over,
    activatorEvent,
    delta,
  }: DragOverEvent) {
    const id = chipWidget(active.id);
    if (id === null) return;
    const current = preview ?? layout.widgets;
    const without = current.filter((item) => item !== id);
    let next: WidgetId[] | null = null;
    if (over && over.id === BOARD_ID) {
      next = current.includes(id) ? current : [...without, id];
    } else if (over && over.id === id) {
      next = current;
    } else if (over) {
      // 칸 위 — 포인터가 칸 오른쪽 절반이면 그 뒤에, 왼쪽 절반이면 그 앞에.
      const at = without.indexOf(over.id as WidgetId);
      if (at < 0) return;
      const start = getEventCoordinates(activatorEvent);
      const pointerX = (start?.x ?? 0) + delta.x;
      const after = pointerX > over.rect.left + over.rect.width / 2;
      const index = after ? at + 1 : at;
      next = [...without.slice(0, index), id, ...without.slice(index)];
    }
    setPreview((previous) =>
      previous?.join() === next?.join() ? previous : next,
    );
  }

  function finish() {
    setPreview(null);
    setDragging(null);
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    const id = chipWidget(active.id);
    if (id !== null) {
      if (preview?.includes(id)) layout.reorder(preview);
      justDropped.current = true;
      setTimeout(() => {
        justDropped.current = false;
      }, 0);
    } else if (over && active.id !== over.id) {
      const from = layout.widgets.indexOf(active.id as WidgetId);
      const to = layout.widgets.indexOf(over.id as WidgetId);
      if (from >= 0 && to >= 0) {
        layout.reorder(arrayMove(layout.widgets, from, to));
      }
    }
    finish();
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={findDrop}
      accessibility={{
        announcements: ANNOUNCEMENTS,
        screenReaderInstructions: SCREEN_READER,
      }}
      onDragStart={({ active }) => setDragging(active.id)}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={finish}
    >
      <section aria-label="대시보드 그래프">
        <div className="flex min-h-8 flex-wrap items-center justify-end gap-x-4 gap-y-2">
          {editing ? (
            <p className="mr-auto text-[13px] text-ink/60">
              카드를 끌어서 순서를 바꿔요. 아래에서 끌어다 넣을 수도 있어요.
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
          {items.length > 0 ? (
            <SortableContext items={items} strategy={rectSortingStrategy}>
              <BoardDrop
                enabled={editing && placing !== null}
                className={cn(
                  "mt-6 grid md:grid-cols-2 lg:grid-cols-3",
                  minimal ? "gap-x-12 gap-y-14" : "gap-6",
                )}
              >
                {items.map((id, index) => {
                  const wide =
                    odd &&
                    index === items.length - 1 &&
                    "md:col-span-2 lg:col-span-1";
                  if (id === placing) {
                    return (
                      <DropSpot
                        key={id}
                        id={id}
                        minimal={minimal}
                        className={cn(wide)}
                      />
                    );
                  }
                  return (
                    <SortableWidget
                      key={id}
                      id={id}
                      editing={editing}
                      minimal={minimal}
                      onRemove={() => layout.remove(id)}
                      className={cn(
                        wide,
                        !minimal &&
                          "rounded-[24px] border border-ink/10 bg-card p-6 text-[13px] leading-relaxed",
                        editing &&
                          (minimal
                            ? "outline outline-1 outline-offset-[12px] outline-dashed outline-taupe"
                            : "border-dashed border-ink/30"),
                      )}
                    >
                      {render(id, title(id))}
                    </SortableWidget>
                  );
                })}
              </BoardDrop>
            </SortableContext>
          ) : (
            <BoardDrop
              enabled={editing && placing !== null}
              className="mt-6 flex h-32 items-center justify-center border border-dashed border-taupe text-ink/55"
            >
              {editing
                ? "아래에서 보고 싶은 그래프를 끌어다 넣거나 눌러 주세요."
                : "그래프를 다 뺐어요. ‘그래프 고르기’에서 다시 넣을 수 있어요."}
            </BoardDrop>
          )}
        </WidgetSkin.Provider>

        {editing && layout.hidden.length > 0 ? (
          <div className="mt-12 border-t border-taupe pt-6">
            <p className="text-[13px] text-ink/60">더 넣을 수 있어요</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {layout.hidden.map((id) => (
                <AddChip
                  key={id}
                  id={id}
                  skin={skin}
                  onAdd={() => {
                    if (!justDropped.current) layout.add(id);
                  }}
                />
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <DragOverlay dropAnimation={null}>
        {placing ? (
          <span
            className={cn(
              "inline-block cursor-grabbing border bg-cream px-3.5 py-2 text-[13px] text-ink",
              CHIP[skin],
              "border-ink",
            )}
          >
            + {WIDGET_NAMES[placing].ko}
          </span>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
