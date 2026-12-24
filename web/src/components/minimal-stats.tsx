"use client";

import type { ReactNode } from "react";

import { IndexLabel } from "@/components/minimal-ui";

/** 맨 위 숫자 칸 하나. */
export interface StatFigure {
  label: string;
  value: number;
  unit?: string;
}

/**
 * 미니멀 스킨의 전체 통계 — 메인과 같은 대시보드 칸. 배치만 맡는다.
 * 차트와 숫자는 통계 페이지가 만들어 넘긴다(냐키 모양과 같은 데이터 · 같은 차트).
 * 머리 한 줄, 큰 숫자 한 줄(가는 세로선으로 나눈 칸), 그 아래 막대 차트 둘을
 * 세로선으로 나눠 나란히(복습 · 추가), 마지막에 단어장별 암기율.
 */
export function MinimalStatsView({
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
    <main className="mx-auto w-full max-w-5xl break-keep px-6 pb-20 pt-8 text-sm">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-taupe pb-4">
        <h1 className="text-xl font-semibold text-ink">전체 통계</h1>
        <p className="text-ink/60">모든 단어장을 합친 추이예요.</p>
      </header>

      {error ? <p className="mt-4 text-red-700">{error}</p> : null}

      {loading ? (
        <p className="mt-6 text-ink/45">불러오는 중…</p>
      ) : empty ? (
        <p className="mt-6 text-ink/45">
          단어장을 먼저 만들면 여기에 통계가 표시돼요.
        </p>
      ) : (
        <>
          {/* 큰 숫자 한 줄 — 칸 사이를 가는 세로선으로. 좁으면 세 칸씩 두 줄. */}
          <dl className="grid grid-cols-3 border-b border-taupe lg:grid-cols-6">
            {figures.map((item, index) => (
              <div
                key={item.label}
                className={
                  index % 3 === 0
                    ? "py-5 pr-4 lg:border-l lg:border-taupe lg:pl-5 lg:first:border-l-0 lg:first:pl-0"
                    : "border-l border-taupe py-5 pl-5 pr-4"
                }
              >
                <dt className="text-xs text-ink/55">{item.label}</dt>
                <dd className="mt-2 flex items-baseline gap-1">
                  <span className="font-display text-4xl font-medium leading-none tabular-nums text-ink">
                    {item.value}
                  </span>
                  {item.unit ? (
                    <span className="text-ink/50">{item.unit}</span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>

          <div className="grid border-b border-taupe md:grid-cols-2">
            <section
              aria-labelledby="reviewed-label"
              className="min-w-0 py-6 md:pr-8"
            >
              <IndexLabel id="reviewed-label" className="mb-4">
                Reviews
              </IndexLabel>
              {reviewed}
            </section>
            <section
              aria-labelledby="added-label"
              className="min-w-0 border-t border-taupe py-6 md:border-l md:border-t-0 md:pl-8"
            >
              <IndexLabel id="added-label" className="mb-4">
                New words
              </IndexLabel>
              {added}
            </section>
          </div>

          <section aria-labelledby="mastery-label" className="py-6">
            <IndexLabel id="mastery-label" className="mb-4">
              Mastery
            </IndexLabel>
            {mastery}
          </section>
        </>
      )}
    </main>
  );
}
