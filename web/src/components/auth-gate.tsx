"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useAuth } from "@/components/auth-provider";
import { useNyakiImage } from "@/lib/nyaki-skin";
import { useSiteSkin } from "@/lib/site-skin";
// import { PricingSection } from "@/components/pricing-section"; // 플랜 섹션 일단 주석처리

function LandingScreen({
  message,
  children,
}: {
  message?: string;
  children?: React.ReactNode;
}) {
  const nyaki = useNyakiImage();
  // 미니멀 스킨은 그림을 조금 크게, 글씨는 작고 옅게(냐키 스킨은 그림을 줄이고 글씨를 또렷하게).
  const minimal = useSiteSkin() === "minimal";
  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-6 py-16 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={nyaki("normal")}
        alt="Nyaki"
        width={1792}
        height={2400}
        className={
          minimal
            ? "block h-auto w-[min(320px,72vw)]"
            : "block h-auto w-[min(260px,62vw)]"
        }
      />

      {message ? (
        <p
          className={
            minimal
              ? "mt-8 text-sm text-ink/40"
              : "mt-8 text-[15px] text-ink/55"
          }
        >
          {message}
        </p>
      ) : null}
      {children ? <div className="mt-8">{children}</div> : null}

      {/* <PricingSection /> 플랜 섹션 일단 주석처리 */}
    </main>
  );
}

export function isPublicPath(pathname: string): boolean {
  // 메인은 소개(랜딩)라 누구나 본다. 무엇인지 알아야 가입한다.
  if (pathname === "/") return true;
  // 약관 · 방침은 가입 전에 읽을 수 있어야 한다.
  if (pathname === "/terms" || pathname === "/privacy") return true;
  // 요금제는 가입 전에 보고 고른다. 맥 앱 소개 · 쓰는 법, 앱 설치 안내도 내려받기 전에 본다.
  if (
    pathname === "/pricing" ||
    pathname === "/mac" ||
    pathname === "/download"
  )
    return true;
  return pathname === "/downloads" || /^\/downloads\/[^/]+$/.test(pathname);
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { ready, user, configured } = useAuth();
  const pathname = usePathname();
  // 미니멀 스킨은 로그인을 작은 글자 하나로 둔다(냐키 스킨은 먹 알약 단추).
  const minimal = useSiteSkin() === "minimal";

  // 로그인 화면은 문 안쪽이 아니다 — 여기서 막으면 로그인하러 갈 수가 없다.
  if (pathname === "/login") return <>{children}</>;
  // 단어 다운로드 목록과 묶음 상세는 누구나 본다. 가입 전에 무엇이 있는지
  // 둘러볼 수 있어야 한다. 담기 화면(/downloads/[id]/save)은 내 단어장을
  // 건드리니 여전히 로그인이 필요하다.
  if (isPublicPath(pathname)) return <>{children}</>;

  if (!ready) {
    return <LandingScreen message="로그인 상태를 확인하고 있습니다." />;
  }

  if (!configured) {
    return (
      <LandingScreen message="NEXT_PUBLIC_FIREBASE_* 환경 변수를 설정해 주세요." />
    );
  }

  if (!user) {
    return (
      <LandingScreen>
        {/* 팝업을 바로 띄우지 않는다 — 로그인 화면에 이메일 가입도 있다. */}
        {/* 주소의 ?뒤도 같이 넘긴다 — 맥 앱 로그인(/desktop-login?port=…)처럼 그 값이
            있어야 하는 화면이 있다. 이 갈래는 로그인 확인이 끝난 뒤(브라우저)에만 그린다. */}
        <Link
          href={`/login?next=${encodeURIComponent(pathname + window.location.search)}`}
          className={
            minimal
              ? "text-sm text-ink/40 transition hover:text-ink/70"
              : "inline-flex h-11 items-center rounded-full bg-ink px-6 text-[15px] font-medium text-cream transition-[background-color,transform] hover:bg-ink/85 active:scale-[0.98]"
          }
        >
          {minimal ? "로그인" : "로그인하고 이어서 보기"}
        </Link>
      </LandingScreen>
    );
  }

  return <>{children}</>;
}
