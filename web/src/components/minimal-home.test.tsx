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
