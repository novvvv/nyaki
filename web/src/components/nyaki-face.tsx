"use client";

import { useNyakiImage, useNyakiSkin } from "@/lib/nyaki-skin";
import { cn } from "@/lib/utils";

/**
 * 동그란 냐키 얼굴 — 전신 그림에서 얼굴만 오려 보인다. 고른 캐릭터(하얀 고양이 냐키 ·
 * 사람 냥키)를 따른다. 채팅의 얼굴, 메인의 AI 해설 미리보기, 앱 화면의 프로필 자리가 쓴다.
 */
export function NyakiFace({ className }: { className?: string }) {
  // 얼굴만 오려 보이므로 고양이가 웅크려 고개가 내려가면 안 된다.
  const nyaki = useNyakiImage({ idle: false });
  // 고양이는 얼굴이 그림 왼쪽 가운데쯤이라, 냥키(위 가운데)와 자르는 자리가 다르다.
  const cat = useNyakiSkin() === "cat";
  return (
    <span
      aria-hidden
      className={cn(
        "relative block shrink-0 overflow-hidden rounded-full bg-neutral-100",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={nyaki("normal")}
        alt=""
        width={900}
        height={1206}
        draggable={false}
        className={cn(
          "absolute left-1/2 max-w-none select-none",
          cat
            ? "top-1/2 w-[230%] -translate-x-[22%] -translate-y-[47.5%]"
            : "top-0 w-[220%] -translate-x-1/2 -translate-y-[9%]",
        )}
      />
    </span>
  );
}

// 하얀 고양이 냐키의 머리(귀 둘 · 얼굴) — 파비콘과 같은 그림(public/icons/favicon-*.svg).
const EAR_L = "M19 35 L 22.9 20.1 Q 24 16 27.3 18.6 L 40 29 Z";
const EAR_R = "M44 29.5 L 54.4 16.8 Q 57 13.5 58 17.6 L 63 38.5 Z";
const HEAD =
  "M10 51 C 10 36, 22 26.5, 38 26.5 C 55 26.5, 68 36, 68 50 C 68 64, 56 72.5, 38 72.5 C 20 72.5, 10 65, 10 51 Z";

/**
 * 냐키 머리 그림 — 채팅 버튼처럼 작은 자리에 또렷하게. 색은 글자색(currentColor)을 따르고
 * 눈 · 입은 eyeClass로 칠한다. 눈은 가끔 깜빡인다(nyaki-blink, 동작 줄이기면 멈춤).
 */
export function CatHead({
  className,
  eyeClass = "fill-neutral-900 stroke-neutral-900",
}: {
  className?: string;
  eyeClass?: string;
}) {
  return (
    <svg
      aria-hidden
      viewBox="6 10 66 66"
      className={cn("block", className)}
      fill="currentColor"
      stroke="currentColor"
    >
      {[EAR_L, EAR_R, HEAD].map((d) => (
        <path key={d} d={d} strokeWidth={2} strokeLinejoin="round" />
      ))}
      <g className={cn("nyaki-blink", eyeClass)}>
        <ellipse cx={16.8} cy={51.6} rx={2.8} ry={3.2} stroke="none" />
        <ellipse cx={30.6} cy={53} rx={2.8} ry={3.2} stroke="none" />
      </g>
      <path
        d="M20.2 58.6 Q22.2 61.6 24.2 58.6 Q26.2 61.6 28.2 58.6"
        fill="none"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={eyeClass}
      />
    </svg>
  );
}
