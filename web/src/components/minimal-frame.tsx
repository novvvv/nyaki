"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { useAuth } from "@/components/auth-provider";
import { isActive } from "@/components/site-header";
import { useInstallState } from "@/lib/pwa";
import { saveTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** 미니멀 머리말의 메뉴 — 짧은 이름으로. 주소는 냐키 스킨의 메뉴와 같다. */
const NAV = [
  { href: "/word-books", label: "단어장" },
  { href: "/review", label: "테스트" },
  { href: "/word-books/overview", label: "통계" },
  { href: "/shop", label: "상점" },
  { href: "/my", label: "설정" },
] as const;

const FOOTER_LINKS = [
  { href: "/pricing", label: "요금제" },
  { href: "/download", label: "앱 다운로드" },
  { href: "/mac", label: "맥 앱" },
  { href: "/terms", label: "이용약관" },
  { href: "/privacy", label: "개인정보처리방침" },
] as const;

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "whitespace-nowrap underline-offset-[6px] transition-colors",
        active
          ? "text-ink underline decoration-1"
          : "text-ink/55 hover:text-ink",
      )}
    >
      {children}
    </Link>
  );
}

function Account({ pathname }: { pathname: string }) {
  const { user, signOutUser } = useAuth();
  if (!user) {
    const next = pathname.startsWith("/login") ? "/" : pathname;
    return (
      <NavLink
        href={`/login?next=${encodeURIComponent(next)}`}
        active={pathname.startsWith("/login")}
      >
        로그인
      </NavLink>
    );
  }
  return (
    <button
      type="button"
      onClick={() => void signOutUser()}
      className="whitespace-nowrap text-ink/55 transition-colors hover:text-ink"
    >
      로그아웃
    </button>
  );
}

/**
 * 앱 다운로드 — 이 화면을 홈 화면 · 컴퓨터에 앱으로 설치하는 방법(/download).
 * 이미 앱으로 열었거나 아직 모를 때(그리기 전)는 감춘다.
 */
function InstallLink() {
  const state = useInstallState();
  if (state === "installed" || state === "unknown") return null;
  return (
    <NavLink href="/download" active={false}>
      앱 다운로드
    </NavLink>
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

/**
 * 라이트 · 다크 전환 — 메뉴 끝의 글자 하나. 지금이 라이트면 "다크", 다크면 "라이트".
 * 고른 값은 마이페이지의 테마와 같은 곳에 남는다(lib/theme.ts).
 */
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
      className="whitespace-nowrap text-ink/55 transition-colors hover:text-ink"
    >
      {dark ? "라이트" : "다크"}
    </button>
  );
}

/**
 * 미니멀 머리말 — 가운데 큰 NYAKI, 그 아래 작은 글씨로 메뉴 · 계정 · 다크 전환 한 줄.
 * 선 없이 여백으로 본문과 나눈다. 위에 붙지 않는다(노트 표지처럼 맨 위에만 있다).
 * 휴대폰 크기에서는 감춘다 — 위 바(AppTopBar)가 대신한다.
 */
export function MinimalMasthead() {
  const pathname = usePathname();
  const { user } = useAuth();
  const current = NAV.find((item) => isActive(pathname, item.href));
  return (
    <header className="web-only bg-cream max-md:hidden">
      {/* 공부 노트의 표지 — 가운데 이름, 그 아래 메뉴 한 줄. */}
      <div className="mx-auto max-w-5xl px-6">
        <div className="flex flex-col items-center gap-5 pb-2 pt-12">
          {/* 로그인했으면 대시보드로 — 소개 페이지(/)는 로그인 전 사람을 위한 곳이다. */}
          <Link
            href={user ? "/dashboard" : "/"}
            aria-label="Nyaki 홈"
            className="font-display text-[60px] font-medium leading-none tracking-[0.04em] text-ink"
          >
            NYAKI
          </Link>
          <nav
            aria-label="주 메뉴"
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[13px]"
          >
            {NAV.map((item) => (
              <NavLink
                key={item.href}
                href={item.href}
                active={current?.href === item.href}
              >
                {item.label}
              </NavLink>
            ))}
            <span aria-hidden className="h-3.5 w-px bg-taupe" />
            <InstallLink />
            <Account pathname={pathname} />
            <ThemeToggle />
          </nav>
        </div>
      </div>
    </header>
  );
}

/** 미니멀 푸터 — 한 줄. 로고 · 링크 · 연도. */
export function MinimalFooter() {
  return (
    <footer className="mx-auto max-w-5xl px-6">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-taupe py-6 text-xs text-ink/55">
        <span className="font-display text-sm font-medium tracking-[0.06em] text-ink">
          NYAKI
        </span>
        <nav aria-label="바닥 메뉴" className="flex flex-wrap gap-x-4 gap-y-1">
          {FOOTER_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="transition-colors hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
          <a
            href="https://blog.naver.com/doidev"
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-ink"
          >
            블로그
          </a>
        </nav>
        <span className="ml-auto">© {new Date().getFullYear()}</span>
      </div>
    </footer>
  );
}
