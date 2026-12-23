"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { useAuth } from "@/components/auth-provider";
import { pop } from "@/components/land-motion";
import { CatHead } from "@/components/nyaki-face";
import { cn } from "@/lib/utils";

/**
 * 소개 쪽 페이지(/, /pricing, /mac)가 같이 쓰는 부품 — 머리말 · 바닥글 · 화면 틀 · 고양이 그림 · 단추.
 * 앱 화면(대시보드 · 단어장 …)과 달리 화면 스킨(미니멀 · 냐키)을 따르지 않고 한 모양이다.
 * 색 · 글꼴은 globals.css의 .mk 범위(--mk-*)와 .mk-title(Jua)에 있다.
 */

/** 소개 쪽 주소 — app-providers가 이 주소에서 앱 머리말 대신 아래 머리말을 단다. */
export const MARKETING_PATHS = ["/", "/pricing", "/mac"] as const;

export function isMarketingPath(pathname: string): boolean {
  return (MARKETING_PATHS as readonly string[]).includes(pathname);
}

const NAV = [
  { href: "/#how", label: "기능" },
  { href: "/mac", label: "맥 앱" },
  { href: "/pricing", label: "요금제" },
] as const;

const BLOG = "https://blog.naver.com/doidev";

/** 로그인하면 돌아올 곳은 대시보드 — 소개 페이지로 다시 오지 않게. */
export const START_HREF = "/login?next=%2Fdashboard";

/** 단추 — 먹색(주) · 테두리(보조). 미니멀 스킨이 모서리 토큰을 0으로 바꿔도 둥글게 숫자로 둔다. */
export function MkButton({
  href,
  children,
  variant = "primary",
  size = "md",
  className,
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "ghost";
  size?: "md" | "lg";
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background-color,border-color,transform] duration-200 active:scale-[0.98]",
        size === "lg" ? "h-[52px] px-7 text-[16px]" : "h-10 px-4 text-[14px]",
        variant === "primary"
          ? "bg-[var(--mk-ink)] text-[var(--mk-bg)] hover:bg-[var(--mk-ink-hover)]"
          : "border border-[var(--mk-line-strong)] text-[var(--mk-ink)] hover:border-[var(--mk-ink)]",
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** 로고 — 냐키 머리 + 이름. */
function Logo() {
  return (
    <Link
      href="/"
      aria-label="냐키 처음으로"
      className="flex items-center gap-2"
    >
      <CatHead
        className="size-8 text-[var(--mk-ink)]"
        eyeClass="fill-[var(--mk-bg)] stroke-[var(--mk-bg)]"
      />
      <span className="mk-title pt-0.5 text-[23px] leading-none text-[var(--mk-ink)]">
        냐키
      </span>
    </Link>
  );
}

/**
 * 소개 쪽 머리말 — 왼쪽 로고, 가운데 메뉴(기능 · 맥 앱 · 요금제 · 블로그), 오른쪽 로그인 · 시작하기.
 * 로그인했으면 "내 단어장 열기" 하나. 폰 크기에서는 메뉴를 접어 단추로 연다.
 */
export function MarketingHeader() {
  const pathname = usePathname();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  const linkClass = (href: string) =>
    cn(
      "rounded-full px-3.5 py-2 transition-colors",
      pathname === href
        ? "text-[var(--mk-ink)]"
        : "text-[var(--mk-sub)] hover:text-[var(--mk-ink)]",
    );

  return (
    <header className="web-only sticky top-0 z-30 border-b border-[var(--mk-line)] bg-[var(--mk-bg-glass)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-6">
        <Logo />
        <nav
          aria-label="소개 메뉴"
          className="hidden items-center text-[15px] md:flex"
        >
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href ? "page" : undefined}
              className={linkClass(item.href)}
            >
              {item.label}
            </Link>
          ))}
          <a
            href={BLOG}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass(BLOG)}
          >
            블로그
          </a>
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          {user ? (
            <MkButton href="/dashboard">내 단어장 열기</MkButton>
          ) : (
            <>
              <Link
                href={START_HREF}
                className="hidden rounded-full px-3.5 py-2 text-[15px] text-[var(--mk-sub)] transition-colors hover:text-[var(--mk-ink)] sm:block"
              >
                로그인
              </Link>
              <MkButton href={START_HREF}>무료로 시작하기</MkButton>
            </>
          )}
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="mk-menu"
            aria-label={open ? "메뉴 닫기" : "메뉴 열기"}
            className="ml-1 grid size-10 place-items-center rounded-full text-[var(--mk-ink)] transition-colors hover:bg-[var(--mk-chip)] md:hidden"
          >
            <svg viewBox="0 0 20 20" className="size-5" aria-hidden>
              {open ? (
                <path
                  d="M5 5l10 10M15 5L5 15"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M3.5 6.5h13M3.5 13.5h13"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              )}
            </svg>
          </button>
        </div>
      </div>

      {open ? (
        <nav
          id="mk-menu"
          aria-label="소개 메뉴"
          className="border-t border-[var(--mk-line)] px-5 pb-4 pt-2 md:hidden"
        >
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="block py-3 text-[17px] text-[var(--mk-ink)]"
            >
              {item.label}
            </Link>
          ))}
          <a
            href={BLOG}
            target="_blank"
            rel="noopener noreferrer"
            className="block py-3 text-[17px] text-[var(--mk-ink)]"
          >
            블로그
          </a>
          {user ? null : (
            <Link
              href={START_HREF}
              onClick={() => setOpen(false)}
              className="block py-3 text-[17px] text-[var(--mk-sub)]"
            >
              로그인
            </Link>
          )}
        </nav>
      ) : null}
    </header>
  );
}

/** 소개 쪽 바닥글 — 로고 · 한 줄, 링크 두 묶음, 연도. */
export function MarketingFooter() {
  const groups: { title: string; links: { href: string; label: string }[] }[] =
    [
      {
        title: "냐키",
        links: [
          { href: "/#how", label: "기능" },
          { href: "/mac", label: "맥 앱" },
          { href: "/pricing", label: "요금제" },
        ],
      },
      {
        title: "더 보기",
        links: [
          { href: BLOG, label: "블로그" },
          { href: "/terms", label: "이용약관" },
          { href: "/privacy", label: "개인정보처리방침" },
        ],
      },
    ];
  return (
    <footer className="border-t border-[var(--mk-line)]">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-6 md:grid-cols-[1fr_auto_auto] md:gap-20">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-[14px] leading-relaxed text-[var(--mk-sub)]">
            일본어 단어장과 복습, 그리고 고양이 한 마리.
          </p>
        </div>
        {groups.map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <p className="text-[13px] text-[var(--mk-faint)]">{group.title}</p>
            <ul className="mt-3 flex flex-col gap-2.5 text-[14px]">
              {group.links.map((link) => (
                <li key={link.href}>
                  {link.href.startsWith("http") ? (
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--mk-sub)] transition-colors hover:text-[var(--mk-ink)]"
                    >
                      {link.label}
                    </a>
                  ) : (
                    <Link
                      href={link.href}
                      className="text-[var(--mk-sub)] transition-colors hover:text-[var(--mk-ink)]"
                    >
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mx-auto max-w-6xl px-5 pb-10 text-[13px] text-[var(--mk-faint)] sm:px-6">
        © {new Date().getFullYear()} Nyaki
      </div>
    </footer>
  );
}

/** 브라우저 창 틀 — 점 셋 · 가운데 주소. 안에 실제 화면을 넣는다. */
export function BrowserFrame({
  url,
  children,
  className,
}: {
  url: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <figure
      className={cn(
        "mk-frame overflow-hidden rounded-[18px] border border-[var(--mk-line)] bg-[var(--mk-card)]",
        className,
      )}
    >
      <div
        aria-hidden
        className="relative flex h-9 items-center gap-1.5 border-b border-[var(--mk-line)] px-4"
      >
        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
        <span className="size-2.5 rounded-full bg-[#febc2e]" />
        <span className="size-2.5 rounded-full bg-[#28c840]" />
        <span className="absolute left-1/2 -translate-x-1/2 rounded-[6px] bg-[var(--mk-chip)] px-3 py-0.5 text-[11px] text-[var(--mk-sub)]">
          {url}
        </span>
      </div>
      {children}
    </figure>
  );
}

/** 실제 화면 한 장을 브라우저 창 틀 안에 — 그림은 예시 데이터로 찍은 진짜 화면이다. */
export function BrowserShot({
  src,
  alt,
  url,
  width,
  height,
  eager = false,
  className,
}: {
  src: string;
  alt: string;
  url: string;
  width: number;
  height: number;
  eager?: boolean;
  className?: string;
}) {
  return (
    <BrowserFrame url={url} className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className="block h-auto w-full"
      />
    </BrowserFrame>
  );
}

/** 맥 화면 한 장 — 바탕화면째 찍은 그림이라 창 틀 없이 둥근 모서리만. */
export function ScreenShot({
  src,
  alt,
  width,
  height,
  className,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
}) {
  return (
    <figure
      className={cn(
        "mk-frame overflow-hidden rounded-[18px] border border-[var(--mk-line)] bg-[var(--mk-card)]",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        className="block h-auto w-full"
      />
    </figure>
  );
}

export type CatPose =
  "normal" | "happy" | "fighting" | "loaf" | "sleep" | "wake" | "angry";

/**
 * 하얀 고양이 냐키 — 그림 파일(300×402) 아래쪽에 있는 고양이만 4:3 칸에 맞춰 보인다.
 * 냥키(사람)를 고른 사람에게도 소개 쪽에서는 냐키를 보인다(data-nyaki-keep).
 */
export function CatPic({
  pose = "normal",
  className,
}: {
  pose?: CatPose;
  className?: string;
}) {
  return (
    <span aria-hidden className={cn("relative block aspect-[4/3]", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/nyaki/cat/${pose}.svg`}
        alt=""
        width={300}
        height={402}
        data-nyaki-keep
        draggable={false}
        className="absolute max-w-none select-none"
        style={{ width: "107.14%", left: "-4.2%", top: "-52.38%" }}
      />
    </span>
  );
}

/** 냐키의 말풍선 — 꼬리는 아래(고양이 쪽). */
export function CatBubble({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "mk-bubble relative inline-block rounded-[18px] border border-[var(--mk-line-strong)] bg-[var(--mk-card)] px-4 py-2.5 text-[14px] leading-snug text-[var(--mk-ink)]",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** 섹션 머리 — 작은 꼬리표(분홍) · 큰 제목(Jua) · 한두 문장. */
export function SectionHead({
  id,
  tag,
  title,
  children,
  center = false,
  className,
}: {
  id?: string;
  tag?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  center?: boolean;
  className?: string;
}) {
  return (
    <div className={cn(center && "text-center", className)}>
      {tag ? (
        <p
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full bg-[var(--mk-pink)] px-3 py-1 text-[13px] font-medium text-[var(--mk-rose-ink)]",
          )}
        >
          {tag}
        </p>
      ) : null}
      <h2
        id={id}
        className={cn(
          "mk-title text-balance text-[34px] leading-[1.18] text-[var(--mk-ink)] sm:text-[44px]",
          tag ? "mt-4" : null,
        )}
      >
        {title}
      </h2>
      {children ? (
        <div
          className={cn(
            "mt-4 text-pretty text-[17px] leading-[1.7] text-[var(--mk-sub)]",
            center ? "mx-auto max-w-xl" : "max-w-md",
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** 짧은 사실 줄 — 앞에 분홍 동그라미 체크. */
export function FactList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="mt-6 flex flex-col gap-2.5 text-[15px] text-[var(--mk-ink)]">
      {items.map((item, index) => (
        <li key={index} className="flex items-start gap-2.5">
          <svg
            viewBox="0 0 20 20"
            aria-hidden
            className="mt-[3px] size-[18px] shrink-0"
          >
            <circle cx="10" cy="10" r="10" fill="var(--mk-pink)" />
            <path
              d="M6 10.4l2.6 2.5L14 7.6"
              fill="none"
              stroke="var(--mk-rose-ink)"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="leading-relaxed">{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** 맥 앱 채팅과 같은 모양의 미리 보기 — 말풍선이 하나씩 도착한다. 내용은 예시다. */
export function AiChat() {
  return (
    <div className="mx-auto w-full max-w-[440px] rounded-[28px] border border-[var(--mk-line)] bg-[var(--mk-chip)] p-4 sm:p-5">
      <div className="flex items-center justify-center gap-2 pb-4 text-[14px] font-medium">
        <CatHead
          className="size-6 text-[var(--mk-ink)]"
          eyeClass="fill-[var(--mk-bg)] stroke-[var(--mk-bg)]"
        />
        냐키
      </div>
      <div className="flex flex-col gap-2 text-[15px] leading-relaxed">
        <p
          className="land-pop ml-auto max-w-[85%] rounded-[20px] rounded-br-[6px] bg-[var(--mk-ink)] px-4 py-2.5 text-[var(--mk-bg)]"
          style={pop(100)}
        >
          <span lang="ja">雨が降りそうだ</span> 무슨 뜻이야?
        </p>
        <p
          className="land-pop mr-auto max-w-[85%] rounded-[20px] rounded-bl-[6px] bg-[var(--mk-card)] px-4 py-2.5"
          style={pop(700)}
        >
          비가 올 것 같다는 뜻이다냥.
        </p>
        <div
          className="land-pop mr-auto max-w-[85%] rounded-[20px] rounded-bl-[6px] bg-[var(--mk-card)] px-4 py-3"
          style={pop(1200)}
        >
          <p lang="ja" className="text-[17px] font-medium">
            雨が<span className="text-[var(--mk-rose-ink)]">降りそう</span>だ
          </p>
          <p className="text-[12px] text-[var(--mk-faint)]" lang="ja">
            あめがふりそうだ
          </p>
          <p className="mt-2 text-[var(--mk-sub)]">
            <span lang="ja">降る</span>(내리다)를 <span lang="ja">降り</span>로
            바꿔 <span lang="ja">そうだ</span>를 붙이면 &lsquo;~할 것
            같다&rsquo;가 된다냥. 하늘을 보고 하는 말이다냥.
          </p>
        </div>
        <div className="land-pop flex flex-wrap gap-1.5 pt-1" style={pop(1700)}>
          <span className="rounded-full bg-[var(--mk-ink)] px-3 py-1.5 text-[13px] text-[var(--mk-bg)]">
            단어장에 추가
          </span>
          <span className="rounded-full border border-[var(--mk-line-strong)] bg-[var(--mk-card)] px-3 py-1.5 text-[13px] text-[var(--mk-sub)]">
            원문 복사
          </span>
        </div>
      </div>
    </div>
  );
}

/** 키 모양 — ⌘ ⇧ 2. 글자 크기를 따라 커진다. */
export function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="inline-flex gap-1 align-[-0.12em]">
      {keys.map((key) => (
        <kbd
          key={key}
          className="inline-flex h-[1.55em] min-w-[1.55em] items-center justify-center rounded-[6px] border border-[var(--mk-line-strong)] bg-[var(--mk-card)] px-[0.3em] font-sans text-[0.82em] leading-none text-[var(--mk-ink)]"
          style={{ boxShadow: "0 1.5px 0 var(--mk-line-strong)" }}
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}

/** "준비 중" 꼬리표 — 분홍 알약 안에서는 tone="pink". */
export function SoonBadge({
  tone = "plain",
  className,
}: {
  tone?: "plain" | "pink";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[12px] font-normal",
        tone === "pink"
          ? "border-[color-mix(in_srgb,var(--mk-rose-ink)_35%,transparent)] text-[var(--mk-rose-ink)]"
          : "border-[var(--mk-line-strong)] text-[var(--mk-sub)]",
        className,
      )}
    >
      준비 중
    </span>
  );
}
