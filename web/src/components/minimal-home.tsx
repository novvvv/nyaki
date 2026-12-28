"use client";

import Link from "next/link";

import { useNyakiImage } from "@/lib/nyaki-skin";
import { cn } from "@/lib/utils";

/**
 * 미니멀 스킨의 첫 화면(로그인한 사람) — 오늘 복습 하나만 화면 가운데에.
 * 왼쪽에 냐키, 오른쪽에 오늘 복습할 카드 수 · 문구 · 테스트 시작 · 연습 모드. 선 · 상자 없이.
 * 통계는 머리말 '통계', 출석 · 오늘 할 일은 마이페이지에 있다.
 */
export function MinimalHome({ due }: { due: number | null }) {
  const done = due === 0;
  const nyaki = useNyakiImage();

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-6xl items-center justify-center break-keep px-6 py-12 text-[13px] leading-relaxed">
      {/* 냐키와 숫자를 한 묶음으로. 왼쪽 냐키(할 일이 있으면 파이팅, 다 보면 웃는 얼굴)는
          상반신만, 아래를 흐리게 지워 잘린 자리가 보이지 않게. 오른쪽은 왼쪽 정렬로. */}
      <section
        aria-label="오늘 복습"
        className="flex items-center justify-center gap-8 sm:gap-10"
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
    </main>
  );
}
