"use client";

import { usePathname } from "next/navigation";

import { AppTopBar } from "./app-top-bar";
import { AuthProvider } from "./auth-provider";
import { AuthGate } from "./auth-gate";
import { Footer } from "./footer";
import { NyakiChat } from "./nyaki-chat";
import { SiteHeader } from "./site-header";
import { SkinIcons } from "./skin-icons";
import { isMarketingPath, MarketingFooter, MarketingHeader } from "./marketing";
import { MinimalFooter, MinimalMasthead } from "./minimal-frame";
import { useServiceWorker } from "@/lib/pwa";
import { useSiteSkin } from "@/lib/site-skin";
import { cn } from "@/lib/utils";
import { VocabProvider } from "@/lib/vocab-store";

export function AppProviders({ children }: { children: React.ReactNode }) {
  useServiceWorker();
  // 화면 스킨 — 미니멀은 머리말 · 푸터부터 다르다(가운데 로고 · 한 줄 메뉴).
  const skin = useSiteSkin();
  // 소개 쪽(/ · 요금제 · 맥 앱 · 다운로드)은 스킨과 상관없이 소개용 머리말 · 바닥글과 모양(.mk)을 쓴다.
  const pathname = usePathname();
  const marketing = isMarketingPath(pathname);
  // 휴대폰 냐키(/app)는 맥 채팅 창처럼 화면 가득 — 사이트 머리말 · 바닥글 · 떠 있는 채팅 단추 없이.
  const bare = pathname === "/app";

  return (
    <AuthProvider>
      {/* 파비콘 · 홈 화면 앱 아이콘 — 고른 스킨 것으로(리액트가 head로 올린다). */}
      <SkinIcons />
      <VocabProvider>
        {/* 휴대폰(설치한 앱 · 좁은 브라우저)에는 아래 탭 바가 없다 — 냐키 채팅(/app)이 첫 화면이고
            다른 화면은 위 바(AppTopBar)의 ‹로 채팅에 돌아간다. 웹 머리말 · 바닥글은 휴대폰에서
            감춘다(소개 쪽은 그대로). app-shell · web-only · app-only · phone-only — globals.css. */}
        {bare ? (
          <AuthGate>{children}</AuthGate>
        ) : (
          <div
            className={cn(
              "app-shell flex min-h-screen flex-col",
              marketing && "mk",
            )}
          >
            {marketing ? (
              <MarketingHeader />
            ) : skin === "minimal" ? (
              <MinimalMasthead />
            ) : (
              <SiteHeader />
            )}
            <AppTopBar />

            <div className="min-h-[calc(100vh-4rem)] flex-1 app:min-h-0">
              <AuthGate>{children}</AuthGate>
            </div>
            <div className={cn("web-only", !marketing && "max-md:hidden")}>
              {marketing ? (
                <MarketingFooter />
              ) : skin === "minimal" ? (
                <MinimalFooter />
              ) : (
                <Footer />
              )}
            </div>
          </div>
        )}
        {/* 오른쪽 아래 냐키에게 물어보기(넓은 화면 웹만 — 휴대폰은 냐키 채팅(/app)이 그 자리다). */}
        {bare ? null : <NyakiChat />}
      </VocabProvider>
    </AuthProvider>
  );
}
