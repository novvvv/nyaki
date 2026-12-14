/**
 * 진행도 띠 — 브라우저의 테스트 · 연습 화면 맨 위. 굵은 띠에 먹색이 차오른다.
 * 길이는 transform으로 옮긴다(너비를 움직이지 않는다). 움직임 줄이기를 켜면 바로 바뀐다.
 */
export function ProgressBand({
  value,
  total,
  label,
}: {
  value: number;
  total: number;
  /** 읽기 프로그램이 읽는 이름 */
  label: string;
}) {
  const pct =
    total === 0 ? 0 : Math.min(100, Math.max(0, (value / total) * 100));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={value}
      className="progress-band"
    >
      <div className="progress-track h-2.5 overflow-hidden rounded-full bg-ink/10">
        <div
          className="h-full w-full rounded-full bg-ink transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(${pct - 100}%)` }}
        />
      </div>
    </div>
  );
}
