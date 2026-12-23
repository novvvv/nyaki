import { WebHome } from "@/components/web-home";

/**
 * 대시보드 — 로그인한 사람의 첫 화면(오늘 복습 · 고른 그래프).
 * 소개 페이지(/)와 나눴다. 로그인해야 보이는 화면이라 AuthGate가 지킨다.
 */
export default function DashboardPage() {
  return <WebHome />;
}
