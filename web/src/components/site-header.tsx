"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useAuth } from "@/components/auth-provider";
import { cn } from "@/lib/utils";

export const navItems = [
  { href: "/word-books", label: "내 단어장" },
  { href: "/review", label: "테스트" },
  { href: "/word-books/overview", label: "전체 통계" },
  { href: "/shop", label: "상점" },
  { href: "/my", label: "마이페이지" },
] as const;

export function isActive(pathname: string, href: string) {
  if (href === "/word-books") {
    return pathname === href || /^\/word-books\/(?!overview)/.test(pathname);
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function AccountArea({ pathname }: { pathname: string }) {
  const { user, signOutUser } = useAuth();

  if (!user) {
    // 여기서 곧바로 Google 팝업을 띄우면 이메일 로그인·회원가입으로 갈 길이 없다.
    // 로그인 화면으로 보내고, 끝나면 보던 자리로 되돌린다.
    const next = pathname.startsWith("/login") ? "/" : pathname;
    return (
      <Link
        href={`/login?next=${encodeURIComponent(next)}`}
        className="text-sm text-ink/60 transition-colors hover:text-ink"
      >
        로그인
      </Link>
    );
  }

  return (
    <>
      <span className="hidden max-w-[180px] truncate text-sm text-ink/60 lg:block">
        {user.displayName ?? user.email}
      </span>
      <button
        type="button"
        onClick={() => void signOutUser()}
        className="text-sm text-ink/60 transition-colors hover:text-ink"
      >
        로그아웃
      </button>
    </>
  );
}

/**
 * 브라우저 머리말 — 한 줄. 왼쪽 로고, 이어서 메뉴, 오른쪽 계정.
 * 지금 있는 메뉴는 글자색과 옅은 바탕으로만 표시한다(검은 칠은 화면의 주요 버튼 몫).
 * 폰 크기에서는 메뉴를 숨기고 아래 탭 바(MobileTabBar)가 대신한다 — 앱처럼.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const { user } = useAuth();
  const current = navItems.find((item) => isActive(pathname, item.href));

  return (
    <header className="web-only sticky top-0 z-20 border-b border-ink/10 bg-cream">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-6">
        {/* 로그인했으면 대시보드로 — 소개 페이지(/)는 로그인 전 사람을 위한 곳이다. */}
        <Link
          href={user ? "/dashboard" : "/"}
          aria-label="Nyaki 홈"
          className="shrink-0 text-base font-medium text-ink"
        >
          /ᐠ. ᴗ.ᐟ\
        </Link>

        <nav
          aria-label="주 메뉴"
          className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto md:flex"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={current?.href === item.href ? "page" : undefined}
              className={cn(
                "whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors",
                current?.href === item.href
                  ? "bg-subtle font-medium text-ink"
                  : "text-ink/60 hover:text-ink",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-4">
          <AccountArea pathname={pathname} />
        </div>
      </div>
    </header>
  );
}
