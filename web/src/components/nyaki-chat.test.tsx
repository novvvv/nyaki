import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

/**
 * 냐키에게 물어보기 — 진짜 AI가 아니라 적어 둔 질문 버튼과 답이다.
 * 지키는 것: 열면 인사와 주제, 주제 → 질문을 고르면 그 답(과 링크),
 * 이미 물은 질문은 버튼에서 빠짐, Esc로 닫으면 초점이 버튼으로 돌아감.
 */

vi.mock("@/lib/nyaki-skin", () => ({
  useNyakiImage: () => (mood: string) => `/nyaki/default/${mood}.webp`,
  useNyakiSkin: () => "default",
}));
vi.mock("@/lib/site-skin", () => ({
  useSiteSkin: () => "minimal",
}));

import { NyakiChat, TOPICS } from "./nyaki-chat";

const WAIT = { timeout: 2000 };

describe("NyakiChat", () => {
  it("버튼을 누르면 냐키가 인사하고 주제를 보여 준다", async () => {
    const user = userEvent.setup();
    render(<NyakiChat />);

    await user.click(screen.getByRole("button", { name: "냐키에게 물어보기" }));

    const dialog = screen.getByRole("dialog", { name: "냐키" });
    expect(within(dialog).getByText("안녕하세요, 냐키예요.")).toBeTruthy();
    for (const topic of TOPICS) {
      expect(
        within(dialog).getByRole("button", { name: topic.label }),
      ).toBeTruthy();
    }
  });

  it("주제와 질문을 고르면 적어 둔 답과 링크를 보여 준다", async () => {
    const user = userEvent.setup();
    render(<NyakiChat />);
    await user.click(screen.getByRole("button", { name: "냐키에게 물어보기" }));

    await user.click(screen.getByRole("button", { name: "사용 방법" }));
    const question = await screen.findByRole(
      "button",
      { name: "단어를 받아 올 수도 있어요?" },
      WAIT,
    );
    await user.click(question);

    expect(
      await screen.findByText(/'내 단어장에 담기'를 누르면/, undefined, WAIT),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "다운로드 가기" }).getAttribute("href"),
    ).toBe("/downloads");
    // 이미 물은 질문은 다시 버튼으로 나오지 않고, 다른 주제로 돌아갈 수 있다.
    expect(
      screen.queryByRole("button", { name: "단어를 받아 올 수도 있어요?" }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "다른 주제" })).toBeTruthy();
  });

  it("Esc로 닫으면 대화창이 사라지고 초점이 버튼으로 돌아간다", async () => {
    const user = userEvent.setup();
    render(<NyakiChat />);
    await user.click(screen.getByRole("button", { name: "냐키에게 물어보기" }));
    expect(screen.getByRole("dialog")).toBeTruthy();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    const button = screen.getByRole("button", { name: "냐키에게 물어보기" });
    expect(document.activeElement).toBe(button);
  });
});
