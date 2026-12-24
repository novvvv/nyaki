"use client";

import { usePathname } from "next/navigation";

import { AppTopBar } from "./app-top-bar";
import { AuthProvider } from "./auth-provider";
import { AuthGate } from "./auth-gate";
import { Footer } from "./footer";
import { MobileTabBar } from "./mobile-tab-bar";
import { NyakiChat } from "./nyaki-chat";
import { SiteHeader } from "./site-header";
import { SkinIcons } from "./skin-icons";
import { isMarketingPath, MarketingFooter, MarketingHeader } from "./marketing";
import { useServiceWorker } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import { VocabProvider } from "@/lib/vocab-store";

export function AppProviders({ children }: { children: React.ReactNode }) {
  useServiceWorker();
  // 소개 쪽(/ · 요금제 · 맥 앱 · 다운로드)은 소개용 머리말 · 바닥글과 모양(.mk)을 쓴다.
  // 나머지(로그인한 뒤의 화면)는 같은 색 · 글꼴의 앱 머리말 · 바닥글.
  const marketing = isMarketingPath(usePathname());

  return (
    <AuthProvider>
      {/* 파비콘 · 홈 화면 앱 아이콘(리액트가 head로 올린다). */}
      <SkinIcons />
      <VocabProvider>
        {/* 폰 크기에서는 아래 탭 바만큼 띄운다 — 마지막 줄이 가려지지 않게. 소개 쪽은
            탭 바가 없다. app-shell · web-only · app-only — 앱 모드의 틀(globals.css). */}
        <div
          className={cn(
            "app-shell flex min-h-screen flex-col",
            marketing
              ? "mk"
              : "pb-[calc(3.75rem+env(safe-area-inset-bottom))] md:pb-0",
          )}
        >
          {marketing ? <MarketingHeader /> : <SiteHeader />}
          <AppTopBar />

          <div className="min-h-[calc(100vh-4rem)] flex-1 app:min-h-0">
            <AuthGate>{children}</AuthGate>
          </div>
          <div className="web-only">
            {marketing ? <MarketingFooter /> : <Footer />}
          </div>
        </div>
        <MobileTabBar />
        {/* 오른쪽 아래 냐키에게 물어보기(웹만, 카드 넘기는 화면에서는 숨김). */}
        <NyakiChat />
      </VocabProvider>
    </AuthProvider>
  );
}
