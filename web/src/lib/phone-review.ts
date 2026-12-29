"use client";

import { useSyncExternalStore } from "react";

/**
 * 휴대폰 냐키(/app) 복습 — 맥 냐키 복습(desktop/review.js)과 같은 규칙.
 *
 * - 랜덤 섞기(처음 켜짐): 오늘 복습할 카드를 최대 200장 받아 그중에서 무작위로 고른다. 끄면 오래 밀린 순서대로.
 * - 한 번에 볼 카드 수: 5 · 10 · 20장 중에 고르거나 1~200장을 직접 적는다(처음 10장). 다 보면 '더 하기'로 이어서 본다.
 * - 사진을 카드 배경으로(처음 꺼짐): 사진이 있는 단어 카드는 사진을 카드 전체에 깐다.
 * - 단어장 고르기: 복습 머리말에서 고른다. null이면 모든 단어장. 고른 단어장 카드만 서버가 준다.
 *
 * 설정은 이 기기(브라우저)에만 남는다 — 맥 설정과 같이 기기마다 다른 화면 설정이다.
 */

/** 한 번에 볼 카드 수 — 5 · 10 · 20장 중에 고르거나 직접 적는다(맥 냐키 설정과 같은 범위). */
export const REVIEW_SIZE_PICKS = [5, 10, 20] as const;
export const REVIEW_SIZE_MIN = 1;
// 랜덤 섞기는 한 번에 SHUFFLE_POOL(200)장을 받아 그 안에서 고르므로 그보다 크게 두지 않는다.
export const REVIEW_SIZE_MAX = 200;

/** 적은 값을 범위 안의 정수로 — 숫자가 아니면 null. */
export function clampReviewSize(value: unknown): number | null {
  const number =
    typeof value === "string" ? Number(value.trim() || NaN) : value;
  if (typeof number !== "number" || !Number.isFinite(number)) return null;
  return Math.min(
    REVIEW_SIZE_MAX,
    Math.max(REVIEW_SIZE_MIN, Math.round(number)),
  );
}

/** 랜덤 섞기 — 이만큼 받아 그 안에서 고른다(서버 /v1/review/due 한 번의 최대치). */
export const SHUFFLE_POOL = 200;

export interface PhoneReviewPrefs {
  shuffle: boolean;
  size: number;
  photoBg: boolean;
  /** 예문 먼저 보기 — 카드 앞면에 일본어 예문을 같이 보여 준다(예문 뜻은 뒤집어야) */
  exampleFront: boolean;
  /** 고른 단어장. null이면 모든 단어장 */
  books: string[] | null;
}

export const DEFAULT_PREFS: PhoneReviewPrefs = {
  shuffle: true,
  size: 10,
  photoBg: false,
  exampleFront: true,
  books: null,
};

const KEY = "nyaki.app.review";

function parse(raw: string | null): PhoneReviewPrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const value = JSON.parse(raw) as Partial<PhoneReviewPrefs>;
    return {
      shuffle:
        typeof value.shuffle === "boolean"
          ? value.shuffle
          : DEFAULT_PREFS.shuffle,
      size:
        typeof value.size === "number"
          ? (clampReviewSize(value.size) ?? DEFAULT_PREFS.size)
          : DEFAULT_PREFS.size,
      photoBg:
        typeof value.photoBg === "boolean"
          ? value.photoBg
          : DEFAULT_PREFS.photoBg,
      exampleFront:
        typeof value.exampleFront === "boolean"
          ? value.exampleFront
          : DEFAULT_PREFS.exampleFront,
      books: Array.isArray(value.books)
        ? value.books.filter((id): id is string => typeof id === "string")
        : null,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

// 같은 값이면 같은 객체를 돌려준다 — useSyncExternalStore가 그릴 때마다 새 객체를 받으면 멈추지 않는다.
let cachedRaw: string | null | undefined;
let cached: PhoneReviewPrefs = DEFAULT_PREFS;
const listeners = new Set<() => void>();

export function loadReviewPrefs(): PhoneReviewPrefs {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // 사생활 보호 모드 — 처음 값으로 동작한다.
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parse(raw);
  }
  return cached;
}

export function saveReviewPrefs(patch: Partial<PhoneReviewPrefs>) {
  const next = { ...loadReviewPrefs(), ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 기억 못 하면 이번 화면에서만 바뀐다.
    cachedRaw = JSON.stringify(next);
    cached = next;
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 설정 시트와 복습 시트가 같은 값을 본다 — 한쪽에서 바꾸면 다른 쪽도 바로 바뀐다. */
export function useReviewPrefs(): PhoneReviewPrefs {
  return useSyncExternalStore(subscribe, loadReviewPrefs, () => DEFAULT_PREFS);
}

/** 서버에 받을 장수 — 랜덤 섞기면 넉넉히, 아니면 이번에 낼 만큼(+ 이미 본 카드). */
export function fetchSize(
  limit: number,
  seenCount: number,
  shuffle: boolean,
): number {
  return shuffle ? SHUFFLE_POOL : Math.min(SHUFFLE_POOL, limit + seenCount);
}

/**
 * 받은 카드에서 이번에 낼 limit장. 이미 본 카드(exclude의 id)는 빼고 — 더 하기를 눌렀을 때 채점이
 * 아직 서버에 닿지 않았어도 같은 카드가 또 나오지 않게 — shuffle이면 무작위로 골라 섞는다.
 */
export function pickCards<T extends { id: string }>(
  cards: readonly T[],
  {
    limit,
    exclude = [],
    shuffle = false,
    random = Math.random,
  }: {
    limit: number;
    exclude?: readonly string[];
    shuffle?: boolean;
    random?: () => number;
  },
): T[] {
  const seen = new Set(exclude);
  const left = cards.filter((card) => !seen.has(card.id));
  if (shuffle) {
    for (let i = left.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [left[i], left[j]] = [left[j], left[i]];
    }
  }
  return left.slice(0, limit);
}

/**
 * 고른 단어장 중 지금 있는 것만. 지운 단어장은 빼고, 하나도 안 남으면 모든 단어장(null)으로.
 * 빈 배열은 '하나도 안 고름'이다 — 그대로 둔다.
 */
export function liveBooks(
  selected: readonly string[] | null,
  bookIds: readonly string[],
): string[] | null {
  if (selected === null) return null;
  if (selected.length === 0) return [];
  const have = new Set(bookIds);
  const kept = selected.filter((id) => have.has(id));
  return kept.length > 0 ? kept : null;
}

/** 머리말 단추 글 — 전체 · 'N2 단어' · 'N2 단어 외 2' · '고른 단어장 없음'. */
export function booksLabel(
  selected: readonly string[] | null,
  books: readonly { id: string; title: string }[],
): string {
  if (selected === null || selected.length >= books.length) return "전체";
  if (selected.length === 0) return "고른 단어장 없음";
  const first =
    books.find((book) => book.id === selected[0])?.title ?? "단어장";
  return selected.length === 1 ? first : `${first} 외 ${selected.length - 1}`;
}
