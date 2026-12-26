"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * 냐키 옷(스킨) — 상점에서 고른다. 고른 값은 이 기기(localStorage)에만 둔다.
 * 그림은 public/nyaki/{스킨}/{표정}.webp — 스킨마다 표정 네 장이 같은 이름으로 있다.
 * 냐키(하얀 고양이)만 .svg — 데스크탑 냐키의 고양이를 같은 900×1206 틀에 넣고, 움직임을 SVG 안에 담았다.
 *
 * 고양이는 가만히 두면 데스크탑처럼 웅크렸다가(loaf.svg) 잠들고(sleep.svg), 다시 움직이면
 * 일어섰다가(wake.svg) 원래 표정으로 돌아간다. 표정과 상관없이 — 메인은 파이팅 · 웃음 얼굴이라서.
 * 그림마다 바뀌는 순간의 움직임이 들어 있다.
 *
 * 기본은 냐키(하얀 고양이). 아무것도 고르지 않았으면 고양이이고, 상점에서 냥키(사람)를 고른 기기만
 * 사람 그림이다(지금은 냥키를 잠시 뺐다 — NYAKI_SKINS. 예전에 냥키를 고른 기기도 고양이). 서버는 고른 스킨을 몰라서 고양이로 그린다. 냥키를 고른 사람은 리액트가 뜨기 전에
 * 고양이가 번쩍이지 않게, 그리기 전에 <html data-nyaki-skin="default">를 달고(NYAKI_SKIN_SCRIPT)
 * globals.css가 고양이 그림을 숨긴다. 일부러 고양이를 보여 주는 곳(상점)은 data-nyaki-keep.
 */
export type NyakiSkin = "default" | "cat";
export type NyakiMood = "normal" | "happy" | "angry" | "fighting";
/** 고양이 자세 — awake(평소) · loaf(웅크림) · sleep(잠) · wake(웅크렸다가 일어서는 중) */
export type NyakiPose = "awake" | "loaf" | "sleep" | "wake";

export const NYAKI_SKINS: readonly { id: NyakiSkin; name: string }[] = [
  // 데스크탑 앱과 같은 이름 — 사람 모습은 냥키, 하얀 고양이는 냐키. id는 저장된 값과 맞추려고 그대로
  // ("default"가 냥키지만 기본 스킨은 아니다 — 기본은 DEFAULT_SKIN).
  // 냥키는 잠시 뺐다(맥 앱도 같이) — 다시 넣으려면 아래 줄을 살린다. 고를 수 없는 값은 저장돼
  // 있어도 고양이로 읽고, 그리기 전 스크립트(NYAKI_SKIN_SCRIPT)도 비운다.
  // { id: "default", name: "냥키" },
  { id: "cat", name: "냐키" },
];

const KEY = "nyaki.skin";
/** 아무것도 고르지 않았을 때 · 서버에서 그릴 때의 스킨 — 냐키(하얀 고양이). */
const DEFAULT_SKIN: NyakiSkin = "cat";
/** 같은 탭 안에서 바꿨을 때 알리는 이벤트 — storage 이벤트는 다른 탭에만 간다. */
const EVENT = "nyaki-skin-change";

function isSkin(value: unknown): value is NyakiSkin {
  return NYAKI_SKINS.some((skin) => skin.id === value);
}

function read(): NyakiSkin {
  try {
    const value = window.localStorage.getItem(KEY);
    return isSkin(value) ? value : DEFAULT_SKIN;
  } catch {
    return DEFAULT_SKIN;
  }
}

/** <html data-nyaki-skin> — 냥키(사람)면 "default", 기본(고양이)이면 뗀다. */
function markRoot(skin: NyakiSkin) {
  if (skin === "default") document.documentElement.dataset.nyakiSkin = "default";
  else delete document.documentElement.dataset.nyakiSkin;
}

function subscribe(onChange: () => void) {
  // 다른 탭에서 바꿨을 때도 표시를 맞춘다.
  const handle = () => {
    markRoot(read());
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", handle);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", handle);
  };
}

export function setNyakiSkin(skin: NyakiSkin) {
  try {
    window.localStorage.setItem(KEY, skin);
  } catch {
    // 저장이 막힌 브라우저 — 이 화면에서만 바뀐다.
  }
  markRoot(skin);
  window.dispatchEvent(new Event(EVENT));
}

/**
 * layout.tsx가 그리기 전에 돌린다 — 냥키(사람)를 골랐으면 <html data-nyaki-skin="default">.
 * 냥키를 뺀 동안은 빈 글(저장된 냥키 값이 고양이 그림을 숨기지 않게).
 */
export const NYAKI_SKIN_SCRIPT = isSkin("default")
  ? `(function(){try{if(localStorage.getItem(${JSON.stringify(KEY)})==="default")document.documentElement.dataset.nyakiSkin="default"}catch(e){}})()`
  : "";

export function nyakiImage(skin: NyakiSkin, mood: NyakiMood): string {
  return `/nyaki/${skin}/${mood}.${skin === "cat" ? "svg" : "webp"}`;
}

/** 지금 고른 스킨. 서버에서 그릴 때는 기본(고양이)이다. */
export function useNyakiSkin(): NyakiSkin {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_SKIN);
}

// ── 고양이 자세 ──────────────────────────────────────────
// 마우스 · 키보드 · 스크롤 · 터치가 없으면 LOAF_MS 뒤 웅크리고 SLEEP_MS 뒤 잠든다(데스크탑과 같은
// 시간). 다시 움직이면 wake(일어서는 그림)를 잠깐 보여 주고 평소로. 보는 그림이 있을 때만 듣는다.

const LOAF_MS = 15_000;
const SLEEP_MS = 45_000;
/** 일어서는 그림(0.45초)을 다 보여 준 뒤 평소 그림으로 */
const WAKE_MS = 1_200;
const ACTIVITY = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;

let pose: NyakiPose = "awake";
let lastActive = 0;
let idleTimer: number | undefined;
let wakeTimer: number | undefined;
const poseListeners = new Set<() => void>();

function setPose(next: NyakiPose) {
  if (pose === next) return;
  pose = next;
  for (const listener of poseListeners) listener();
}

/** 가만히 있은 시간을 보고 자세를 정하고, 다음에 볼 때를 잡는다. */
function checkIdle() {
  idleTimer = undefined;
  const idle = Date.now() - lastActive;
  if (idle >= SLEEP_MS) setPose("sleep");
  else if (idle >= LOAF_MS) setPose("loaf");
  const next = idle < LOAF_MS ? LOAF_MS - idle : idle < SLEEP_MS ? SLEEP_MS - idle : null;
  if (next !== null) idleTimer = window.setTimeout(checkIdle, next + 50);
}

function onActivity() {
  lastActive = Date.now();
  if (pose === "loaf" || pose === "sleep") {
    setPose("wake");
    window.clearTimeout(wakeTimer);
    wakeTimer = window.setTimeout(() => {
      if (pose === "wake") setPose("awake");
    }, WAKE_MS);
  }
  if (idleTimer === undefined) idleTimer = window.setTimeout(checkIdle, LOAF_MS + 50);
}

function subscribePose(onChange: () => void) {
  poseListeners.add(onChange);
  if (poseListeners.size === 1) {
    lastActive = Date.now();
    for (const type of ACTIVITY) window.addEventListener(type, onActivity, { capture: true, passive: true });
    idleTimer = window.setTimeout(checkIdle, LOAF_MS + 50);
  }
  return () => {
    poseListeners.delete(onChange);
    if (poseListeners.size > 0) return;
    for (const type of ACTIVITY) window.removeEventListener(type, onActivity, { capture: true });
    window.clearTimeout(idleTimer);
    window.clearTimeout(wakeTimer);
    idleTimer = undefined;
    pose = "awake";
  };
}

const ignore = () => () => {};
const readPose = () => pose;
const awake = (): NyakiPose => "awake";

/** 고양이 자세. enabled가 아니면 늘 awake(아무것도 듣지 않는다). */
export function useNyakiPose(enabled: boolean): NyakiPose {
  return useSyncExternalStore(enabled ? subscribePose : ignore, enabled ? readPose : awake, awake);
}

/**
 * 표정을 주면 지금 스킨의 그림 주소를 준다. 고양이는 가만히 두면 어떤 표정이든 웅크림 · 잠 그림으로
 * 바뀐다 — 얼굴만 오려 쓰는 곳(채팅), 표정이 답에 따라 바뀌는 곳(테스트)처럼 자세가 바뀌면 안 되는
 * 곳은 idle: false.
 */
export function useNyakiImage({ idle = true }: { idle?: boolean } = {}): (mood: NyakiMood) => string {
  const skin = useNyakiSkin();
  const current = useNyakiPose(idle && skin === "cat");
  return useCallback(
    (mood: NyakiMood) =>
      skin === "cat" && current !== "awake"
        ? `/nyaki/cat/${current}.svg`
        : nyakiImage(skin, mood),
    [skin, current],
  );
}
