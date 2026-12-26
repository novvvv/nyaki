"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

const TICKET =
  "M3.5 7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5v2a2.5 2.5 0 0 0 0 5v2A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5v-2a2.5 2.5 0 0 0 0-5z";
/** 절취선 x 자리 — 오른쪽 조각이 여기서 찢겨 나간다. */
const CUT = 14.5;

/**
 * AI 티켓 아이콘. tear가 바뀔 때마다(티켓을 쓸 때마다) 절취선에서 오른쪽 조각이
 * 찢겨 떨어졌다가 다시 붙는다(globals.css의 tk-tear, 0.9초). 0이면 가만히 있다.
 * 맥 앱(desktop/renderer)도 같은 모양 · 같은 움직임이다.
 */
export function TicketIcon({
  tear = 0,
  className,
}: {
  tear?: number;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <svg
      key={tear}
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinejoin="round"
      data-tear={tear > 0 ? "" : undefined}
      className={cn("tk size-[13px] shrink-0 overflow-visible", className)}
    >
      <defs>
        <clipPath id={`tk-l-${uid}`}>
          <rect x="0" y="0" width={CUT} height="24" />
        </clipPath>
        <clipPath id={`tk-r-${uid}`}>
          <rect x={CUT} y="0" width={24 - CUT} height="24" />
        </clipPath>
      </defs>
      <path d={TICKET} clipPath={`url(#tk-l-${uid})`} />
      <g className="tk-stub">
        <path d={TICKET} clipPath={`url(#tk-r-${uid})`} />
      </g>
      <path
        d={`M${CUT} 6.5v11`}
        strokeDasharray="1.6 2"
        strokeLinecap="round"
      />
    </svg>
  );
}
