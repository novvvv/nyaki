"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/*
 * AI 티켓을 쓸 때의 움직임 — 채팅 창(또는 화면) 가운데에 큰 티켓이 톡 튀어나와 흔들리다가
 * 절취선에서 찢어진다.
 * 오른쪽 조각은 돌며 떨어지고, 왼쪽은 남은 장수 숫자로 빨려 들어가고, 닿을 때 숫자가 굴러 하나 준다.
 * 맥 앱(desktop/renderer/renderer.js ticketBurst · rollNumber)과 같은 모양 · 같은 시간이다.
 * 티켓을 받을 때(출석 · 오늘 할 일)는 거꾸로 두 조각이 붙어 숫자로 날아간다(gainTicket).
 * 움직임 줄이기를 켰거나 마이페이지에서 티켓 효과를 껐으면 티켓은 띄우지 않고 숫자만
 * 바뀐다(globals.css).
 */

const LAND_MS = 900;
// 화면에 그리는 크기 — 그림(100 × 52)의 두 배.
const WIDTH = 200;
const HEIGHT = 104;
// 100 × 52 티켓을 x 70 절취선에서 지그재그로 가른 두 조각.
const LEFT =
  "M10 2H65A5 5 0 0 0 70 7L68 10.5 72 14 68 17.5 72 21 68 24.5 72 28 68 31.5 72 35 68 38.5 72 42 70 45A5 5 0 0 0 65 50H10A8 8 0 0 1 2 42V10A8 8 0 0 1 10 2Z";
const RIGHT =
  "M75 2H90A8 8 0 0 1 98 10V42A8 8 0 0 1 90 50H75A5 5 0 0 0 70 45L72 42 68 38.5 72 35 68 31.5 72 28 68 24.5 72 21 68 17.5 72 14 68 10.5 70 7A5 5 0 0 0 75 2Z";

const BURST_KEY = "nyaki.ticketBurst";

/** 티켓 효과(쓸 때 찢기 · 받을 때 날아오기)를 보일지 — 처음엔 켜짐. 기기마다 다른 화면 설정이라 이 브라우저에만 남는다. */
export function loadTicketBurst(): boolean {
  try {
    return window.localStorage.getItem(BURST_KEY) !== "off";
  } catch {
    return true;
  }
}

export function saveTicketBurst(on: boolean) {
  try {
    window.localStorage.setItem(BURST_KEY, on ? "on" : "off");
  } catch {
    // 사생활 보호 모드 등에서 막힐 수 있다. 기억 못 해도 동작에는 지장 없다.
  }
}

/** 큰 티켓의 왼쪽 조각이 숫자에 닿는 때(performance.now) — 그때 숫자를 굴린다. */
let landsAt = 0;

function reducedMotion() {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

/**
 * area(채팅 창) 가운데에서 티켓 한 장을 찢어 target(남은 장수 숫자)으로 보낸다.
 * area가 없으면 브라우저 화면 가운데에서.
 */
export function burstTicket(
  area: HTMLElement | null,
  target: HTMLElement | null,
) {
  if (reducedMotion() || !loadTicketBurst()) return;
  const root = document.documentElement;
  const box = area
    ? area.getBoundingClientRect()
    : new DOMRect(0, 0, root.clientWidth, root.clientHeight);
  // 그려지지 않은 곳(숨은 창 · 테스트의 jsdom)에서는 띄우지 않는다.
  if (!box.width || !box.height) return;
  const left = Math.min(
    Math.max(box.left + box.width / 2 - WIDTH / 2, 6),
    window.innerWidth - WIDTH - 6,
  );
  const top = Math.min(
    Math.max(box.top + box.height / 2 - HEIGHT / 2, 6),
    window.innerHeight - HEIGHT - 6,
  );
  const burst = document.createElement("div");
  burst.className = "tk-burst";
  burst.setAttribute("aria-hidden", "true");
  burst.style.left = `${left}px`;
  burst.style.top = `${top}px`;
  const to = target?.getBoundingClientRect();
  if (to?.width) {
    // 왼쪽 조각의 가운데(가로 36%)에서 숫자의 가운데로
    burst.style.setProperty(
      "--fly-x",
      `${Math.round(to.left + to.width / 2 - (left + WIDTH * 0.36))}px`,
    );
    burst.style.setProperty(
      "--fly-y",
      `${Math.round(to.top + to.height / 2 - (top + HEIGHT / 2))}px`,
    );
  }
  burst.innerHTML =
    `<div class="tkb-body">` +
    `<svg class="tkb-left" viewBox="0 0 100 52"><path d="${LEFT}" />` +
    `<path class="tkb-cut" d="M70 10V42" /><text class="tkb-big" x="36" y="29">AI</text>` +
    `<text class="tkb-small" x="36" y="40">TICKET</text></svg>` +
    `<svg class="tkb-right" viewBox="0 0 100 52"><path d="${RIGHT}" />` +
    `<text class="tkb-num" x="84.5" y="32">1</text></svg></div>`;
  document.body.append(burst);
  landsAt = performance.now() + LAND_MS;
  window.setTimeout(() => burst.remove(), 1400);
}

/** 받은 티켓이 숫자에 닿기까지 — 두 조각이 붙고(0.32초) "+N"이 찍힌 뒤 날아간다. */
const GAIN_LAND_MS = 1200;

/**
 * 티켓 받기 — 찢기를 거꾸로. area(없으면 브라우저 화면) 가운데로 두 조각이 양쪽에서 날아와
 * 절취선에서 딸깍 붙고, 오른쪽 조각에 "+N"이 찍힌 뒤 통째로 target(남은 장수 숫자)으로 날아간다.
 * 맥 앱(desktop/renderer/renderer.js ticketGain)과 같은 모양 · 같은 시간이다.
 * landsIn은 숫자에 닿기까지의 시간(띄우지 않았으면 0), remove는 띄운 티켓을 바로 치운다.
 */
export function gainTicket(
  area: HTMLElement | null,
  target: HTMLElement | null,
  amount: number,
): { landsIn: number; remove: () => void } {
  const none = { landsIn: 0, remove: () => {} };
  if (amount <= 0 || reducedMotion() || !loadTicketBurst()) return none;
  const root = document.documentElement;
  const box = area
    ? area.getBoundingClientRect()
    : new DOMRect(0, 0, root.clientWidth, root.clientHeight);
  if (!box.width || !box.height) return none;
  const left = Math.min(
    Math.max(box.left + box.width / 2 - WIDTH / 2, 6),
    window.innerWidth - WIDTH - 6,
  );
  const top = Math.min(
    Math.max(box.top + box.height / 2 - HEIGHT / 2, 6),
    window.innerHeight - HEIGHT - 6,
  );
  const gain = document.createElement("div");
  gain.className = "tk-burst tk-gain";
  gain.setAttribute("aria-hidden", "true");
  gain.style.left = `${left}px`;
  gain.style.top = `${top}px`;
  const to = target?.getBoundingClientRect();
  if (to?.width) {
    // 티켓 가운데에서 숫자의 가운데로
    gain.style.setProperty(
      "--fly-x",
      `${Math.round(to.left + to.width / 2 - (left + WIDTH / 2))}px`,
    );
    gain.style.setProperty(
      "--fly-y",
      `${Math.round(to.top + to.height / 2 - (top + HEIGHT / 2))}px`,
    );
  }
  const plus = `+${Math.round(amount)}`;
  gain.innerHTML =
    `<div class="tkb-body">` +
    `<svg class="tkb-left" viewBox="0 0 100 52"><path d="${LEFT}" />` +
    `<path class="tkb-cut" d="M70 10V42" /><text class="tkb-big" x="36" y="29">AI</text>` +
    `<text class="tkb-small" x="36" y="40">TICKET</text></svg>` +
    `<svg class="tkb-right" viewBox="0 0 100 52"><path d="${RIGHT}" />` +
    `<text class="tkb-num tkg-plus${plus.length > 2 ? " long" : ""}" x="84.5" y="31.5">${plus}</text></svg>` +
    `<span class="tkg-spark"></span></div>`;
  document.body.append(gain);
  const timer = window.setTimeout(() => gain.remove(), GAIN_LAND_MS + 300);
  return {
    landsIn: GAIN_LAND_MS,
    remove: () => {
      window.clearTimeout(timer);
      gain.remove();
    },
  };
}

/**
 * 굴러서 바뀌는 숫자 — 줄면 위로 빠지고 아래에서 새 숫자가, 늘면 거꾸로. 큰 티켓이 날아가는
 * 중이면 닿을 때까지 기다렸다가 굴린다. 처음 그릴 때는 그냥 쓴다.
 */
export function RollingNumber({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const [shown, setShown] = useState({
    value,
    from: null as number | null,
    key: 0,
  });
  if (shown.value !== value) {
    setShown({ value, from: shown.value, key: shown.key + 1 });
  }
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (shown.from === null || !ref.current) return;
    const delay = Math.max(landsAt - performance.now(), 0);
    ref.current.style.setProperty("--roll-delay", `${Math.round(delay)}ms`);
  }, [shown]);

  const text = (n: number) => n.toLocaleString("ko-KR");
  if (shown.from === null) {
    return <span className={className}>{text(value)}</span>;
  }
  return (
    <span
      ref={ref}
      key={shown.key}
      className={cn("tk-roll", value < shown.from && "tk-roll-down", className)}
    >
      <span className="tk-roll-out" aria-hidden>
        {text(shown.from)}
      </span>
      <span className="tk-roll-in">{text(value)}</span>
    </span>
  );
}
