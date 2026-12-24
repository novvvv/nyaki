"use client";

import { SKIN_ICONS } from "@/lib/skin-icons";

/**
 * 파비콘(SVG) · 애플 아이콘 · manifest 링크. 리액트가 <head>로 올린다. 화면 스킨이 하나로
 * 합쳐져서 늘 미니멀(먹색 고양이) 것이다.
 * ico(SVG를 못 읽는 브라우저용)는 layout의 metadata에 있다.
 */
export function SkinIcons() {
  const icons = SKIN_ICONS.minimal;
  return (
    <>
      <link rel="icon" href={icons.favicon} type="image/svg+xml" />
      <link rel="apple-touch-icon" href={icons.apple} />
      <link rel="manifest" href={icons.manifest} />
    </>
  );
}
