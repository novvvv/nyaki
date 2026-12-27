"use client";

import Link from "next/link";

import {
  DashboardWidget,
  WidgetBoard,
  useDashboardData,
  useLongTermSpan,
  type DashboardData,
} from "@/components/dashboard-widgets";
import { TodayTickets } from "@/components/today-tickets";
import type { TodayViewProps } from "@/components/today-view";
import { useDashboardLayout } from "@/lib/dashboard-layout";
import { useNyakiImage } from "@/lib/nyaki-skin";
import { cn } from "@/lib/utils";

/** 미니멀 스킨의 대시보드(로그인한 사람). 고른 그래프에 필요한 자료만 받아 아래 모양에 넘긴다. */
export function MinimalHome(today: TodayViewProps) {
  const layout = useDashboardLayout("minimal");
  const data = useDashboardData(layout.widgets);
  return <MinimalHomeView {...today} {...data} />;
}

type MinimalHomeViewProps = Pick<TodayViewProps, "due"> &
  Pick<DashboardData, "curve" | "added"> &
  Partial<Pick<DashboardData, "reviewed" | "numbers">> &
  Partial<Pick<TodayViewProps, "week" | "books" | "booksLoading" | "daily">>;

/**
 * 미니멀 스킨의 대시보드 — doildev 같은 한 장짜리 노트. 선 · 상자 없이 여백으로 나눈다.
 * 맨 위: 오늘의 티켓(출석 · 오늘 할 일 · 남은 티켓).
 * 그 아래 가운데: 왼쪽에 냐키, 오른쪽에 오늘 복습할 카드 수 · 문구 · 테스트 시작 · 연습 모드.
 * 그 아래는 고른 그래프(처음은 장기 기억 | 외운 카드 | 단어 추가). "그래프 고르기"로
 * 빼고 넣고 순서를 바꾼다(lib/dashboard-layout.ts). 세 단이 좁아지지 않게 본문을
 * 머리말(5xl)보다 넓은 6xl로 둔다 — 머리말은 가운데 정렬이라 폭이 달라도 어긋나 보이지 않는다.
 */
export function MinimalHomeView({
  due,
  curve,
  added,
  reviewed,
  numbers,
  week,
  books,
  booksLoading,
  daily,
}: MinimalHomeViewProps) {
  const done = due === 0;
  const nyaki = useNyakiImage();
  const [span, setSpan] = useLongTermSpan();
  const layout = useDashboardLayout("minimal");
  const data = { curve, added, reviewed, numbers };

  return (
    <main className="mx-auto w-full max-w-6xl break-keep px-6 pb-24 text-[13px] leading-relaxed">
      {daily ? <TodayTickets data={daily} skin="minimal" /> : null}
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

      <div className="mt-16">
        <WidgetBoard
          skin="minimal"
          layout={layout}
          render={(id, title) => (
            <DashboardWidget
              id={id}
              title={title}
              data={data}
              week={week}
              books={books}
              booksLoading={booksLoading}
              span={span}
              onSpan={setSpan}
            />
          )}
        />
      </div>
    </main>
  );
}
