"use client";

import { useSiteSkin } from "@/lib/site-skin";
import { SKIN_ICONS } from "@/lib/skin-icons";

/**
 * 고른 화면 스킨의 파비콘(SVG) · 애플 아이콘 · manifest 링크. 리액트가 <head>로 올리고
 * 스킨이 바뀌면 주소만 바꾼다. 서버는 기본(미니멀) 값으로 그린다.
 * ico(SVG를 못 읽는 브라우저용)는 layout의 metadata에 있다.
 */
export function SkinIcons() {
  const icons = SKIN_ICONS[useSiteSkin()];
  return (
    <>
      <link rel="icon" href={icons.favicon} type="image/svg+xml" />
      <link rel="apple-touch-icon" href={icons.apple} />
      <link rel="manifest" href={icons.manifest} />
    </>
  );
}
