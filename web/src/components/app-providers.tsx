"use client";

import { AppTopBar } from "./app-top-bar";
import { AuthProvider } from "./auth-provider";
import { AuthGate } from "./auth-gate";
import { Footer } from "./footer";
import { MobileTabBar } from "./mobile-tab-bar";
import { SiteHeader } from "./site-header";
import { useServiceWorker } from "@/lib/pwa";
import { VocabProvider } from "@/lib/vocab-store";

export function AppProviders({ children }: { children: React.ReactNode }) {
  useServiceWorker();

  return (
    <AuthProvider>
      <VocabProvider>
        {/* 폰 크기에서는 아래 탭 바만큼 띄운다 — 마지막 줄이 가려지지 않게.
            app-shell · web-only · app-only — 앱 모드의 틀(globals.css). */}
        <div className="app-shell flex min-h-screen flex-col pb-[calc(3.75rem+env(safe-area-inset-bottom))] md:pb-0">
          <SiteHeader />
          <AppTopBar />

          <div className="min-h-[calc(100vh-4rem)] flex-1 app:min-h-0">
            <AuthGate>{children}</AuthGate>
          </div>
          <div className="web-only">
            <Footer />
          </div>
        </div>
        <MobileTabBar />
      </VocabProvider>
    </AuthProvider>
  );
}
