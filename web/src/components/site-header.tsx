"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { useAuth } from "@/components/auth-provider";
import { CatHead } from "@/components/nyaki-face";
import { useInstallState } from "@/lib/pwa";
import { saveTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** 주 메뉴 — 넓은 화면 머리말. 휴대폰은 냐키 채팅(/app)이 첫 화면이라 이 메뉴가 없다. */
export const navItems = [
  { href: "/word-books", label: "단어장" },
  { href: "/review", label: "테스트" },
  { href: "/word-books/overview", label: "통계" },
  { href: "/shop", label: "상점" },
  { href: "/my", label: "마이페이지" },
] as const;

export function isActive(pathname: string, href: string) {
  if (href === "/word-books") {
    return pathname === href || /^\/word-books\/(?!overview)/.test(pathname);
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** 로고 — 냐키 머리 + 이름. 소개 페이지 머리말과 같은 모양이다. */
export function AppLogo({
  href,
  small = false,
}: {
  href: string;
  small?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-label="냐키 처음으로"
      className="flex shrink-0 items-center gap-2"
    >
      <CatHead
        className={cn("text-ink", small ? "size-6" : "size-8")}
        eyeClass="fill-cream stroke-cream"
      />
      <span
        className={cn(
          "font-display pt-0.5 leading-none text-ink",
          small ? "text-[18px]" : "text-[23px]",
        )}
      >
        냐키
      </span>
    </Link>
  );
}

/** <html class="dark">를 지켜본다 — 마이페이지에서 바꿔도, 시스템 설정이 바뀌어도 따라간다. */
function subscribeDark(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

/** 라이트 · 다크 전환 — 해 · 달 그림 단추. 고른 값은 마이페이지의 테마와 같은 곳에 남는다. */
function ThemeToggle() {
  const dark = useSyncExternalStore(
    subscribeDark,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
  return (
    <button
      type="button"
      onClick={() => saveTheme(dark ? "light" : "dark")}
      aria-label={dark ? "라이트 모드로" : "다크 모드로"}
      title={dark ? "라이트 모드로" : "다크 모드로"}
      className="grid size-10 place-items-center rounded-full text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className="size-[19px]"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 3v1.6M12 19.4V21M3 12h1.6M19.4 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1" />
          </>
        ) : (
          <path d="M19.5 14.6A7.6 7.6 0 0 1 9.4 4.5a7.6 7.6 0 1 0 10.1 10.1Z" />
        )}
      </svg>
    </button>
  );
}

/**
 * 앱 다운로드 — 아직 앱으로 설치하지 않았을 때만 보인다. 넓은 화면은 글자까지, 폰은 그림만.
 * 누르면 기기별 설치 방법(/download)으로 간다.
 */
function InstallLink() {
  const state = useInstallState();
  if (state === "installed" || state === "unknown") return null;
  return (
    <Link
      href="/download"
      aria-label="앱 다운로드"
      className="inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-[14px] text-ink/55 transition-colors hover:bg-ink/5 hover:text-ink lg:px-3.5"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className="size-[18px]"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" />
      </svg>
      <span className="hidden lg:inline">앱 다운로드</span>
    </Link>
  );
}

function Account({ pathname }: { pathname: string }) {
  const { user, signOutUser } = useAuth();
  if (!user) {
    // 여기서 곧바로 Google 팝업을 띄우면 이메일 로그인·회원가입으로 갈 길이 없다.
    // 로그인 화면으로 보내고, 끝나면 보던 자리로 되돌린다.
    if (pathname.startsWith("/login")) return null;
    return (
      <Link
        href={`/login?next=${encodeURIComponent(pathname)}`}
        className="inline-flex h-10 items-center rounded-full bg-ink px-4 text-[14px] font-medium text-cream transition-colors hover:bg-ink/85"
      >
        로그인
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={() => void signOutUser()}
      className="hidden h-10 items-center rounded-full px-3.5 text-[14px] text-ink/55 transition-colors hover:bg-ink/5 hover:text-ink sm:inline-flex"
    >
      로그아웃
    </button>
  );
}

/**
 * 머리말(로그인한 뒤의 화면) — 소개 페이지 머리말과 같은 모양. 왼쪽 로고, 이어서 메뉴,
 * 오른쪽 앱 다운로드 · 다크 전환 · 계정. 위에 붙어 있고 뒤가 살짝 비친다.
 * 휴대폰 크기에서는 감춘다 — 냐키 채팅(/app)이 첫 화면이고, 다른 화면은 위 바(AppTopBar)의
 * ‹로 채팅에 돌아간다.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const { user } = useAuth();
  const current = navItems.find((item) => isActive(pathname, item.href));

  return (
    <header className="web-only sticky top-0 z-30 border-b border-ink/10 bg-cream/85 backdrop-blur-md max-md:hidden">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-6">
        {/* 로그인했으면 대시보드로 — 소개 페이지(/)는 로그인 전 사람을 위한 곳이다. */}
        <AppLogo href={user ? "/dashboard" : "/"} />

        <nav
          aria-label="주 메뉴"
          className="hidden min-w-0 items-center text-[15px] md:flex"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={current?.href === item.href ? "page" : undefined}
              className={cn(
                "whitespace-nowrap rounded-full px-3.5 py-2 transition-colors",
                current?.href === item.href
                  ? "bg-ink/[0.06] text-ink"
                  : "text-ink/55 hover:text-ink",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1">
          <InstallLink />
          <ThemeToggle />
          <Account pathname={pathname} />
        </div>
      </div>
    </header>
  );
}
