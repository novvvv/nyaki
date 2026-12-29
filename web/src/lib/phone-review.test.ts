import { afterEach, describe, expect, it } from "vitest";

import {
  booksLabel,
  DEFAULT_PREFS,
  fetchSize,
  liveBooks,
  loadReviewPrefs,
  pickCards,
  saveReviewPrefs,
  SHUFFLE_POOL,
} from "./phone-review";

const cards = ["a", "b", "c", "d", "e"].map((id) => ({ id }));

describe("pickCards — 이번에 낼 카드", () => {
  it("섞지 않으면 받은 순서(오래 밀린 순) 그대로 limit장", () => {
    expect(pickCards(cards, { limit: 3 }).map((card) => card.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("이미 본 카드는 다시 내지 않는다 — 더 하기에서 채점이 서버에 닿기 전이어도", () => {
    expect(
      pickCards(cards, { limit: 3, exclude: ["a", "c"] }).map(
        (card) => card.id,
      ),
    ).toEqual(["b", "d", "e"]);
  });

  it("섞으면 무작위로 고른다(정한 난수로 확인)", () => {
    const picked = pickCards(cards, {
      limit: 2,
      shuffle: true,
      random: () => 0,
    });
    // Fisher-Yates에 늘 0이면 첫 카드가 끝까지 밀려 나간다.
    expect(picked.map((card) => card.id)).toEqual(["b", "c"]);
  });

  it("받은 원본은 건드리지 않는다", () => {
    const copy = [...cards];
    pickCards(cards, { limit: 5, shuffle: true, random: () => 0.5 });
    expect(cards).toEqual(copy);
  });
});

describe("fetchSize — 서버에 받을 장수", () => {
  it("랜덤 섞기면 넉넉히 받는다", () => {
    expect(fetchSize(10, 0, true)).toBe(SHUFFLE_POOL);
  });

  it("아니면 이번에 낼 만큼 + 이미 본 카드", () => {
    expect(fetchSize(10, 7, false)).toBe(17);
    expect(fetchSize(20, 500, false)).toBe(SHUFFLE_POOL);
  });
});

describe("liveBooks · booksLabel — 단어장 고르기", () => {
  const books = [
    { id: "n2", title: "N2 단어" },
    { id: "anime", title: "애니 대사" },
    { id: "drama", title: "드라마" },
  ];
  const ids = books.map((book) => book.id);

  it("지운 단어장은 빼고, 다 지워졌으면 전체로", () => {
    expect(liveBooks(["n2", "gone"], ids)).toEqual(["n2"]);
    expect(liveBooks(["gone"], ids)).toBeNull();
    expect(liveBooks(null, ids)).toBeNull();
    expect(liveBooks([], ids)).toEqual([]);
  });

  it("머리말 단추 글", () => {
    expect(booksLabel(null, books)).toBe("전체");
    expect(booksLabel(ids, books)).toBe("전체");
    expect(booksLabel(["anime"], books)).toBe("애니 대사");
    expect(booksLabel(["n2", "drama"], books)).toBe("N2 단어 외 1");
    expect(booksLabel([], books)).toBe("고른 단어장 없음");
  });
});

describe("loadReviewPrefs · saveReviewPrefs — 이 기기에만 남는 설정", () => {
  afterEach(() => window.localStorage.clear());

  it("처음은 랜덤 섞기 켜짐 · 10장 · 사진 배경 꺼짐 · 예문 먼저 보기 켜짐 · 모든 단어장", () => {
    expect(loadReviewPrefs()).toEqual(DEFAULT_PREFS);
    expect(DEFAULT_PREFS.exampleFront).toBe(true);
    window.localStorage.setItem(
      "nyaki.app.review",
      JSON.stringify({ exampleFront: false }),
    );
    expect(loadReviewPrefs().exampleFront).toBe(false);
  });

  it("바꾼 것만 남고, 이상한 값은 처음 값으로", () => {
    saveReviewPrefs({ size: 20, books: ["n2"] });
    expect(loadReviewPrefs()).toEqual({
      ...DEFAULT_PREFS,
      size: 20,
      books: ["n2"],
    });
    window.localStorage.setItem(
      "nyaki.app.review",
      JSON.stringify({ size: "lots", shuffle: "yes", books: [1, "a"] }),
    );
    expect(loadReviewPrefs()).toEqual({ ...DEFAULT_PREFS, books: ["a"] });
  });

  it("한 번에 볼 카드는 1장부터 200장까지 아무 수나 — 넘으면 끝으로 맞춘다", () => {
    saveReviewPrefs({ size: 7 });
    expect(loadReviewPrefs().size).toBe(7);
    saveReviewPrefs({ size: 150 });
    expect(loadReviewPrefs().size).toBe(150);
    window.localStorage.setItem(
      "nyaki.app.review",
      JSON.stringify({ size: 500 }),
    );
    expect(loadReviewPrefs().size).toBe(200);
    window.localStorage.setItem(
      "nyaki.app.review",
      JSON.stringify({ size: 0 }),
    );
    expect(loadReviewPrefs().size).toBe(1);
  });
});
