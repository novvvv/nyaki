import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MinimalHome } from "./minimal-home";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

/**
 * 미니멀 스킨 첫 화면 — 오늘 복습 하나만.
 * 지키는 것: 복습할 수 · 테스트 시작 · 연습 모드만 있고, 출석 · 그래프는 없다.
 */
describe("MinimalHome", () => {
  it("복습할 카드가 있으면 수와 테스트 시작 · 연습 모드만 보인다", () => {
    render(<MinimalHome due={61} />);
    expect(screen.getByText("61")).toBeInTheDocument();
    expect(screen.getByText("오늘 복습할 카드")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "테스트 시작" })).toHaveAttribute(
      "href",
      "/review",
    );
    expect(screen.getByRole("link", { name: "연습 모드" })).toHaveAttribute(
      "href",
      "/review/practice",
    );
    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(screen.queryByText(/출석/)).not.toBeInTheDocument();
  });

  it("다 봤으면 테스트 시작 대신 연습 모드로 넘겨 보기만", () => {
    render(<MinimalHome due={0} />);
    expect(screen.getByText("오늘은 복습할 단어가 없다냥")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "테스트 시작" })).toBeNull();
    expect(
      screen.getByRole("link", { name: "연습 모드로 넘겨 보기" }),
    ).toBeInTheDocument();
  });

  it("세는 동안은 –", () => {
    render(<MinimalHome due={null} />);
    expect(screen.getByText("–")).toBeInTheDocument();
    expect(screen.getByText("복습할 카드를 세는 중…")).toBeInTheDocument();
  });
});
