"use client";

import { useSyncExternalStore } from "react";

/**
 * 대시보드(/dashboard)에 둘 그래프 · 목록 — 고른 것과 순서를 이 브라우저에 남긴다.
 * 남긴 값이 없으면 화면 스킨마다 처음 묶음(DEFAULT_WIDGETS)을 쓴다.
 */
export const WIDGET_IDS = [
  "long",
  "mastery",
  "added",
  "reviewed",
  "week",
  "books",
  "numbers",
] as const;

export type WidgetId = (typeof WIDGET_IDS)[number];

export type DashboardSkin = "minimal" | "nyaki";

/** 이름 — 미니멀은 작은 영문 머리글(en), 냐키 스킨은 한글 제목(ko). 고르기 칸은 늘 한글. */
export const WIDGET_NAMES: Record<WidgetId, { ko: string; en: string }> = {
  long: { ko: "장기 기억", en: "Long-term memory" },
  mastery: { ko: "외운 카드", en: "Mastery" },
  added: { ko: "단어 추가", en: "New words" },
  reviewed: { ko: "복습한 단어", en: "Reviewed" },
  week: { ko: "이번 주 기록", en: "This week" },
  books: { ko: "내 단어장", en: "Word books" },
  numbers: { ko: "숫자 요약", en: "Numbers" },
};

/** 스킨마다 고를 수 있는 것 — 냐키 스킨은 이번 주 기록이 첫 화면에 늘 있어서 뺀다. */
export const AVAILABLE_WIDGETS: Record<DashboardSkin, readonly WidgetId[]> = {
  minimal: WIDGET_IDS,
  nyaki: WIDGET_IDS.filter((id) => id !== "week"),
};

export const DEFAULT_WIDGETS: Record<DashboardSkin, readonly WidgetId[]> = {
  minimal: ["long", "mastery", "added"],
  nyaki: ["books", "long", "added"],
};

const STORAGE_KEY = "nyaki.dashboard.widgets";
/** 같은 탭에서 바꾼 걸 알린다(다른 탭은 storage 이벤트). */
const CHANGE_EVENT = "nyaki:dashboard-widgets";

/** 저장이 막힌 브라우저 — 이 화면에서만 바뀌게 들고 있는다. */
let fallback: string | null = null;

function isWidgetId(value: unknown): value is WidgetId {
  return (
    typeof value === "string" && (WIDGET_IDS as readonly string[]).includes(value)
  );
}

/** 남긴 문자열 그대로 — useSyncExternalStore가 같은 값이면 다시 그리지 않게 문자열로 비교한다. */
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

/** 남긴 값 → 고른 것 목록. 모르는 이름 · 겹친 이름 · 이 스킨에 없는 것은 버린다. */
export function parseWidgets(
  raw: string | null,
  skin: DashboardSkin,
): WidgetId[] {
  if (raw === null) return [...DEFAULT_WIDGETS[skin]];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [...DEFAULT_WIDGETS[skin]];
    const seen = new Set<WidgetId>();
    for (const item of value) {
      if (isWidgetId(item) && AVAILABLE_WIDGETS[skin].includes(item)) {
        seen.add(item);
      }
    }
    return [...seen];
  } catch {
    return [...DEFAULT_WIDGETS[skin]];
  }
}

function save(widgets: readonly WidgetId[] | null) {
  const raw = widgets === null ? null : JSON.stringify(widgets);
  fallback = raw;
  try {
    if (raw === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    // 못 남겨도 이번 화면에서는 바뀐다(fallback).
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export interface DashboardLayout {
  /** 보이는 것, 보이는 순서대로 */
  widgets: WidgetId[];
  /** 고를 수 있지만 지금 뺀 것 */
  hidden: WidgetId[];
  /** 순서를 한 칸 앞(-1) · 뒤(+1)로 */
  move: (id: WidgetId, by: -1 | 1) => void;
  remove: (id: WidgetId) => void;
  /** 맨 뒤에 넣는다 */
  add: (id: WidgetId) => void;
  /** 처음 묶음으로(남긴 값을 지운다) */
  reset: () => void;
}

/** 대시보드에 둘 것 — 서버에서 그릴 때(와 처음)는 스킨의 처음 묶음. */
export function useDashboardLayout(skin: DashboardSkin): DashboardLayout {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const widgets = parseWidgets(raw, skin);
  const hidden = AVAILABLE_WIDGETS[skin].filter((id) => !widgets.includes(id));

  return {
    widgets,
    hidden,
    move(id, by) {
      const from = widgets.indexOf(id);
      const to = from + by;
      if (from < 0 || to < 0 || to >= widgets.length) return;
      const next = [...widgets];
      [next[from], next[to]] = [next[to]!, next[from]!];
      save(next);
    },
    remove(id) {
      save(widgets.filter((item) => item !== id));
    },
    add(id) {
      if (!widgets.includes(id)) save([...widgets, id]);
    },
    reset() {
      save(null);
    },
  };
}
