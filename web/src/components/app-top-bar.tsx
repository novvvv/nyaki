"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { isMarketingPath } from "@/components/marketing";
import { fetchDueCounts } from "@/lib/api-client";
import { usePhoneScreen } from "@/lib/app-mode";
import { cn } from "@/lib/utils";

/** 오늘 복습할 카드 수. 화면을 옮길 때마다 다시 센다(서버는 COUNT만 한다). */
function useDueTotal(): number | null {
  const { user, getToken } = useAuth();
  const pathname = usePathname();
  const phone = usePhoneScreen();
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => {
    if (!phone || !user) return;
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
  }, [phone, user, getToken, pathname]);

  return user ? total : null;
}

/**
 * 휴대폰의 위 바 — 휴대폰(설치한 앱 · 좁은 브라우저)에서는 냐키 채팅(/app) 하나가 첫 화면이고
 * 아래 탭 바가 없다. 다른 화면(마이페이지 · 요금제 · 단어장 등)은 채팅 설정에서 들어오고,
 * 이 바의 ‹로 채팅에 돌아간다. 오른쪽에 오늘 복습 수(남았으면 형광펜 알약).
 * 휴대폰 냐키(/app) · 로그인은 자기 머리말이 있어서 이 바를 쓰지 않는다. 소개 쪽은 휴대폰
 * 브라우저에서 소개 머리말을 그대로 쓰고, 설치한 앱에서만 이 바를 쓴다.
 */
export function AppTopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const due = useDueTotal();

  if (pathname === "/app" || pathname === "/login") return null;

  return (
    <header
      className={cn(
        "sticky top-0 z-20 border-b border-ink/10 bg-cream/90 backdrop-blur-md",
        isMarketingPath(pathname) ? "app-only" : "phone-only",
      )}
    >
      <div className="flex h-14 items-center gap-2 px-4">
        <button
          type="button"
          // 이 화면에서 앱을 열었으면 돌아갈 곳이 없다 — 냐키 채팅으로.
          onClick={() =>
            window.history.length > 1 ? router.back() : router.push("/app")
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
