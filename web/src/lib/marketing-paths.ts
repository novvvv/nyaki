/**
 * 소개 쪽 주소 — 소개용 머리말 · 바닥글과 모양(.mk)을 쓰고, 폰의 아래 탭 바가 없다.
 * 화면 틀(app-providers) · 탭 바 · 냐키 채팅 단추가 같이 본다.
 */
export const MARKETING_PATHS = ["/", "/pricing", "/mac", "/download"] as const;

export function isMarketingPath(pathname: string | null): boolean {
  return (MARKETING_PATHS as readonly string[]).includes(pathname ?? "");
}
