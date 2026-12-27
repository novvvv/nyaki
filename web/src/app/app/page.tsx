import type { Metadata } from "next";

import { NyakiApp } from "@/components/nyaki-app";

import "./nyaki-app.css";

export const metadata: Metadata = { title: "냐키 · Nyaki" };

/**
 * 휴대폰 냐키 — 맥 냐키 채팅을 휴대폰 화면 가득(components/nyaki-app.tsx).
 * 홈 화면에 설치한 앱의 시작 화면이다(lib/skin-icons.ts start_url). 로그인 전이면 AuthGate가
 * 로그인 안내를 대신 보인다. 사이트 머리말 · 바닥글 · 떠 있는 채팅 단추는 이 화면에서 숨는다
 * (components/app-providers.tsx).
 */
export default function NyakiAppPage() {
  return <NyakiApp />;
}
