"use client";

import { useSyncExternalStore } from "react";

/**
 * 앱 모드 — 홈 화면에 설치해서 열었거나, 메인 화면의 폰 미리보기(iframe) 안이다.
 * 이때만 <html class="app">을 달고, 웹 머리말 · 푸터 대신 앱 화면을 쓴다.
 * 넓은 화면 웹과 폰 브라우저는 그대로다.
 *
 * ?app=1 — 브라우저에서 앱 화면을 확인할 때. 이번 탭에서만 유지된다.
 * ?app=0 — 끈다.
 *
 * 그리기 전에 달아야 웹 머리말이 번쩍 보였다 사라지지 않는다 — layout.tsx가
 * <head>에서 실행한다.
 */
export const APP_MODE_SCRIPT = `(function(){try{var d=document.documentElement,k="nyaki-app",q=new URLSearchParams(location.search).get("app");if(q==="1")sessionStorage.setItem(k,"1");if(q==="0")sessionStorage.removeItem(k);var s=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true,f=window.self!==window.top;if(s||f||sessionStorage.getItem(k)==="1")d.classList.add("app")}catch(e){}})()`;

function snapshot(): boolean {
  return document.documentElement.classList.contains("app");
}

// 클래스는 처음 그리기 전에 정해지고 바뀌지 않는다 — 구독할 일이 없다.
const subscribe = () => () => {};

/** 앱 모드인가. 서버에서 그릴 때는 false다. */
export function useAppMode(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}

/** 휴대폰 크기 — 넓은 화면 웹(md, 768px)보다 좁다. tailwind의 max-md와 같은 경계다. */
const PHONE_QUERY = "(max-width: 767px)";

/**
 * 휴대폰 화면인가 — 앱 모드이거나 폭이 좁다. 휴대폰에서는 아래 탭 바 없이 냐키 채팅(/app) 하나가
 * 첫 화면이다(로그인하면 /app, 대시보드 · 오늘 화면도 /app으로). 넓은 화면 웹은 그대로다.
 */
export function isPhoneScreen(): boolean {
  return snapshot() || window.matchMedia(PHONE_QUERY).matches;
}

function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** 휴대폰 화면인가(창 폭이 바뀌면 다시 그린다). 서버에서 그릴 때는 false다. */
export function usePhoneScreen(): boolean {
  return useSyncExternalStore(subscribePhone, isPhoneScreen, () => false);
}
