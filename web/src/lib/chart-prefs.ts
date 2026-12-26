"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * 대시보드 그래프 설정 — 모양(막대 · 꺾은선) · 기간 · 가장 많았던 날 표시 · 그 색(MAX 색).
 * 서버가 아니라 이 브라우저에만 남고, 마이페이지에서 바꾸면 바로 대시보드에 보인다.
 */

/** 날짜별 개수 그래프(복습한 단어 · 단어 추가)의 모양 */
export type ChartStyle = "bar" | "line";

/** 그래프가 보는 기간(일) — 서버는 366일까지 받는다. */
export const CHART_PERIODS = [14, 30, 90] as const;
export type ChartPeriod = (typeof CHART_PERIODS)[number];

export interface ChartPrefs {
  style: ChartStyle;
  days: ChartPeriod;
  /** 기간 안에서 가장 많았던 날을 점선과 MAX 이름표로 */
  showPeak: boolean;
  /**
   * 가장 많았던 날(점 · 막대 · 점선 · MAX 이름표)의 색("#rrggbb"). null이면 먹색.
   * 오늘은 색을 쓰지 않는다 — 먹색 점과 TODAY 이름표만.
   */
  maxColor: string | null;
}

export const DEFAULT_CHART_PREFS: ChartPrefs = {
  style: "bar",
  days: 30,
  showPeak: false,
  maxColor: null,
};

/** 기간 이름 — 머리글("최근 2주")과 짧은 꼴("2주") */
export function periodLabel(days: ChartPeriod): string {
  return `최근 ${periodShort(days)}`;
}

export function periodShort(days: ChartPeriod): string {
  return days === 14 ? "2주" : `${days}일`;
}

const STORAGE_KEY = "nyaki.dashboard.chart";
/** 같은 탭에서 바꾼 걸 알린다(다른 탭은 storage 이벤트). */
const CHANGE_EVENT = "nyaki:dashboard-chart";
const HEX = /^#[0-9a-f]{6}$/i;

/** 저장이 막힌 브라우저 — 이 화면에서만 바뀌게 들고 있는다. */
let fallback: string | null = null;

function hexOrNull(value: unknown): string | null {
  return typeof value === "string" && HEX.test(value)
    ? value.toLowerCase()
    : null;
}

/** 남긴 값 → 설정. 모르는 값 · 깨진 값은 그 칸만 처음 값으로 둔다. */
export function parseChartPrefs(raw: string | null): ChartPrefs {
  if (raw === null) return DEFAULT_CHART_PREFS;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return DEFAULT_CHART_PREFS;
  }
  if (typeof value !== "object" || value === null) return DEFAULT_CHART_PREFS;
  const saved = value as Record<string, unknown>;
  return {
    style:
      saved.style === "line" || saved.style === "bar"
        ? saved.style
        : DEFAULT_CHART_PREFS.style,
    days:
      CHART_PERIODS.find((days) => days === saved.days) ??
      DEFAULT_CHART_PREFS.days,
    showPeak: saved.showPeak === true,
    // 예전 이름(todayColor)으로 남긴 색도 그대로 이어 쓴다.
    maxColor: hexOrNull(saved.maxColor ?? saved.todayColor),
  };
}

/** 남긴 문자열 그대로 — 같은 값이면 다시 그리지 않게 문자열로 비교한다. */
function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? fallback;
  } catch {
    return fallback;
  }
}

function subscribe(onChange: () => void): () => void {
  const handle = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", handle);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", handle);
  };
}

/** 그래프 설정 — 서버에서 그릴 때(와 처음)는 막대 · 30일 · 먹색 · 표시 안 함. */
export function useChartPrefs(): ChartPrefs {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  return useMemo(() => parseChartPrefs(raw), [raw]);
}

/** 바꾼 칸만 넘긴다 — 나머지는 남긴 값 그대로. */
export function setChartPrefs(patch: Partial<ChartPrefs>) {
  const raw = JSON.stringify({ ...parseChartPrefs(readRaw()), ...patch });
  fallback = raw;
  try {
    window.localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    // 못 남겨도 이번 화면에서는 바뀐다(fallback).
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
