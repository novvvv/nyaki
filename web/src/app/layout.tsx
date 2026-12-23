import type { Metadata, Viewport } from "next";
import {
  Cormorant_Garamond,
  Inter,
  Jua,
  Noto_Sans_KR,
  Noto_Serif_KR,
} from "next/font/google";
import localFont from "next/font/local";

import { AppProviders } from "@/components/app-providers";
import { APP_MODE_SCRIPT } from "@/lib/app-mode";
import { NYAKI_SKIN_SCRIPT } from "@/lib/nyaki-skin";
import { DEFAULT_SITE_SKIN, SITE_SKIN_SCRIPT } from "@/lib/site-skin";
import { THEME_SCRIPT } from "@/lib/theme";

import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// 한글 본문 — Inter에는 한글이 없어서, 없으면 한글이 기기 기본 글꼴로 나온다.
// 라틴 글자와 숫자는 Inter가 먼저 맡는다. 한중일 글꼴은 글자 범위별로 잘게
// 나뉘어 있어 미리 받지 않는다(필요한 조각만 받는다).
const notoSansKr = Noto_Sans_KR({
  variable: "--font-noto-sans-kr",
  preload: false,
});

// 픽셀 폰트. 한자·한글이 없어서 본문에는 못 쓴다 — 가나 장식 문구 전용.
// 출처와 라이선스는 fonts/README.md
const donguri = localFont({
  src: "./fonts/x10y12pxDonguriDuel.ttf",
  variable: "--font-donguri",
  display: "swap",
});

// 명조 — 브라우저 화면의 큰 제목 · 테스트 카드의 단어, 노트 스킨의 본문. 한글·한자·가나가 모두 있다.
// 한중일 글꼴은 글자 범위별로 잘게 나뉘어 있어 미리 받을 수 없고, 노트 스킨을
// 켠 사람만 쓰므로 그럴 필요도 없다.
const notoSerifKr = Noto_Serif_KR({
  variable: "--font-noto-serif-kr",
  preload: false,
});

// 미니멀 스킨의 제목 글꼴 — 로고 · 큰 숫자 · 영문 소제목. 라틴 글자만 있어서
// 한글은 뒤에 이어 둔 Noto Serif KR이 맡는다.
const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

// 소개 쪽(/, /pricing, /mac)의 제목 글꼴 — 둥글고 순한 고딕. 한글은 글자 범위별 조각이라
// 미리 받지 않는다(필요한 조각만 받는다).
const jua = Jua({
  variable: "--font-jua",
  weight: "400",
  preload: false,
  display: "swap",
});

const TITLE = "Nyaki — 단어장";

export const metadata: Metadata = {
  // 공유 이미지 같은 상대 경로를 이 주소 기준으로 바꾼다. 카톡 등은 절대 주소만 읽는다.
  metadataBase: new URL("https://nyaki.kr"),
  title: TITLE,
  // 링크를 공유하면 냐키가 보인다. 캐릭터 그림은 배경이 투명해 메신저에
  // 따라 검게 나와서, 흰 배경에 얹은 1200×630(og.png)을 따로 둔다.
  openGraph: {
    title: TITLE,
    siteName: "Nyaki",
    url: "/",
    type: "website",
    locale: "ko_KR",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Nyaki" }],
  },
  // 홈 화면에 설치했을 때 — 아이폰은 manifest 대신 이 값을 읽는다.
  applicationName: "Nyaki",
  appleWebApp: { capable: true, title: "Nyaki", statusBarStyle: "default" },
  // 파비콘 · 앱 아이콘은 하얀 고양이 냐키. SVG 파비콘 · 애플 아이콘 · manifest는 스킨마다
  // 달라서 SkinIcons(components/skin-icons.tsx)가 그리고, 여기에는 SVG를 못 읽는 브라우저용
  // ico만 둔다. sizes를 32x32로 — "any"면 크롬이 SVG 대신 ico를 고른다.
  icons: { icon: [{ url: "/favicon.ico", sizes: "32x32" }] },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    images: ["/og.png"],
  },
};

// viewportFit cover — 설치한 앱에서 아래 탭 바가 홈 표시줄 위까지 닿게(safe-area).
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#111111" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning — 아래 스크립트가 리액트보다 먼저 dark 클래스 · data-skin · data-nyaki-skin을
    // 달아서 서버가 만든 값과 달라진다. 의도한 차이라 경고를 끈다.
    <html
      lang="ko"
      className={`${inter.variable} ${notoSansKr.variable} ${donguri.variable} ${notoSerifKr.variable} ${cormorant.variable} ${jua.variable} h-full`}
      data-skin={DEFAULT_SITE_SKIN}
      suppressHydrationWarning
    >
      <head>
        {/* 다크 테마를 그리기 전에 단다 — 리액트가 뜬 뒤에 달면 흰 화면이 번쩍인다.
            next/script의 beforeInteractive는 그리기를 막지 않아 늦다. lib/theme.ts */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* 설치한 앱 · 폰 미리보기면 앱 화면으로 — 같은 이유로 그리기 전에. lib/app-mode.ts */}
        <script dangerouslySetInnerHTML={{ __html: APP_MODE_SCRIPT }} />
        {/* 화면 스킨(미니멀 · 냐키) — 색 · 모서리가 바뀌므로 같은 이유로 그리기 전에. lib/site-skin.ts */}
        <script dangerouslySetInnerHTML={{ __html: SITE_SKIN_SCRIPT }} />
        {/* 냐키 스킨이 고양이면 — 서버가 그린 사람 냐키가 번쩍이지 않게 그리기 전에. lib/nyaki-skin.ts */}
        <script dangerouslySetInnerHTML={{ __html: NYAKI_SKIN_SCRIPT }} />
      </head>
      <body className="min-h-full antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
