"use client";

import type { ReactNode } from "react";

/** 맨 위 숫자 칸 하나. */
export interface StatFigure {
  label: string;
  value: number;
  unit?: string;
}

/** 종이 위에 놓인 칸 — 대시보드 그래프 칸과 같은 모양. */
function Panel({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className={`min-w-0 rounded-[24px] border border-ink/10 bg-card p-6 ${className ?? ""}`}
    >
      {children}
    </section>
  );
}

/**
 * 전체 통계(브라우저) — 대시보드와 같은 카드 모양. 배치만 맡는다.
 * 차트와 숫자는 통계 페이지가 만들어 넘긴다(앱 모양과 같은 데이터 · 같은 차트).
 * 머리, 숫자 여섯 칸, 그 아래 막대 차트 둘을 나란히(복습 · 추가), 마지막에 단어장별 암기율.
 */
export function StatsView({
  loading,
  error,
  empty,
  figures,
  reviewed,
  added,
  mastery,
}: {
  loading: boolean;
  error?: string | null;
  /** 단어장이 하나도 없다 */
  empty: boolean;
  figures: StatFigure[];
  reviewed: ReactNode;
  added: ReactNode;
  mastery: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-6xl break-keep px-5 pb-20 pt-10 text-sm sm:px-6 sm:pt-12">
      <header>
        <h1 className="font-display text-[28px] leading-snug text-ink">
          전체 통계
        </h1>
        <p className="mt-1.5 text-[15px] text-ink/60">
          모든 단어장을 합친 추이예요.
        </p>
      </header>

      {error ? <p className="mt-4 text-red-700">{error}</p> : null}

      {loading ? (
        <p className="mt-8 text-ink/45">불러오는 중…</p>
      ) : empty ? (
        <p className="mt-8 text-ink/45">
          단어장을 먼저 만들면 여기에 통계가 표시돼요.
        </p>
      ) : (
        <>
          {/* 숫자 여섯 칸 — 넓으면 한 줄, 좁으면 세 칸 · 두 칸씩. */}
          <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {figures.map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-ink/10 bg-card px-4 py-4"
              >
                <dt className="text-[13px] text-ink/55">{item.label}</dt>
                <dd className="mt-2 flex items-baseline gap-1">
                  <span className="font-display text-[34px] leading-none tabular-nums text-ink">
                    {item.value}
                  </span>
                  {item.unit ? (
                    <span className="text-ink/50">{item.unit}</span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Panel label="복습">{reviewed}</Panel>
            <Panel label="새 단어">{added}</Panel>
          </div>

          <Panel label="단어장별 암기율" className="mt-4">
            {mastery}
          </Panel>
        </>
      )}
    </main>
  );
}
