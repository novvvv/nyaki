import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 냐키에게 물어보기 — 진짜 AI가 아니라 적어 둔 질문 칩과 답이다.
 * 지키는 것: 열면 인사와 주제, 주제 → 질문을 고르면 그 답(과 링크),
 * 이미 물은 질문은 칩에서 빠짐, Esc로 닫으면 초점이 버튼으로 돌아감,
 * 말투와 이름은 고른 캐릭터를 따름(냐키 냥체 · 냥키 존댓말).
 */

const character = vi.hoisted(() => ({ skin: "default" as "default" | "cat" }));

vi.mock("@/lib/nyaki-skin", () => ({
  useNyakiImage: () => (mood: string) => `/nyaki/${character.skin}/${mood}`,
  useNyakiSkin: () => character.skin,
}));

vi.mock("@/lib/site-skin", () => ({
  useSiteSkin: () => "minimal",
}));

import { NyakiChat, TOPICS } from "./nyaki-chat";

const WAIT = { timeout: 2000 };

describe("NyakiChat", () => {
  beforeEach(() => {
    character.skin = "default";
  });

  it("버튼을 누르면 냥키가 인사하고 주제를 보여 준다", async () => {
    const user = userEvent.setup();
    render(<NyakiChat />);

    await user.click(screen.getByRole("button", { name: "냥키에게 물어보기" }));

    const dialog = screen.getByRole("dialog", { name: "냥키" });
    expect(within(dialog).getByText("안녕하세요, 냥키예요.")).toBeTruthy();
    for (const topic of TOPICS) {
      expect(
        within(dialog).getByRole("button", { name: topic.label }),
      ).toBeTruthy();
    }
    expect(
      within(dialog).getByText("냥키와 채팅은 Pro 플랜부터 할 수 있어요"),
    ).toBeTruthy();
  });

  it("주제와 질문을 고르면 적어 둔 답과 링크를 보여 준다", async () => {
    const user = userEvent.setup();
    render(<NyakiChat />);
    await user.click(screen.getByRole("button", { name: "냥키에게 물어보기" }));

    await user.click(screen.getByRole("button", { name: "사용 방법" }));
    const question = await screen.findByRole(
      "button",
      { name: "단어장은 어떻게 만들어요?" },
      WAIT,
    );
    await user.click(question);

    expect(
      await screen.findByText(/'새 단어장'을 누르세요/, undefined, WAIT),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "단어장 가기" }).getAttribute("href"),
    ).toBe("/word-books");
    // 이미 물은 질문은 다시 칩으로 나오지 않고, 다른 주제로 돌아갈 수 있다.
    expect(
      screen.queryByRole("button", { name: "단어장은 어떻게 만들어요?" }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "다른 주제" })).toBeTruthy();
  });

  it("하얀 고양이를 고르면 냐키가 냥체로 답한다", async () => {
    character.skin = "cat";
    const user = userEvent.setup();
    render(<NyakiChat />);
    await user.click(screen.getByRole("button", { name: "냐키에게 물어보기" }));

    const dialog = screen.getByRole("dialog", { name: "냐키" });
    expect(within(dialog).getByText("안녕, 냐키다냥.")).toBeTruthy();
    expect(
      within(dialog).getByText("냐키랑 채팅은 Pro 플랜부터 된다냥"),
    ).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "사용 방법" }));
    await user.click(
      await screen.findByRole(
        "button",
        { name: "단어장은 어떻게 만들어요?" },
        WAIT,
      ),
    );
    expect(
      await screen.findByText(/'새 단어장'을 눌러 달라냥/, undefined, WAIT),
    ).toBeTruthy();
  });

  it("처음부터 다시를 누르면 인사와 주제로 돌아간다", async () => {
    const user = userEvent.setup();
    render(<NyakiChat />);
    await user.click(screen.getByRole("button", { name: "냥키에게 물어보기" }));
    await user.click(screen.getByRole("button", { name: "요금제 · 계정" }));
    await screen.findByRole("button", { name: "다른 주제" }, WAIT);

    await user.click(screen.getByRole("button", { name: "처음부터 다시" }));

    const dialog = screen.getByRole("dialog", { name: "냥키" });
    expect(within(dialog).queryByText("요금제 · 계정")).toBeTruthy();
    expect(
      within(dialog).queryByRole("button", { name: "다른 주제" }),
    ).toBeNull();
    expect(within(dialog).getAllByText("안녕하세요, 냥키예요.")).toHaveLength(
      1,
    );
  });

  it("Esc로 닫으면 대화창이 사라지고 초점이 버튼으로 돌아간다", async () => {
    const user = userEvent.setup();
    render(<NyakiChat />);
    await user.click(screen.getByRole("button", { name: "냥키에게 물어보기" }));
    expect(screen.getByRole("dialog")).toBeTruthy();

    await user.keyboard("{Escape}");

    // 접히는 동안에는 화면 읽기에서 빠지고, 움직임이 끝나면 창이 없어진다.
    expect(screen.queryByRole("dialog")).toBeNull();
    const button = screen.getByRole("button", { name: "냥키에게 물어보기" });
    expect(document.activeElement).toBe(button);
    await waitFor(() =>
      expect(document.querySelector('[data-state="closing"]')).toBeNull(),
    );
  });
});
