import type { MetadataRoute } from "next";

/**
 * 화면 스킨(미니멀 · 냐키)마다 다른 아이콘 — 탭의 파비콘, 홈 화면에 설치하는 앱 아이콘.
 * 그림은 모두 하얀 고양이 냐키다. 미니멀은 먹색, 냐키는 분홍.
 *
 * - 파비콘(SVG)은 다크 모드(prefers-color-scheme)를 스스로 따른다 — 미니멀은 어두운 탭에서
 *   타일 없이 흰 고양이만, 냐키는 짙은 장밋빛 타일. SVG를 못 읽는 브라우저는 /favicon.ico(미니멀).
 * - 링크는 SkinIcons(components/skin-icons.tsx)가 리액트로 그린다 — 서버는 기본(미니멀) 값,
 *   냐키 스킨이면 화면이 뜬 뒤 바뀐다. 설치하는 순간의 manifest · 아이콘이 홈 화면에 남는다.
 *
 * 서버(manifest)와 브라우저가 함께 읽어서 "use client"가 없다.
 */
type Skin = "minimal" | "nyaki";

export const SKIN_ICONS: Record<
  Skin,
  { favicon: string; apple: string; manifest: string }
> = {
  minimal: {
    favicon: "/icons/favicon-minimal.svg",
    apple: "/icons/minimal/apple-touch-icon.png",
    manifest: "/manifest.webmanifest",
  },
  nyaki: {
    favicon: "/icons/favicon-nyaki.svg",
    apple: "/icons/nyaki/apple-touch-icon.png",
    manifest: "/manifest-nyaki.webmanifest",
  },
};

/**
 * 홈 화면에 설치하는 앱 정보. 웹과 같은 화면 · 같은 계정을 그대로 쓴다 —
 * 앱을 따로 만들지 않고 이 사이트를 설치한다. 스킨마다 아이콘만 다르다.
 */
export function appManifest(skin: Skin): MetadataRoute.Manifest {
  const dir = `/icons/${skin}`;
  return {
    id: "/",
    name: "Nyaki — 일본어 단어장",
    short_name: "Nyaki",
    description: "내 단어를 담아 두면 잊을 때쯤 다시 묻는 일본어 단어장",
    lang: "ko",
    start_url: "/today",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // 앱을 열 때 잠깐 보이는 바탕 · 상태 표시줄 색 — 화면 바탕(종이)과 같게.
    background_color: "#f7f6f2",
    theme_color: "#f7f6f2",
    icons: [
      { src: `${dir}/icon-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${dir}/icon-512.png`, sizes: "512x512", type: "image/png" },
      {
        src: `${dir}/icon-maskable-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
