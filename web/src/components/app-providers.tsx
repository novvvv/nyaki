"use client";

import { AppTopBar } from "./app-top-bar";
import { AuthProvider } from "./auth-provider";
import { AuthGate } from "./auth-gate";
import { Footer } from "./footer";
import { MobileTabBar } from "./mobile-tab-bar";
import { NyakiChat } from "./nyaki-chat";
import { SiteHeader } from "./site-header";
import { SkinIcons } from "./skin-icons";
import { MinimalFooter, MinimalMasthead } from "./minimal-frame";
import { useServiceWorker } from "@/lib/pwa";
import { useSiteSkin } from "@/lib/site-skin";
import { VocabProvider } from "@/lib/vocab-store";

export function AppProviders({ children }: { children: React.ReactNode }) {
  useServiceWorker();
  // 화면 스킨 — 미니멀은 머리말 · 푸터부터 다르다(가운데 로고 · 한 줄 메뉴).
  const skin = useSiteSkin();

  return (
    <AuthProvider>
      {/* 파비콘 · 홈 화면 앱 아이콘 — 고른 스킨 것으로(리액트가 head로 올린다). */}
      <SkinIcons />
      <VocabProvider>
        {/* 폰 크기에서는 아래 탭 바만큼 띄운다 — 마지막 줄이 가려지지 않게.
            app-shell · web-only · app-only — 앱 모드의 틀(globals.css). */}
        <div className="app-shell flex min-h-screen flex-col pb-[calc(3.75rem+env(safe-area-inset-bottom))] md:pb-0">
          {skin === "minimal" ? <MinimalMasthead /> : <SiteHeader />}
          <AppTopBar />

          <div className="min-h-[calc(100vh-4rem)] flex-1 app:min-h-0">
            <AuthGate>{children}</AuthGate>
          </div>
          <div className="web-only">
            {skin === "minimal" ? <MinimalFooter /> : <Footer />}
          </div>
        </div>
        <MobileTabBar />
        {/* 오른쪽 아래 냐키에게 물어보기(웹만, 카드 넘기는 화면에서는 숨김). */}
        <NyakiChat />
      </VocabProvider>
    </AuthProvider>
  );
}
