"use client";

import { useSiteSkin } from "@/lib/site-skin";

/**
 * 고양이 귀와 눈 — 브라우저 화면에서 주요 버튼 하나에만 단다(냐키 스킨의 시그니처).
 * 미니멀 스킨에서는 달지 않는다.
 * 버튼에 `group relative`가 있어야 귀가 버튼 위로 솟고, 올리면 눈을 뜬다
 * (가로 선이 90도 돌아 세로 눈동자가 된다).
 */
export function CatEarsMark() {
  const skin = useSiteSkin();
  if (skin !== "nyaki") return null;
  return (
    <>
      <svg
        viewBox="0 0 40 14"
        aria-hidden
        className="absolute -top-3 right-3 h-3.5 w-10 fill-ink transition-colors group-hover:fill-ink/85"
      >
        <path d="M1.5 14 C2.6 8.5 4 4 6.2 0 C8.6 4.2 10.8 9 13 14 Z" />
        <path d="M27 14 C29.2 9 31.4 4.2 33.8 0 C36 4 37.4 8.5 38.5 14 Z" />
      </svg>
      <Eye className="right-10" />
      <Eye className="right-[22px]" />
    </>
  );
}

function Eye({ className }: { className: string }) {
  return (
    <span
      aria-hidden
      className={`absolute top-2 flex size-2 items-center justify-center ${className}`}
    >
      <span className="h-[2px] w-2 rounded-full bg-cream transition-transform duration-200 group-hover:rotate-90 motion-reduce:transition-none" />
    </span>
  );
}
