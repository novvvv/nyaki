"use client";

import { useState } from "react";

import { smoothPath } from "./smooth-path";

/**
 * 하루치 — 그날 기준 외운 카드(다음 복습이 하루 넘게 남은 카드), 전체 카드,
 * 장기 기억(다음 복습이 한 달 넘게 남은 카드), 기준별 장기 기억(키 "5" · "14" · "30").
 * 장기 기억과 기준별 값은 예전 서버가 안 보낸다.
 */
export interface MemoryPoint {
  date: string;
  ok: number;
  cards: number;
  long?: number;
  spans?: Record<string, number>;
}

/**
 * 오늘 칸에 세로로 깔리는 옅은 띠 — 고른 강조색(마이페이지 → 대시보드 그래프)이 있으면
 * 그 색을 옅게, 없으면 먹색을 옅게. 점이나 막대를 칠하지 않고 배경으로만 오늘을 짚는다.
 * center · width는 그래프 폭의 %. 칸이 너무 좁거나 넓어도 10~18px 안에서 그린다.
 */
export function TodayBand({
  center,
  width,
  color,
}: {
  center: number;
  width: number;
  color: string | null;
}) {
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute inset-y-0 -translate-x-1/2 ${color ? "" : "bg-ink/[0.07]"}`}
      style={{
        left: `${center}%`,
        width: `clamp(10px, ${width}%, 18px)`,
        backgroundColor: color ?? undefined,
        opacity: color ? 0.22 : undefined,
      }}
    />
  );
}

/** 장기 기억으로 셀 기준 — 다음 복습까지 이만큼(일) 이상 남은 외운 카드. */
export const MEMORY_SPANS = [5, 14, 30] as const;
export type MemorySpan = (typeof MEMORY_SPANS)[number];

/** 그날의 장기 기억 카드 수. 기준별 값이 없는 예전 서버면 30일(long)만 셀 수 있다. */
export function longCount(point: MemoryPoint, span: MemorySpan): number {
  const count = point.spans?.[String(span)];
  if (count !== undefined) return count;
  return span === 30 ? (point.long ?? 0) : 0;
}

/** 진한 선으로 그릴 값 — 외운 카드(ok) 또는 장기 기억(long). */
export type MemorySeries = "ok" | "long";

const SERIES_LABEL: Record<MemorySeries, string> = {
  ok: "외운 카드",
  long: "장기 기억",
};

/** 깔끔한 값으로 올린다 (1, 2, 5, 10, 20, 50 …). */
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

/** 오른쪽 끝 이름표 둘이 겹치지 않게 위아래로 벌린다(단위: 높이 %). */
export function spreadLabels(a: number, b: number, gap = 16): [number, number] {
  if (Math.abs(a - b) >= gap) return [a, b];
  const top = Math.max(0, Math.min((a + b) / 2 - gap / 2, 100 - gap));
  return a <= b ? [top, top + gap] : [top + gap, top];
}

/**
 * 기억 곡선 — 날짜별 외운 카드 또는 장기 기억(진한 선)과 전체 카드(옅은 점선)를 겹쳐
 * 그린다. 둘 사이 틈이 아직 그만큼 기억하지 못한 카드다. 오른쪽 끝에 이름표를 바로 붙여
 * 범례를 대신한다. 두 곡선을 나란히 놓으면 세로 눈금이 같은 기준(전체 카드)이라 비교된다.
 * 올리면 그날의 숫자를 보여 준다. 화면 읽기 프로그램에는 같은 내용을 표로 준다.
 *
 * SVG는 0~100 좌표로 그리고 늘려 쓴다(선 굵기는 그대로) — 폭을 잴 필요가 없다.
 */
export function MemoryCurve({
  points,
  series = "ok",
  span = 30,
  todayColor = null,
}: {
  points: MemoryPoint[];
  series?: MemorySeries;
  /** 장기 기억(series="long")의 기준 — 다음 복습까지 며칠 이상 남은 카드를 셀지. */
  span?: MemorySpan;
  /** 오늘 띠의 색(마이페이지 → 대시보드 그래프). null이면 옅은 먹색. */
  todayColor?: string | null;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const label = SERIES_LABEL[series];
  const value = (p: MemoryPoint) =>
    series === "long" ? longCount(p, span) : p.ok;
  const caption =
    series === "long" ? `${label}(다음 복습까지 ${span}일 이상)` : label;

  if (points.length < 2) {
    return (
      <p className="flex h-40 items-center justify-center border border-dashed border-taupe text-ink/50">
        복습 기록이 쌓이면 여기에 곡선이 그려져요.
      </p>
    );
  }

  const n = points.length;
  // 상한은 최댓값 바로 위의 깔끔한 눈금 — 곡선이 아래 절반에 눌리지 않게.
  const top = Math.max(...points.map((p) => p.cards));
  const step = niceCeil(top / 3);
  const maxY = Math.max(step, Math.ceil(top / step) * step);
  const x = (i: number) => (i / (n - 1)) * 100;
  const y = (v: number) => 100 - (v / maxY) * 100;
  const okLine = smoothPath(
    points.map((p, i) => ({ x: x(i), y: y(value(p)) })),
  );
  const cardLine = smoothPath(
    points.map((p, i) => ({ x: x(i), y: y(p.cards) })),
  );
  const last = points[n - 1]!;
  const [okLabelY, cardLabelY] = spreadLabels(y(value(last)), y(last.cards));
  const shown = hover === null ? null : points[hover]!;

  function pick(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    setHover(Math.min(n - 1, Math.max(0, Math.round(ratio * (n - 1)))));
  }

  return (
    <figure>
      <div className="relative mr-24 h-40">
        {/* 가로 눈금 — 0 · 절반 · 상한. 아주 옅게. */}
        {[0, 0.5, 1].map((t) => (
          <div
            key={t}
            aria-hidden
            className="absolute inset-x-0 border-t border-ink/10"
            style={{ top: `${(1 - t) * 100}%` }}
          >
            <span className="absolute -top-2 right-full mr-2 text-[10px] tabular-nums text-ink/40">
              {Math.round(maxY * t)}
            </span>
          </div>
        ))}

        <TodayBand center={100} width={100 / (n - 1)} color={todayColor} />

        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
        >
          <path
            d={`${cardLine} L100,100 L0,100 Z`}
            className="fill-ink/[0.05]"
          />
          <path
            d={cardLine}
            fill="none"
            className="stroke-ink/35"
            strokeWidth={1}
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
          <path d={`${okLine} L100,100 L0,100 Z`} className="fill-ink/[0.12]" />
          <path
            d={okLine}
            fill="none"
            className="stroke-ink"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* 선 끝 — 작은 먹색 점. 오늘은 뒤의 띠가 짚는다. */}
        <span
          aria-hidden
          className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cream bg-ink"
          style={{ left: "100%", top: `${y(value(last))}%` }}
        />

        {/* 끝 이름표 — 범례 대신 */}
        <span
          aria-hidden
          className="absolute left-full ml-3 -translate-y-1/2 whitespace-nowrap text-xs text-ink"
          style={{ top: `${okLabelY}%` }}
        >
          {label} <b className="font-semibold tabular-nums">{value(last)}</b>
        </span>
        <span
          aria-hidden
          className="absolute left-full ml-3 -translate-y-1/2 whitespace-nowrap text-xs text-ink/50"
          style={{ top: `${cardLabelY}%` }}
        >
          전체 <span className="tabular-nums">{last.cards}</span>
        </span>

        {/* 올렸을 때 — 세로선 · 점 · 그날 숫자 */}
        {shown && hover !== null ? (
          <>
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 w-px bg-ink/30"
              style={{ left: `${x(hover)}%` }}
            />
            <span
              aria-hidden
              className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink"
              style={{ left: `${x(hover)}%`, top: `${y(value(shown))}%` }}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 border border-taupe bg-cream px-2.5 py-1.5 text-xs shadow-sm"
              style={{ left: `${Math.min(85, Math.max(15, x(hover)))}%` }}
            >
              <p className="text-ink/50">{shortDate(shown.date)}</p>
              <p className="tabular-nums text-ink">
                {label} <b className="font-semibold">{value(shown)}</b>
                <span className="text-ink/50"> / {shown.cards}</span>
              </p>
            </div>
          </>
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
        <span>{shortDate(points[0]!.date)}</span>
        <span>오늘</span>
      </div>

      <table className="sr-only">
        <caption>날짜별 {caption}와 전체 카드</caption>
        <thead>
          <tr>
            <th>날짜</th>
            <th>{label}</th>
            <th>전체 카드</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.date}>
              <td>{p.date}</td>
              <td>{value(p)}</td>
              <td>{p.cards}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
