"use client";

import { isIOS, isStandalone } from "@/lib/pwa";

/**
 * 휴대폰 복습 알림(웹 푸시) — 브라우저 쪽. 서버는 api/app/push.
 *
 * - 아이폰은 홈 화면에 설치한 냐키에서만 알림을 받는다(iOS 16.4+). 사파리 탭에서는 "install".
 * - 알림 허락 창은 단추를 누른 그 순간에 띄워야 한다 — 사이에 서버 요청을 기다리면 사파리가 막는다.
 *   그래서 공개 키는 설정을 열 때 미리 받아 두고, 켜기는 subscribePush부터 부른다.
 * - 서비스 워커는 배포판에서만 등록된다(pwa.ts) — 알림을 켤 때 없으면 여기서 등록한다.
 */

export type PushSupport = "ok" | "install" | "unsupported";

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  if (isIOS() && !isStandalone()) return "install";
  const supported =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  return supported ? "ok" : "unsupported";
}

/** 사용자가 알림을 막았나(다시 묻지 못한다 — 휴대폰 설정에서 풀어야 한다). */
export function pushBlocked(): boolean {
  return (
    typeof Notification !== "undefined" && Notification.permission === "denied"
  );
}

export class PushDenied extends Error {
  constructor() {
    super("알림을 허락하지 않았어요.");
    this.name = "PushDenied";
  }
}

export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url.padEnd(Math.ceil(base64url.length / 4) * 4, "=");
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return bytes;
}

function sameKey(key: ArrayBuffer | null, publicKey: string): boolean {
  if (!key) return false;
  const left = new Uint8Array(key);
  const right = keyBytes(publicKey);
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

const READY_MS = 10_000;

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (!existing) await navigator.serviceWorker.register("/sw.js");
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error("서비스 워커가 준비되지 않았어요.")),
        READY_MS,
      ),
    ),
  ]);
}

/** 이 기기가 이미 가진 구독(없으면 null). 묻지 않는다. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "ok") return null;
  const found = await navigator.serviceWorker.getRegistration();
  return found ? found.pushManager.getSubscription() : null;
}

/** 알림을 허락받고 구독한다. 서버 키가 바뀌었으면 새로 구독한다. */
export async function subscribePush(
  publicKey: string,
): Promise<PushSubscription> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new PushDenied();
  const ready = await registration();
  const existing = await ready.pushManager.getSubscription();
  if (existing) {
    if (sameKey(existing.options.applicationServerKey, publicKey))
      return existing;
    await existing.unsubscribe();
  }
  return ready.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(publicKey),
  });
}

/** 서버에 보낼 모양 — 주소와 암호화 키 둘. */
export function subscriptionParts(subscription: PushSubscription): {
  endpoint: string;
  keys: { p256dh: string; auth: string };
} {
  const json = subscription.toJSON();
  return {
    endpoint: subscription.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
  };
}

/** "3시간" · "1시간 30분" · "45분" — 간격을 말로. */
export function everyLabel(minutes: number): string {
  if (minutes % 1440 === 0) return "하루";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}분`;
  return rest ? `${hours}시간 ${rest}분` : `${hours}시간`;
}

/** 정한 시각 — 처음엔 오후 6시 하나, 최대 4개(맥 냐키 · 서버 api/app/push와 같다). */
export const DEFAULT_TIMES: readonly string[] = ["18:00"];
export const MAX_TIMES = 4;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "HH:MM"만 남기고 겹침 없이 이른 순으로(최대 4개). 남는 게 없으면 처음 값. */
export function cleanTimes(values: readonly string[]): string[] {
  const kept = [...new Set(values.filter((value) => TIME.test(value)))].sort();
  return kept.length ? kept.slice(0, MAX_TIMES) : [...DEFAULT_TIMES];
}

/** "18:00" → "오후 6:00", "00:30" → "오전 12:30" — 시각을 말로. */
export function timeLabel(value: string): string {
  const match = TIME.exec(value);
  if (!match) return value;
  const hour = Number(match[1]);
  const half = hour < 12 ? "오전" : "오후";
  return `${half} ${hour % 12 || 12}:${match[2]}`;
}

/** [+ 시각 추가]로 더할 시각 — 아직 없는 것 중 아침 9시 · 낮 12시 · 밤 9시 · 아침 7시 순으로. */
export function newTime(times: readonly string[]): string {
  const picks = ["09:00", "12:00", "21:00", "07:00", "15:00", "22:00"];
  return picks.find((value) => !times.includes(value)) ?? "08:00";
}
