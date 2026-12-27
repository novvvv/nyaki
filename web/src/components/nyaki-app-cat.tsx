"use client";

import { useId } from "react";

/**
 * 휴대폰 냐키(nyaki.kr/app)의 하얀 고양이 그림 — 맥 냐키(desktop/renderer/index.html의 #cat,
 * renderer.js catFaceSvg)와 같은 선 · 같은 색이다. 움직임 · 표정은 app/app/nyaki-app.css가
 * data-mood로 고른다.
 */

/** 표정 — 기다림 · 묻는 중(꼬리 빨리, 고개 까딱) · 기쁨(두 번 깡총) · 안 됨(귀를 눕힘) */
export type CatMood = "normal" | "fighting" | "happy" | "angry";

/**
 * 입력칸 위 오른쪽에 앉은 냐키. 누르면 쓰다듬기(오늘 할 일)다.
 * 맥의 웅크림 · 잠(몸 모양이 바뀌는 CSS d)은 아이폰 사파리가 못 그려서 서 있는 모습만 쓴다.
 */
export function SittingCat({
  mood,
  onPet,
}: {
  mood: CatMood;
  onPet: () => void;
}) {
  const shade = `cat-shade-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const fill = {
    className: "nyk-cat-fill",
    fill: `url(#${shade})`,
    stroke: `url(#${shade})`,
  };
  return (
    <button
      type="button"
      className="nyk-cat"
      data-mood={mood}
      onClick={onPet}
      aria-label="냐키 쓰다듬기"
    >
      <svg className="nyk-cat-svg" viewBox="0 0 160 120" aria-hidden>
        <defs>
          <linearGradient
            id={shade}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="14"
            x2="0"
            y2="116"
          >
            <stop offset="0" stopColor="#fdfeff" />
            <stop offset="0.78" stopColor="#f9fafd" />
            <stop offset="1" stopColor="#e9edf4" />
          </linearGradient>
        </defs>
        <g className="nyk-cat-all">
          <g className="nyk-cat-breath">
            <path
              className="nyk-cat-tail"
              stroke={`url(#${shade})`}
              d="M116 56 C 133 55, 145 45, 142 28"
            />
            <path
              {...fill}
              d="M40 31 C 58 27, 66 36, 80 40 C 96 44, 112 41, 124 44.5 C 135 47.5, 140 57, 139 70 C 138.5 82, 136 90, 136 98 L 136 110 C 136 114, 134 116, 130 116 L 128.5 116 C 124.5 116, 123 114, 123 110 L 123 106 C 123 102.5, 120.5 101, 117.5 101 C 114.5 101, 112 102.5, 112 106 L 112 110 C 112 114, 110 116, 106 116 L 102 116 C 98 116, 96 114, 96 110 L 96 100 C 96 96, 92 94, 86 94 L 76 94 C 71 94, 68 96, 68 100 L 68 110 C 68 114, 66 116, 62 116 L 61.5 116 C 57.5 116, 56 114, 56 110 L 56 106 C 56 103, 54.5 102, 53 102 C 51.5 102, 50 103, 50 106 L 50 110 C 50 114, 48 116, 44 116 L 41.5 116 C 37.5 116, 36 114, 36 110 L 36 96 C 36 86, 33 77, 27 70.5 Z"
            />
            <g className="nyk-cat-head">
              <path
                {...fill}
                className="nyk-cat-fill nyk-cat-ear nyk-cat-ear-left"
                d="M19 35 L 22.9 20.1 Q 24 16 27.3 18.6 L 40 29 Z"
              />
              <path
                {...fill}
                className="nyk-cat-fill nyk-cat-ear nyk-cat-ear-right"
                d="M44 29.5 L 54.4 16.8 Q 57 13.5 58 17.6 L 63 38.5 Z"
              />
              <path
                {...fill}
                d="M10 51 C 10 36, 22 26.5, 38 26.5 C 55 26.5, 68 36, 68 50 C 68 64, 56 72.5, 38 72.5 C 20 72.5, 10 65, 10 51 Z"
              />
              <g className="nyk-cat-eyes nyk-cat-eyes-open">
                <ellipse cx="17.5" cy="52" rx="2.3" ry="2.6" />
                <ellipse cx="30" cy="53" rx="2.3" ry="2.6" />
              </g>
              <g className="nyk-cat-eyes nyk-cat-eyes-happy">
                <path d="M14.8 53 Q17.5 49.2 20.2 53" />
                <path d="M27.3 54 Q30 50.2 32.7 54" />
              </g>
              <g className="nyk-cat-eyes nyk-cat-eyes-flat">
                <path d="M15 52.5 H20" />
                <path d="M27.5 53.5 H32.5" />
              </g>
              <path
                className="nyk-cat-mouth"
                d="M20.3 57 Q22 59.4 23.7 57 Q25.4 59.4 27.1 57"
              />
            </g>
          </g>
        </g>
      </svg>
    </button>
  );
}

/** 채팅 얼굴 — 엎드린 냐키의 머리(귀 · 눈 · 볼 · 입)를 동그라미에 맞게(맥 catFaceSvg). */
export function CatFace() {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const edge = `cf-edge-${id}`;
  const shade = `cf-shade-${id}`;
  const paint = {
    fill: `url(#${shade})`,
    stroke: `url(#${shade})`,
    strokeWidth: 2,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg
      className="nyk-face-svg"
      viewBox="4 9 70 70"
      aria-hidden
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
          <feComposite in2="grown" operator="in" />
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient
          id={shade}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="14"
          x2="0"
          y2="74"
        >
          <stop offset="0" stopColor="#fdfeff" />
          <stop offset="0.8" stopColor="#f9fafd" />
          <stop offset="1" stopColor="#e9edf4" />
        </linearGradient>
      </defs>
      <g filter={`url(#${edge})`}>
        <path {...paint} d="M19 35 L22.9 20.1 Q24 16 27.3 18.6 L40 29 Z" />
        <path {...paint} d="M44 29.5 L54.4 16.8 Q57 13.5 58 17.6 L63 38.5 Z" />
        <path
          {...paint}
          d="M10 51 C10 36 22 26.5 38 26.5 C55 26.5 68 36 68 50 C68 64 56 72.5 38 72.5 C20 72.5 10 65 10 51 Z"
        />
      </g>
      <ellipse
        cx="13.6"
        cy="57.6"
        rx="3.1"
        ry="1.8"
        fill="#f4a3b8"
        opacity="0.8"
      />
      <ellipse
        cx="36.4"
        cy="58.6"
        rx="3.1"
        ry="1.8"
        fill="#f4a3b8"
        opacity="0.8"
      />
      <ellipse cx="18.3" cy="52" rx="2.3" ry="2.6" fill="#2b2d3a" />
      <ellipse cx="30.8" cy="53" rx="2.3" ry="2.6" fill="#2b2d3a" />
      <circle cx="19.1" cy="51" r="0.85" fill="#fff" />
      <circle cx="31.6" cy="52" r="0.85" fill="#fff" />
      <path
        fill="none"
        stroke="#2b2d3a"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M21.1 57 Q22.8 59.4 24.5 57 Q26.2 59.4 27.9 57"
      />
    </svg>
  );
}
