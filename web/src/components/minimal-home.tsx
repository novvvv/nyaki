"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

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
import type { TodayViewProps } from "@/components/today-view";
import {
  fetchDailyAdded,
  fetchMasteryHistory,
  type DailyAdded,
  type MasteryPoint,
} from "@/lib/api-client";
import { useNyakiImage } from "@/lib/nyaki-skin";
import { fillDailyCounts, type DailyCount } from "@/lib/stats";
import { cn } from "@/lib/utils";

const CURVE_DAYS = 30;

/** 장기 기억 곡선에서 고른 기준(일)을 이 브라우저에 기억해 둔다. */
const SPAN_STORAGE_KEY = "nyaki.home.longTermSpan";
/** 처음 기준 — '외움' 간격이 1 → 3 → 8일로 느는 세 번째 칸. 30일은 처음엔 너무 멀다. */
const DEFAULT_SPAN: MemorySpan = 5;

/** 구획 이름 — doildev의 PAPERS · AWARDS처럼 작게, 자간을 넓게. */
const COLUMN_LABEL = "text-[11px] tracking-[0.25em] text-ink/60";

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

interface MemoryNote {
  /** 받는 중이면 null */
  curve: MemoryPoint[] | null;
}

/** 메인의 기억 곡선 — 통계 화면과 같은 API(/v1/stats/mastery-history)로 받는다. */
function useMemoryNote(): MemoryNote {
  const { getToken } = useAuth();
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
  return { curve };
}

interface AddedNote {
  /** 날짜별 추가한 단어 수(빈 날도 0으로 채움). 받는 중이면 null */
  added: DailyCount[] | null;
}

/** 메인의 단어 추가 막대 — 통계 화면과 같은 API(/v1/stats/daily-added), 곡선과 같은 30일. */
function useAddedNote(): AddedNote {
  const { getToken } = useAuth();
  const [rows, setRows] = useState<DailyAdded[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await getToken();
      if (!token) return;
      try {
        const next = await fetchDailyAdded(token, CURVE_DAYS);
        if (!cancelled) setRows(next);
      } catch {
        // 막대 하나 때문에 메인을 못 보게 만들지 않는다 — 빈 막대로 둔다.
        if (!cancelled) setRows([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken]);

  const added = useMemo(
    () => (rows ? fillDailyCounts(rows, CURVE_DAYS) : null),
    [rows],
  );
  return { added };
}

/** 미니멀 스킨의 브라우저 메인(로그인한 사람). 데이터를 모아 아래 모양에 넘긴다. */
export function MinimalHome(today: TodayViewProps) {
  const note = useMemoryNote();
  const added = useAddedNote();
  return <MinimalHomeView {...today} {...note} {...added} />;
}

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
function useLongTermSpan(): [MemorySpan, (span: MemorySpan) => void] {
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

/**
 * 곡선 한 단 — 구획 이름 · 뜻 한 줄 · 오늘 값과 30일 동안 는 수 · 곡선.
 * 장기 기억을 안 보내는 예전 서버면 빈 곡선(기록이 쌓이면 그려진다는 문구)으로 둔다.
 * 장기 기억 단은 기준(5일 · 14일 · 30일)을 칩으로 고른다.
 */
function CurveColumn({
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
      {/* 세 단이 좁은 폭(1024px 언저리)에서는 칩이 다음 줄 오른쪽으로 내려간다. */}
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <IndexLabel id={id} className={COLUMN_LABEL}>
          {title}
        </IndexLabel>
        <span className="text-[11px] text-ink/40">최근 {CURVE_DAYS}일</span>
        {onSpan && spans.length > 1 ? (
          <SpanChips spans={spans} value={span} onChange={onSpan} />
        ) : null}
      </div>
      <p className="mt-1 text-[11px] text-ink/45">
        {typeof note === "function" ? note(span) : note}
      </p>
      {latest ? (
        <p className="mt-4 text-ink/70">
          {label}{" "}
          <b className="font-display text-base font-medium tabular-nums text-ink">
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
 * 날짜별 추가한 단어 — 옆 기억 곡선(MemoryCurve)과 같은 틀의 막대.
 * 그림 칸 높이(160px) · 오른쪽 이름표 자리 · 옅은 가로 눈금 셋 · 처음 날과 "오늘"만
 * 적는 날짜 줄 · 말풍선을 곡선과 똑같이 둔다. 오늘 막대만 진하게(곡선의 오늘 점),
 * 나머지는 옅게. 올린 날도 진하게 하고 그날 숫자를 보여 준다.
 * 화면 읽기 프로그램에는 같은 내용을 표로 준다.
 */
function AddedBars({ days }: { days: DailyCount[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = days.length;
  const top = Math.max(0, ...days.map((day) => day.count));

  if (n === 0 || top === 0) {
    return (
      <p className="flex h-40 items-center justify-center border border-dashed border-taupe text-ink/50">
        단어를 추가하면 여기에 막대가 그려져요.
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
              추가 <b className="font-semibold">{shown.count}</b>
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
        <caption>날짜별 추가한 단어</caption>
        <thead>
          <tr>
            <th>날짜</th>
            <th>추가한 단어</th>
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
 * 단어 추가 한 단 — 곡선 단(CurveColumn)과 같은 모양: 구획 이름 · 뜻 한 줄 ·
 * 30일 동안 추가한 수와 오늘 추가한 수 · 막대.
 */
function AddedColumn({ added }: AddedNote) {
  const total = added?.reduce((sum, day) => sum + day.count, 0) ?? 0;
  const today = added?.at(-1)?.count ?? 0;
  return (
    <section aria-labelledby="added-title">
      <div className="flex items-baseline gap-3">
        <IndexLabel id="added-title" className={COLUMN_LABEL}>
          New words
        </IndexLabel>
        <span className="text-[11px] text-ink/40">최근 {CURVE_DAYS}일</span>
      </div>
      <p className="mt-1 text-[11px] text-ink/45">하루에 새로 추가한 단어</p>
      {total > 0 ? (
        <p className="mt-4 text-ink/70">
          추가한 단어{" "}
          <b className="font-display text-base font-medium tabular-nums text-ink">
            {total}
          </b>
          개
          {today > 0 ? (
            <span className="text-ink/45"> · 오늘 +{today}</span>
          ) : null}
        </p>
      ) : null}
      <div className="mt-4 pl-7">
        {added ? (
          <AddedBars days={added} />
        ) : (
          <p className="flex h-40 items-center text-ink/45">불러오는 중…</p>
        )}
      </div>
    </section>
  );
}

/**
 * 미니멀 스킨의 메인 — doildev 같은 한 장짜리 노트. 선 · 상자 없이 여백으로 나눈다.
 * 맨 위 가운데: 왼쪽에 냐키, 오른쪽에 오늘 복습할 카드 수 · 문구 · 테스트 시작 · 연습 모드.
 * 그 아래 세 단: 장기 기억 곡선(다음 복습이 5일 · 14일 · 30일 이상 남은 카드, 칩으로 고름) |
 * 외운 카드 곡선(하루 이상 남은 카드) | 날짜별 추가한 단어. 모두 지난 30일.
 * 두 곡선은 같은 세로 기준(전체 카드)이다. 세 단이 좁아지지 않게 본문을 머리말(5xl)보다
 * 넓은 6xl로 둔다 — 머리말은 가운데 정렬이라 폭이 달라도 어긋나 보이지 않는다.
 * 중간 폭에서는 곡선 둘을 나란히, 단어 추가는 그 아래 한 줄 전체로.
 */
export function MinimalHomeView({
  due,
  curve,
  added,
}: Pick<TodayViewProps, "due"> & MemoryNote & AddedNote) {
  const done = due === 0;
  const nyaki = useNyakiImage();
  const [span, setSpan] = useLongTermSpan();

  return (
    <main className="mx-auto w-full max-w-6xl break-keep px-6 pb-24 text-[13px] leading-relaxed">
      {/* 오늘 — 냐키와 숫자를 한 묶음으로 가운데에. 왼쪽 냐키(할 일이 있으면 파이팅,
          다 보면 웃는 얼굴)는 상반신만, 아래를 흐리게 지워 잘린 자리가 보이지 않게.
          오른쪽은 숫자 · 문구 · 링크를 왼쪽 정렬로. */}
      <section
        aria-label="오늘 복습"
        className="flex items-center justify-center gap-8 pt-10 sm:gap-10"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={nyaki(done ? "happy" : "fighting")}
          alt=""
          width={900}
          height={1206}
          className="pointer-events-none h-[184px] w-40 shrink-0 object-cover object-top [mask-image:linear-gradient(to_bottom,#000_72%,transparent)]"
        />
        <div className="min-w-0">
          <p
            className={cn(
              "font-display text-[64px] font-medium leading-none tabular-nums",
              done ? "text-ink/25" : "text-ink",
            )}
          >
            {due ?? "–"}
          </p>
          <p className="mt-4 text-sm text-ink/80">
            {due === null
              ? "복습할 카드를 세는 중…"
              : done
                ? "오늘은 복습할 단어가 없다냥"
                : "오늘 복습할 카드"}
          </p>
          <div className="mt-3 flex items-center gap-3">
            {due !== null && !done ? (
              <>
                <Link
                  href="/review"
                  className="font-medium text-ink underline decoration-ink/30 underline-offset-[6px] transition-colors hover:decoration-ink"
                >
                  테스트 시작
                </Link>
                <span aria-hidden className="text-ink/30">
                  ·
                </span>
              </>
            ) : null}
            <Link
              href="/review/practice"
              className="text-ink/55 transition-colors hover:text-ink"
            >
              {done ? "연습 모드로 넘겨 보기" : "연습 모드"}
            </Link>
          </div>
        </div>
      </section>

      {/* 세 단 — 장기 기억 | 외운 카드 | 단어 추가. */}
      <div className="mt-20 grid gap-x-12 gap-y-14 md:grid-cols-2 lg:grid-cols-3">
        <CurveColumn
          id="long-term-title"
          title="Long-term memory"
          note={(days) => `다음 복습이 ${days}일 이상 남은 카드`}
          label="장기 기억"
          series="long"
          curve={curve}
          span={span}
          onSpan={setSpan}
        />
        <CurveColumn
          id="mastery-title"
          title="Mastery"
          note="다음 복습이 하루 이상 남은 카드"
          label="외운 카드"
          series="ok"
          curve={curve}
        />
        <div className="md:col-span-2 lg:col-span-1">
          <AddedColumn added={added} />
        </div>
      </div>
    </main>
  );
}
