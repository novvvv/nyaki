import { cn } from "@/lib/utils";

/* 미니멀 스킨의 작은 부품 — 여러 화면이 같이 쓴다. */

/** 구획 제목 — 본문보다 한 단계 큰 굵은 글씨. */
export function MinimalLabel({
  id,
  children,
  className,
}: {
  id?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h2 id={id} className={cn("text-[15px] font-semibold text-ink", className)}>
      {children}
    </h2>
  );
}

/**
 * 대시보드 구획 이름 — 작은 대문자 명조, 넓은 자간(노트의 색인 같은).
 * 영문 한두 단어로 쓴다(MEMORY, WORD BOOKS …).
 */
export function IndexLabel({
  id,
  children,
  className,
}: {
  id?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h2
      id={id}
      className={cn(
        "font-display text-[13px] font-medium uppercase tracking-[0.2em] text-ink/70",
        className,
      )}
    >
      {children}
    </h2>
  );
}
