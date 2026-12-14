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

/**
 * 잠든 냐키 — 미니멀 스킨의 마스코트 그림(웅크려 자는 회색 고양이).
 * 다크 모드에서는 바탕에 묻히지 않게 가는 밝은 테두리를 두른다.
 * /nyaki/ 아래 그림이 아니라 미니멀 스킨에서 숨기지 않는다.
 */
export function SleepingNyaki({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/art/nyaki-sleep.png"
      alt=""
      width={720}
      height={492}
      draggable={false}
      className={cn(
        "h-auto select-none dark:drop-shadow-[0_0_1px_rgb(230_227_220/0.7)]",
        className,
      )}
    />
  );
}
