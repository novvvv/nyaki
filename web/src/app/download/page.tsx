import type { Metadata } from "next";

import { DownloadView } from "@/components/download-view";

export const metadata: Metadata = { title: "앱 다운로드 · Nyaki" };

/**
 * 앱 다운로드 — 냐키 웹을 폰 홈 화면 · 컴퓨터에 앱으로 설치하는 법. 내용은 DownloadView에
 * 있다(기기를 알아보고 설치 창을 띄우려면 브라우저에서 돌아야 한다).
 * 단어 팩을 받는 /downloads와는 다른 주소다.
 */
export default function DownloadPage() {
  return <DownloadView />;
}
