import { cn } from "@/lib/utils";

const TICKET =
  "M3.5 7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5v2a2.5 2.5 0 0 0 0 5v2A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5v-2a2.5 2.5 0 0 0 0-5z";

/**
 * AI 티켓 아이콘 — 절취선이 있는 작은 티켓. 티켓을 쓸 때의 움직임은
 * ticket-burst.tsx(큰 티켓이 찢어지는 것과 숫자 굴리기)가 맡는다.
 */
export function TicketIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinejoin="round"
      className={cn("size-[13px] shrink-0", className)}
    >
      <path d={TICKET} />
      <path d="M14.5 6.5v11" strokeDasharray="1.6 2" strokeLinecap="round" />
    </svg>
  );
}
