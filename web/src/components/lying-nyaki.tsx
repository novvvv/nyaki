"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import type { ReviewGrade } from "@/lib/api-client";
import { cn } from "@/lib/utils";

// 엎드린 냐키 — 테스트 화면의 채점 버튼 위에 엎드려 있다가, 채점하면 반응한다.
// 그림은 public/nyaki/cat/loaf.svg의 엎드린 모양을 부위별로 나눈 것이고,
// 움직임은 모두 globals.css의 ln-* 애니메이션이다(동작 줄이기를 켜면 멈춘다).

/** 외움 — 기쁜 반응 다섯 가지. */
export const HAPPY_REACTIONS = [
  "smile",
  "hop",
  "heart",
  "purr",
  "sparkle",
] as const;
/** 모름 — 머쓱한 반응 두 가지. */
export const SHEEPISH_REACTIONS = ["sweat", "puzzled"] as const;

export type Reaction =
  (typeof HAPPY_REACTIONS)[number] | (typeof SHEEPISH_REACTIONS)[number];

/**
 * 맥 냐키 · 휴대폰 냐키(/app) 복습에서 더한 반응 — 뒤집을 때 기웃(peek), 외움 3번 연속이면
 * 축하(streak), 다 봤을 때 기지개(stretch, 80% 넘게 맞히면 반짝까지 stretch-star).
 * 움직임은 globals.css의 ln-* 규칙(맥 style.css와 같다).
 */
export type ExtraReaction = "peek" | "streak" | "stretch" | "stretch-star";

/** 반응 한 번의 길이 — CSS 애니메이션(1.4s)과 같다. */
export const REACTION_MS = 1400;

/** 채점에 맞는 반응을 고른다. 방금 나온 반응은 빼서 같은 반응이 연달아 나오지 않는다. */
export function pickReaction(
  grade: ReviewGrade,
  last: Reaction | null,
  random: () => number = Math.random,
): Reaction {
  const pool = (grade === "good" ? HAPPY_REACTIONS : SHEEPISH_REACTIONS).filter(
    (reaction) => reaction !== last,
  );
  return pool[Math.floor(random() * pool.length)] ?? pool[0];
}

export interface NyakiPlay {
  /** 지금 보이는 반응. 끝나면 null로 돌아가 다시 엎드린다. */
  reaction: Reaction | ExtraReaction | null;
  /** 몇 번째 반응인지 — 바뀔 때마다 그림을 새로 그려 애니메이션을 처음부터 튼다. */
  n: number;
}

/** 채점할 때 react(grade)를 부르면 반응을 고르고, 1.4초 뒤 다시 엎드린다. */
export function useNyakiReaction() {
  const [play, setPlay] = useState<NyakiPlay>({ reaction: null, n: 0 });
  const last = useRef<Reaction | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const react = useCallback((grade: ReviewGrade) => {
    const reaction = pickReaction(grade, last.current);
    last.current = reaction;
    setPlay((prev) => ({ reaction, n: prev.n + 1 }));
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => setPlay((prev) => ({ ...prev, reaction: null })),
      REACTION_MS,
    );
  }, []);

  return { play, react };
}

export function LyingNyaki({
  play,
  className,
}: {
  play: NyakiPlay;
  className?: string;
}) {
  // 필터 · 그라데이션 id는 그림마다 달라야 한다. url(#…)에 못 쓰는 글자는 뺀다.
  const uid = useId().replace(/[^\w-]/g, "");
  const edge = `ln-edge-${uid}`;
  const shade = `url(#ln-shade-${uid})`;

  return (
    <svg
      key={play.n}
      className={cn("ln", className)}
      viewBox="0 14 164 104"
      data-react={play.reaction ?? undefined}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <filter id={edge} x="-10%" y="-10%" width="120%" height="125%">
          <feMorphology
            in="SourceAlpha"
            operator="dilate"
            radius="0.9"
            result="grown"
          />
          <feFlood floodColor="#aeb4c2" />
          <feComposite in2="grown" operator="in" result="edge" />
          <feDropShadow
            in="edge"
            dx="0"
            dy="1.5"
            stdDeviation="1.6"
            floodColor="#262a3a"
            floodOpacity="0.12"
            result="shadowed"
          />
          <feMerge>
            <feMergeNode in="shadowed" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient
          id={`ln-shade-${uid}`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="36"
          x2="0"
          y2="116"
        >
          <stop offset="0" stopColor="#fdfeff" />
          <stop offset="0.78" stopColor="#f9fafd" />
          <stop offset="1" stopColor="#e9edf4" />
        </linearGradient>
      </defs>
      <g className="ln-all">
        <g filter={`url(#${edge})`}>
          <g className="ln-breath">
            <path
              className="ln-tail"
              stroke={shade}
              d="M126 104 C140 108 142 114 154 113"
            />
            <path
              className="ln-fill"
              fill={shade}
              stroke={shade}
              d="M40 53 C58 49 66 58 80 62 C96 66 112 63 124 66.5 C135 69.5 140 79 139 92 C139 100 138 106 136 110 L134 113 C132.5 115 131 116 126 116 L46 116 C39 116 35 113 35 106 L35 104 C35 100 32 96 27 92.5 Z"
            />
            <g transform="translate(1 22)">
              <g className="ln-head">
                <path
                  className="ln-fill ln-ear-l"
                  fill={shade}
                  stroke={shade}
                  d="M19 35 L22.9 20.1 Q24 16 27.3 18.6 L40 29 Z"
                />
                <path
                  className="ln-fill ln-ear-r"
                  fill={shade}
                  stroke={shade}
                  d="M44 29.5 L54.4 16.8 Q57 13.5 58 17.6 L63 38.5 Z"
                />
                <path
                  className="ln-fill"
                  fill={shade}
                  stroke={shade}
                  d="M10 51 C10 36 22 26.5 38 26.5 C55 26.5 68 36 68 50 C68 64 56 72.5 38 72.5 C20 72.5 10 65 10 51 Z"
                />
                <g className="ln-blush">
                  <ellipse cx="12.8" cy="57.6" rx="3.1" ry="1.8" />
                  <ellipse cx="35.6" cy="58.6" rx="3.1" ry="1.8" />
                </g>
                <g className="ln-eyes ln-eyes-open">
                  <ellipse cx="17.5" cy="52" rx="2.3" ry="2.6" />
                  <ellipse cx="30" cy="53" rx="2.3" ry="2.6" />
                  <circle className="ln-shine" cx="18.3" cy="51" r="0.85" />
                  <circle className="ln-shine" cx="30.8" cy="52" r="0.85" />
                </g>
                <g className="ln-eyes ln-eyes-happy">
                  <path d="M14.8 53 Q17.5 49.2 20.2 53" />
                  <path d="M27.3 54 Q30 50.2 32.7 54" />
                </g>
                <g className="ln-eyes ln-eyes-flat">
                  <path d="M15 52.5 H20" />
                  <path d="M27.5 53.5 H32.5" />
                </g>
                <g className="ln-eyes ln-eyes-closed">
                  <path d="M15 52 Q17.5 54.6 20 52" />
                  <path d="M27.5 53 Q30 55.6 32.5 53" />
                </g>
                <path
                  className="ln-mouth"
                  d="M20.3 57 Q22 59.4 23.7 57 Q25.4 59.4 27.1 57"
                />
                {/* 하품 — 기지개(stretch)에서만 잠깐 보인다 */}
                <ellipse
                  className="ln-yawn"
                  cx="23.7"
                  cy="59.2"
                  rx="2"
                  ry="2.5"
                />
                <path
                  className="ln-sweat"
                  d="M61 38 C 61 38, 58.2 42, 58.2 43.6 A 2.8 2.8 0 0 0 63.8 43.6 C 63.8 42, 61 38, 61 38 Z"
                />
              </g>
            </g>
          </g>
        </g>
        <g className="ln-fx">
          <path
            className="ln-heart"
            d="M66 36 C 66 33.6, 63 32.6, 61.6 34.6 C 60.2 32.6, 57.2 33.6, 57.2 36 C 57.2 38.6, 61.6 41.4, 61.6 41.4 C 61.6 41.4, 66 38.6, 66 36 Z"
          />
          <path
            className="ln-star ln-star-1"
            d="M8 44 L9.3 47.7 L13 49 L9.3 50.3 L8 54 L6.7 50.3 L3 49 L6.7 47.7 Z"
          />
          <path
            className="ln-star ln-star-2"
            d="M70 30 L71.5 34.5 L76 36 L71.5 37.5 L70 42 L68.5 37.5 L64 36 L68.5 34.5 Z"
          />
          <path
            className="ln-star ln-star-3"
            d="M38 22 L39.1 25.4 L42.5 26.5 L39.1 27.6 L38 31 L36.9 27.6 L33.5 26.5 L36.9 25.4 Z"
          />
          <path
            className="ln-star ln-star-4"
            d="M14 30 L15.1 33.4 L18.5 34.5 L15.1 35.6 L14 39 L12.9 35.6 L9.5 34.5 L12.9 33.4 Z"
          />
          <text className="ln-note ln-note-1" x="66" y="44">
            ♪
          </text>
          <text className="ln-note ln-note-2" x="74" y="38">
            ♫
          </text>
        </g>
      </g>
    </svg>
  );
}
