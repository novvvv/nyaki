/**
 * 냐키의 하루는 오전 5시에 바뀐다 — 새벽 1시에 공부해도 어제로 친다.
 * 서버(app/core/days.py)와 같은 규칙이다. 통계 날짜 · 출석 · 오늘 할 일이 모두 이 하루를 쓴다.
 */
export const DAY_START_HOUR = 5;

/**
 * "냐키의 오늘"을 로컬 날짜로 읽을 수 있는 Date. 지금에서 5시간을 뺀 시각이다 —
 * getFullYear · getMonth · getDate가 그 하루를 준다(시각은 쓰지 않는다).
 */
export function studyNow(now: Date = new Date()): Date {
  return new Date(now.getTime() - DAY_START_HOUR * 60 * 60 * 1000);
}

/** 냐키의 오늘 YYYY-MM-DD. 서버가 시차를 받아 주는 날짜와 같은 꼴이다. */
export function studyDateKey(now: Date = new Date()): string {
  const day = studyNow(now);
  const y = day.getFullYear();
  const m = String(day.getMonth() + 1).padStart(2, "0");
  const d = String(day.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * 서버가 준 다음 리셋 시각(오전 5시)을 "오늘 오전 5시" · "내일 오전 5시"로.
 * 자정과 5시 사이에는 아직 어제라 다음 리셋이 오늘이다.
 */
export function resetLabel(nextResetAt: string, now: Date = new Date()): string {
  const at = new Date(nextResetAt);
  const sameDay =
    at.getFullYear() === now.getFullYear() &&
    at.getMonth() === now.getMonth() &&
    at.getDate() === now.getDate();
  const hour = at.getHours();
  const clock = hour < 12 ? `오전 ${hour === 0 ? 12 : hour}시` : `오후 ${hour === 12 ? 12 : hour - 12}시`;
  return `${sameDay ? "오늘" : "내일"} ${clock}`;
}
