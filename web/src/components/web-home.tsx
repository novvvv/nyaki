"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { MinimalHome } from "@/components/minimal-home";
import { fetchDueCounts } from "@/lib/api-client";
import { useNyakiImage } from "@/lib/nyaki-skin";
import { useSiteSkin } from "@/lib/site-skin";

/**
 * 오늘 복습할 카드 수 — 서버가 센다(하루 한도 · 오전 5시 기준). 세는 동안 · 못 받으면 null.
 * 출석 · 오늘 할 일은 마이페이지(오늘의 티켓)로 옮겼다 — 첫 화면은 복습 하나만 둔다.
 */
function useDueTotal(): number | null {
  const { getToken } = useAuth();
  const [due, setDue] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const counts = await fetchDueCounts(token);
        if (!cancelled) setDue(counts.total);
      } catch {
        // 숫자 대신 –가 보인다. 다시 열면 다시 센다.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken]);
  return due;
}

/**
 * 오늘 복습 — 종이 위에 놓인 큰 카드. 복습할 장 수를 크게, 아래에 테스트 시작 · 연습 모드.
 * 오른쪽에는 냐키(할 일이 있으면 파이팅, 다 보면 웃는 얼굴). 다 보면 "끝!".
 */
function DueHero({ due }: { due: number | null }) {
  const done = due === 0;
  const nyaki = useNyakiImage();
  return (
    <section
      aria-labelledby="due-title"
      className="card-lift relative w-full overflow-hidden rounded-[28px] border border-ink/10 bg-card"
    >
      <div className="relative z-10 flex flex-col justify-between p-8 sm:min-h-[23rem] sm:p-10 sm:pr-[42%]">
        <div>
          <p id="due-title" className="text-[17px] text-ink/65">
            오늘 복습
          </p>
          <p className="mt-3 font-display text-8xl leading-none text-ink tabular-nums lg:text-[120px]">
            {due === null ? "–" : done ? "끝!" : due}
            {due !== null && !done ? (
              <span className="ml-2 font-sans text-2xl font-medium text-ink/70">
                장
              </span>
            ) : null}
          </p>
          <p className="mt-5 max-w-sm text-balance text-[17px] leading-relaxed text-ink/70">
            {done
              ? "오늘 볼 카드를 다 봤어요. 새 단어를 담아 보세요."
              : "잊어버리기 직전인 카드부터 보여 드려요."}
          </p>
        </div>
        <div className="mt-9 flex flex-wrap items-center gap-2">
          <Link
            href={done ? "/word-books" : "/review"}
            className="inline-flex h-12 min-w-44 items-center justify-center whitespace-nowrap rounded-full bg-ink px-7 text-[16px] font-medium text-cream transition-[background-color,transform] hover:bg-ink/85 active:scale-[0.98]"
          >
            {done ? "단어장 가기" : "테스트 시작"}
          </Link>
          <Link
            href="/review/practice"
            className="inline-flex h-12 items-center justify-center whitespace-nowrap rounded-full px-5 text-[15px] text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink"
          >
            {done ? "연습 모드로 넘겨 보기" : "연습 모드"}
          </Link>
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={nyaki(done ? "happy" : "fighting")}
        alt=""
        width={900}
        height={1206}
        className="pointer-events-none absolute -bottom-12 right-6 hidden w-[38%] max-w-[290px] sm:block"
      />
    </section>
  );
}

/** 냐키 스킨 첫 화면 — 오늘 복습 카드 하나를 화면 가운데에. */
export function WebHomeView({ due }: { due: number | null }) {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-3xl items-center break-keep px-5 py-12 sm:px-6">
      <DueHero due={due} />
    </main>
  );
}

/**
 * 대시보드(로그인한 사람의 첫 화면) — 오늘 복습 하나만. 스킨에 따라 미니멀(고양이 · 숫자 · 링크)
 * 또는 냐키(큰 카드) 모양. 통계는 머리말 '통계', 출석 · 오늘 할 일은 마이페이지에 있다.
 */
export function WebHome() {
  const skin = useSiteSkin();
  const due = useDueTotal();
  return skin === "minimal" ? (
    <MinimalHome due={due} />
  ) : (
    <WebHomeView due={due} />
  );
}
