import Link from "next/link";

import { AppLogo } from "@/components/site-header";

const links = [
  { href: "/pricing", label: "요금제" },
  { href: "/download", label: "앱 다운로드" },
  { href: "/mac", label: "맥 앱" },
  { href: "https://blog.naver.com/doidev", label: "블로그" },
  { href: "/terms", label: "이용약관" },
  { href: "/privacy", label: "개인정보처리방침" },
] as const;

/** 바닥글(로그인한 뒤의 화면) — 한 줄. 로고 · 링크 · 연도. 소개 페이지 바닥글을 줄인 모양. */
export function Footer() {
  return (
    <footer className="border-t border-ink/10">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-4 px-5 py-8 text-[13px] text-ink/55 sm:px-6">
        <AppLogo href="/dashboard" small />
        <nav
          aria-label="바닥 메뉴"
          className="flex flex-wrap gap-x-5 gap-y-1.5"
        >
          {links.map((link) =>
            link.href.startsWith("http") ? (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-ink"
              >
                {link.label}
              </a>
            ) : (
              <Link
                key={link.href}
                href={link.href}
                className="transition-colors hover:text-ink"
              >
                {link.label}
              </Link>
            ),
          )}
        </nav>
        <span className="sm:ml-auto">© {new Date().getFullYear()} Nyaki</span>
      </div>
    </footer>
  );
}
