"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { appTabFor, isAppTabRoot } from "@/components/mobile-tab-bar";
import { AppLogo } from "@/components/site-header";
import { fetchDueCounts } from "@/lib/api-client";
import { useAppMode } from "@/lib/app-mode";
import { cn } from "@/lib/utils";

/** 오늘 복습할 카드 수. 화면을 옮길 때마다 다시 센다(서버는 COUNT만 한다). */
function useDueTotal(): number | null {
  const { user, getToken } = useAuth();
  const pathname = usePathname();
  const appMode = useAppMode();
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => {
    if (!appMode || !user) return;
    let cancelled = false;
    void (async () => {
      const token = await getToken();
      if (!token) return;
      try {
        const counts = await fetchDueCounts(token);
        if (!cancelled) setTotal(counts.total);
      } catch {
        // 숫자 하나 때문에 막지 않는다.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [appMode, user, getToken, pathname]);

  return user ? total : null;
}

/**
 * 앱 모드의 위 바 — 탭 첫 화면이면 냐키 로고, 안쪽 화면이면 뒤로 가기. 오른쪽에 오늘 복습 수
 * (남았으면 형광펜 알약).
 * 오늘 화면 · 휴대폰 냐키(/app)는 자기 머리말이 있어서 이 바를 쓰지 않는다.
 */
export function AppTopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const due = useDueTotal();

  if (pathname === "/today" || pathname === "/app" || pathname === "/login")
    return null;
  const tab = appTabFor(pathname);
  // 탭 첫 화면이 아니면(단어장 안, 단어 다운로드 등) 뒤로 갈 길을 준다.
  const nested = !isAppTabRoot(pathname);

  return (
    <header className="app-only sticky top-0 z-20 border-b border-ink/10 bg-cream/90 backdrop-blur-md">
      <div className="flex h-14 items-center gap-2 px-4">
        {nested ? (
          <button
            type="button"
            // 이 화면에서 앱을 열었으면 돌아갈 곳이 없다 — 탭 첫 화면으로.
            onClick={() =>
              window.history.length > 1
                ? router.back()
                : router.push(tab?.href ?? "/app")
            }
            aria-label="뒤로"
            className="-ml-1 grid size-9 place-items-center rounded-full text-ink transition hover:bg-subtle"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        ) : (
          <AppLogo href="/app" small />
        )}

        {/* 화면 제목은 본문 머리(PageHeader)가 크게 보여 준다 — 여기서 또 쓰지 않는다. */}
        <span className="flex-1" />

        {due !== null ? (
          <Link
            href="/review"
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-ink transition",
              due > 0
                ? "bg-highlight hover:bg-highlight/70"
                : "border border-ink/15 hover:border-ink/40",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "size-1.5 rounded-full",
                due > 0 ? "bg-ink" : "bg-ink/25",
              )}
            />
            {due > 0 ? `복습 ${due}` : "복습 끝"}
          </Link>
        ) : null}
      </div>
    </header>
  );
}
