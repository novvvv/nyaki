import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ReviewSheet } from "@/components/nyaki-app-review";
import type { DueCard } from "@/lib/api-client";

const getToken = async () => "test-token";
vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({ user: { uid: "u1" }, getToken }),
}));
const updateWord = vi.fn();
vi.mock("@/lib/vocab-store", () => ({
  useVocab: () => ({ wordBooks: [], loading: false, updateWord }),
}));
vi.mock("@/lib/grade-outbox", () => ({
  recordGrade: () => Promise.resolve(),
  sendGrades: () => Promise.resolve(),
}));

function card(
  id: string,
  term: string,
  meaning: string,
  example = "",
  exampleMeaning = "",
): DueCard {
  return {
    id: `${id}:recognition`,
    kind: "recognition",
    sourceType: "word",
    wordBookId: "b1",
    word: {
      id,
      term,
      meaning,
      reading: "",
      example,
      exampleMeaning,
    } as unknown as DueCard["word"],
    preview: {} as DueCard["preview"],
  };
}

vi.mock("@/lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-client")>();
  return {
    ...actual,
    fetchDueWords: async () => ({
      cards: [
        card("w1", "脱出", "탈출", "ここから脱出する", "여기서 빠져나간다"),
        card("w2", "懸念", "걱정"),
      ],
    }),
    fetchDueCounts: async () => ({ total: 2, byBook: {} }),
    fetchDailyReviewed: async () => [],
  };
});

function setReducedMotion(on: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: on && query.includes("reduce"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

async function openSheet() {
  render(<ReviewSheet onClose={() => {}} onStats={() => {}} />);
  // 카드를 받을 때까지(가짜 시계를 잠깐 진짜처럼 돌린다)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  return screen.getByRole("button", { name: "카드 뒤집기" });
}

describe("휴대폰 복습 — 카드 뒤집기", () => {
  beforeEach(() => {
    window.localStorage.clear();
    // 랜덤 섞기를 끄고 받은 순서대로 본다.
    window.localStorage.setItem(
      "nyaki.app.review",
      JSON.stringify({ shuffle: false }),
    );
    vi.useFakeTimers({ shouldAdvanceTime: false });
    setReducedMotion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("지금 면이 반 바퀴 돌아 나간 뒤 뒷면이 반대쪽에서 돌아 나온다 — 도는 동안 누르면 무시", async () => {
    const face = await openSheet();
    expect(face).toHaveTextContent("脱出");

    fireEvent.click(face);
    // 나가는 중 — 아직 앞면, 뒷면 글은 없다
    expect(face).toHaveClass("flip-out", "to-back");
    expect(face).not.toHaveTextContent("탈출");
    fireEvent.click(face);

    act(() => {
      vi.advanceTimersByTime(160);
    });
    const back = screen.getByRole("button", { name: "카드 앞면 보기" });
    expect(back).toHaveClass("flip-in", "to-back");
    expect(back).not.toHaveClass("flip-out");
    expect(back).toHaveTextContent("탈출");

    // 들어오는 중에 또 누르면 무시
    fireEvent.click(back);
    expect(back).not.toHaveClass("flip-out");

    // 다 돌고 나면 앞면으로 — 반대로 돈다
    act(() => {
      vi.advanceTimersByTime(200);
    });
    fireEvent.click(back);
    expect(back).toHaveClass("flip-out", "to-front");
    act(() => {
      vi.advanceTimersByTime(160);
    });
    const front = screen.getByRole("button", { name: "카드 뒤집기" });
    expect(front).toHaveClass("flip-in", "to-front");
    expect(front).not.toHaveTextContent("탈출");
  });

  it("도는 중에 채점하면 그 뒤집기는 버리고 다음 카드는 앞면으로 바로 뒤집을 수 있다", async () => {
    const face = await openSheet();
    fireEvent.click(face);
    expect(face).toHaveClass("flip-out");

    fireEvent.click(screen.getByRole("button", { name: /외움/ }));
    act(() => {
      vi.advanceTimersByTime(400);
    });
    const next = screen.getByRole("button", { name: "카드 뒤집기" });
    expect(next).toHaveTextContent("懸念");
    expect(next).not.toHaveClass("flip-in");
    expect(next).not.toHaveClass("flip-out");

    fireEvent.click(next);
    expect(next).toHaveClass("flip-out", "to-back");
  });

  it("동작 줄이기면 움직임 없이 바로 뒤집힌다", async () => {
    setReducedMotion(true);
    const face = await openSheet();
    fireEvent.click(face);
    const back = screen.getByRole("button", { name: "카드 앞면 보기" });
    expect(back).toHaveTextContent("탈출");
    expect(back).not.toHaveClass("flip-out");
    expect(back).not.toHaveClass("flip-in");
    fireEvent.click(back);
    expect(
      screen.getByRole("button", { name: "카드 뒤집기" }),
    ).not.toHaveTextContent("탈출");
  });
});

describe("휴대폰 복습 — 예문 먼저 보기", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: false });
    setReducedMotion(true);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("처음엔 앞면에 일본어 예문을 보여 주고, 예문 뜻은 뒤집어야 보인다", async () => {
    window.localStorage.setItem(
      "nyaki.app.review",
      JSON.stringify({ shuffle: false }),
    );
    const face = await openSheet();
    expect(face).toHaveTextContent("ここから脱出する");
    expect(face).not.toHaveTextContent("여기서 빠져나간다");

    act(() => {
      fireEvent.click(face);
    });
    const back = screen.getByRole("button", { name: "카드 앞면 보기" });
    expect(back).toHaveTextContent("여기서 빠져나간다");
    // 앞면의 예문 줄은 뒤집으면 빠지고 아래 예문 칸에 한 번만 나온다.
    expect(back.querySelector(".nyk-review-front-example")).toBeNull();
    expect(back.querySelectorAll(".nyk-review-example-ja")).toHaveLength(1);
  });

  it("끄면 앞면에는 단어만", async () => {
    window.localStorage.setItem(
      "nyaki.app.review",
      JSON.stringify({ shuffle: false, exampleFront: false }),
    );
    const face = await openSheet();
    expect(face).toHaveTextContent("脱出");
    expect(face).not.toHaveTextContent("ここから脱出する");
  });
});

describe("휴대폰 복습 — 즐겨찾기", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(
      "nyaki.app.review",
      JSON.stringify({ shuffle: false }),
    );
    vi.useFakeTimers({ shouldAdvanceTime: false });
    setReducedMotion(false);
    updateWord.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("카드 오른쪽 위 ☆를 누르면 ★로 바뀌고, 카드는 뒤집지 않고 즐겨찾기만 켜서 보낸다", async () => {
    updateWord.mockResolvedValue({ id: "w1" });
    await openSheet();
    const star = screen.getByRole("button", { name: "즐겨찾기" });
    expect(star).toHaveAttribute("aria-pressed", "false");
    expect(star).toHaveTextContent("☆");

    await act(async () => {
      fireEvent.click(star);
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(star).toHaveAttribute("aria-pressed", "true");
    expect(star).toHaveTextContent("★");
    // 카드는 그대로 앞면
    expect(screen.getByRole("button", { name: "카드 뒤집기" })).not.toHaveClass(
      "flip-out",
    );
    // 단어의 다른 칸은 실려 온 그대로, 즐겨찾기만 켠다
    expect(updateWord).toHaveBeenCalledWith(
      "b1",
      "w1",
      expect.objectContaining({
        term: "脱出",
        meaning: "탈출",
        example: "ここから脱出する",
        exampleMeaning: "여기서 빠져나간다",
        isBookmarked: true,
      }),
    );
  });

  it("못 보내면 ☆로 되돌린다", async () => {
    updateWord.mockRejectedValue(new Error("network"));
    await openSheet();
    const star = screen.getByRole("button", { name: "즐겨찾기" });

    await act(async () => {
      fireEvent.click(star);
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(updateWord).toHaveBeenCalledTimes(1);
    expect(star).toHaveAttribute("aria-pressed", "false");
    expect(star).toHaveTextContent("☆");
  });
});
