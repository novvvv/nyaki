import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { MemoryPoint } from "@/components/charts/memory-curve";

import { MinimalHomeView } from "./minimal-home";

vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({ getToken: async () => null }),
}));

/** 장기 기억 단 — 오늘 값 한 줄("장기 기억 N장")만 본다. */
function longTermLine(): string {
  const section = screen.getByRole("region", { name: "Long-term memory" });
  return (
    within(section).getByText(/장기 기억/, { selector: "p" }).textContent ?? ""
  );
}

const WITH_SPANS: MemoryPoint[] = [
  {
    date: "2026-12-22",
    ok: 4,
    cards: 6,
    long: 0,
    spans: { "5": 2, "14": 1, "30": 0 },
  },
  {
    date: "2026-12-23",
    ok: 5,
    cards: 6,
    long: 1,
    spans: { "5": 4, "14": 2, "30": 1 },
  },
];

describe("MinimalHomeView — 장기 기억 기준 칩", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("처음은 5일 기준이고, 칩을 누르면 기준과 값이 바뀌어 남는다", () => {
    render(<MinimalHomeView due={3} curve={WITH_SPANS} added={[]} />);

    expect(longTermLine()).toContain("장기 기억 4장");
    expect(screen.getByText("다음 복습이 5일 이상 남은 카드")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "5일+" }).getAttribute("aria-pressed"),
    ).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "30일+" }));

    expect(longTermLine()).toContain("장기 기억 1장");
    expect(screen.getByText("다음 복습이 30일 이상 남은 카드")).toBeTruthy();
    expect(window.localStorage.getItem("nyaki.home.longTermSpan")).toBe("30");
  });

  it("기준별 값을 안 보내는 예전 서버면 칩 없이 30일(long)로 그린다", () => {
    window.localStorage.setItem("nyaki.home.longTermSpan", "5");
    const old = WITH_SPANS.map(({ date, ok, cards, long }) => ({
      date,
      ok,
      cards,
      long,
    }));
    render(<MinimalHomeView due={0} curve={old} added={[]} />);

    expect(screen.queryByRole("button", { name: "5일+" })).toBeNull();
    expect(longTermLine()).toContain("장기 기억 1장");
    expect(screen.getByText("다음 복습이 30일 이상 남은 카드")).toBeTruthy();
  });
});

/** 오늘이 마지막 날인 날짜별 개수 — 가장 많았던 날은 사흘 전(9). */
function addedDays(): { date: string; count: number }[] {
  const counts = [1, 9, 0, 2, 3];
  return counts.map((count, i) => {
    const day = new Date();
    day.setDate(day.getDate() - (counts.length - 1 - i));
    const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
    return { date, count };
  });
}

describe("MinimalHomeView — 그래프 설정", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("처음은 가장 많았던 날을 안 보이고, 켜면 ‘MAX’ 이름표가 붙는다", () => {
    const { unmount } = render(
      <MinimalHomeView due={0} curve={[]} added={addedDays()} />,
    );
    const section = screen.getByRole("region", { name: "New words" });
    expect(within(section).queryByText("Max")).toBeNull();
    unmount();

    window.localStorage.setItem(
      "nyaki.dashboard.chart",
      JSON.stringify({ showPeak: true, days: 14 }),
    );
    render(<MinimalHomeView due={0} curve={[]} added={addedDays()} />);
    const again = screen.getByRole("region", { name: "New words" });
    expect(within(again).getByText("Max").parentElement?.textContent).toBe(
      "Max 9",
    );
    expect(within(again).getByText("최근 2주")).toBeTruthy();
  });
});

describe("MinimalHomeView — 그래프 고르기", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("앞으로 · 뒤로 대신 손잡이가 붙고, 아래 칩을 누르면 맨 뒤에 넣는다", () => {
    render(<MinimalHomeView due={0} curve={[]} added={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "그래프 고르기" }));

    expect(screen.queryByText(/앞으로/)).toBeNull();
    expect(
      screen.getByRole("button", { name: "장기 기억 옮기기" }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "+ 복습한 단어" }));
    expect(
      JSON.parse(
        window.localStorage.getItem("nyaki.dashboard.widgets") ?? "[]",
      ),
    ).toEqual(["long", "mastery", "added", "reviewed"]);
  });
});
