"use client";

import { useSyncExternalStore } from "react";

/**
 * 화면 스킨 — 브라우저 화면 전체의 생김새. 마이페이지에서 고르고, 이 기기
 * (localStorage)에만 남는다. 앱 모드는 스킨과 상관없이 지금 모양 그대로다.
 *
 * - minimal(기본): 노트 앱처럼 — 흰 종이, 가는 회색 선, 작은 모서리, 캐릭터 그림 없음
 * - nyaki: 냐키 — 먹색 테두리 카드 · 분홍 그림자 · 고양이 귀 · 캐릭터 그림
 *
 * 그리기 전에 layout.tsx가 SITE_SKIN_SCRIPT로 <html data-skin>을 단다 — 색 · 모서리 ·
 * 그림 숨김은 globals.css가 이 값으로 바꾼다. 배치가 다른 화면은 useSiteSkin()을 본다.
 * 규칙이 두 군데 있다. 하나를 고치면 다른 하나도 고친다.
 */
export type SiteSkin = "minimal" | "nyaki";

export const SITE_SKINS: readonly { value: SiteSkin; label: string }[] = [
  { value: "minimal", label: "미니멀" },
  { value: "nyaki", label: "냐키" },
];

export const DEFAULT_SITE_SKIN: SiteSkin = "minimal";

const KEY = "nyaki.site-skin";
/** 같은 탭 안에서 바꿨을 때 알리는 이벤트 — storage 이벤트는 다른 탭에만 간다. */
const EVENT = "nyaki-site-skin-change";

function isSiteSkin(value: unknown): value is SiteSkin {
  return SITE_SKINS.some((skin) => skin.value === value);
}

function read(): SiteSkin {
  try {
    const value = window.localStorage.getItem(KEY);
    return isSiteSkin(value) ? value : DEFAULT_SITE_SKIN;
  } catch {
    return DEFAULT_SITE_SKIN;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** 고른 스킨을 저장하고 바로 칠한다. */
export function setSiteSkin(skin: SiteSkin) {
  try {
    window.localStorage.setItem(KEY, skin);
  } catch {
    // 저장이 막힌 브라우저 — 이 화면에서만 바뀐다.
  }
  document.documentElement.dataset.skin = skin;
  window.dispatchEvent(new Event(EVENT));
}

/** 지금 고른 화면 스킨. 서버에서 그릴 때는 기본(미니멀)이다. */
export function useSiteSkin(): SiteSkin {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_SITE_SKIN);
}

/** 그리기 전에 <html data-skin>을 단다. 위 read()와 같은 규칙이다. */
export const SITE_SKIN_SCRIPT = `(function(){var s=${JSON.stringify(DEFAULT_SITE_SKIN)};try{var v=localStorage.getItem(${JSON.stringify(KEY)});if(${JSON.stringify(SITE_SKINS.map((skin) => skin.value))}.indexOf(v)>=0)s=v}catch(e){}document.documentElement.dataset.skin=s})()`;
