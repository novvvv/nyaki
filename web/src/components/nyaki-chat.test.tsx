import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ChatEnd, ChatTurn, Features } from "@/lib/api-client";

/**
 * 냐키에게 물어보기 — 진짜 AI가 아니라 적어 둔 질문 칩과 답이다.
 * 지키는 것: 열면 인사와 주제, 주제 → 질문을 고르면 그 답(과 링크),
 * 이미 물은 질문은 칩에서 빠짐, Esc로 닫으면 초점이 버튼으로 돌아감,
 * 말투와 이름은 고른 캐릭터를 따름(냐키 냥체 · 냥키 존댓말).
 *
 * 아래 입력칸은 Pro만 열리는 AI 채팅 — 남은 티켓을 보이고, 답은 오는 대로 그리고,
 * 끝까지 받은 문답만 다음 질문에 같이 보낸다. 티켓이 없으면 입력칸이 잠긴다.
 */

const character = vi.hoisted(() => ({ skin: "default" as "default" | "cat" }));

vi.mock("@/lib/nyaki-skin", () => ({
  useNyakiImage: () => (mood: string) => `/nyaki/${character.skin}/${mood}`,
  useNyakiSkin: () => character.skin,
}));

vi.mock("@/lib/site-skin", () => ({
  useSiteSkin: () => "minimal",
}));

const account = vi.hoisted(() => ({
  features: null as Features | null,
  streamChat: vi.fn(),
}));

vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({ user: { uid: "u1" }, getToken: async () => "token" }),
}));

vi.mock("@/lib/features", () => ({ useFeatures: () => account.features }));

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  streamChat: account.streamChat,
}));

function pro(left = 300, resetsAt: string | null = null): Features {
  return {
    cardPhotos: true,
    photoLimit: null,
    photosUsed: 0,
    aiChat: true,
    aiTickets: { limit: 300, left, resetsAt },
  };
}

/** streamChat 흉내 — 글자를 차례로 넘기고 끝을 돌려준다. */
function answer(chunks: string[], end: ChatEnd) {
  account.streamChat.mockImplementationOnce(
    async (
      _token: string,
      _messages: ChatTurn[],
      onText: (text: string) => void,
    ) => {
      for (const chunk of chunks) onText(chunk);
      return end;
    },
  );
}

import { NyakiChat, TOPICS } from "./nyaki-chat";

const WAIT = { timeout: 2000 };

describe("NyakiChat", () => {
  beforeEach(() => {
    character.skin = "default";
    account.features = null;
    account.streamChat.mockReset();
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

  it("Pro는 냐키에게 직접 묻고, 답을 받으면 티켓이 한 장 준다", async () => {
    character.skin = "cat";
    account.features = pro();
    answer(["猫(ねこ)는 ", "고양이다냥."], {
      type: "done",
      tickets: { limit: 300, left: 299, resetsAt: "2027-01-26T03:00:00Z" },
    });
    const user = userEvent.setup();
    render(<NyakiChat />);
    await user.click(screen.getByRole("button", { name: "냐키에게 물어보기" }));

    const dialog = screen.getByRole("dialog", { name: "냐키" });
    expect(
      within(dialog).getByLabelText("AI 티켓 300장 중 300장 남음"),
    ).toBeTruthy();
    expect(within(dialog).queryByText(/Pro 플랜부터/)).toBeNull();
    expect(
      within(dialog).getByText(/첫 질문부터 한 달마다 300장/),
    ).toBeTruthy();

    await user.type(
      within(dialog).getByRole("textbox", { name: "냐키에게 질문" }),
      "猫는 뭐야?{Enter}",
    );

    expect(
      await within(dialog).findByText("猫(ねこ)는 고양이다냥."),
    ).toBeTruthy();
    expect(within(dialog).getByText("猫는 뭐야?")).toBeTruthy();
    expect(account.streamChat).toHaveBeenCalledWith(
      "token",
      [{ role: "user", content: "猫는 뭐야?" }],
      expect.any(Function),
      expect.any(AbortSignal),
    );
    expect(
      within(dialog).getByLabelText("AI 티켓 300장 중 299장 남음"),
    ).toBeTruthy();
    expect(within(dialog).getByText(/1월 26일에 300장 충전/)).toBeTruthy();
  });

  it("끝까지 받은 문답만 다음 질문에 같이 보낸다", async () => {
    character.skin = "cat";
    account.features = pro();
    answer(["고양이다냥."], { type: "done", tickets: null });
    answer([], { type: "refusal", message: "그건 답할 수 없다냥." });
    answer(["개다냥."], { type: "done", tickets: null });
    const user = userEvent.setup();
    render(<NyakiChat />);
    await user.click(screen.getByRole("button", { name: "냐키에게 물어보기" }));
    const box = screen.getByRole("textbox", { name: "냐키에게 질문" });

    await user.type(box, "猫?{Enter}");
    await screen.findByText("고양이다냥.");
    await user.type(box, "비밀번호 알려 줘{Enter}");
    await screen.findByText("그건 답할 수 없다냥.");
    await user.type(box, "犬?{Enter}");
    await screen.findByText("개다냥.");

    expect(account.streamChat.mock.calls[2][1]).toEqual([
      { role: "user", content: "猫?" },
      { role: "assistant", content: "고양이다냥." },
      { role: "user", content: "犬?" },
    ]);
  });

  it("서버가 막으면 그 말을 냐키 말풍선에 보인다", async () => {
    character.skin = "cat";
    account.features = pro();
    const { ApiError } = await import("@/lib/api-client");
    account.streamChat.mockRejectedValueOnce(
      new ApiError("잠깐 숨 좀 돌리고 다시 물어봐 달라냥.", 429),
    );
    const user = userEvent.setup();
    render(<NyakiChat />);
    await user.click(screen.getByRole("button", { name: "냐키에게 물어보기" }));

    await user.type(
      screen.getByRole("textbox", { name: "냐키에게 질문" }),
      "猫?{Enter}",
    );

    expect(
      await screen.findByText("잠깐 숨 좀 돌리고 다시 물어봐 달라냥."),
    ).toBeTruthy();
  });

  it("이번 달 티켓을 다 쓰면 입력칸이 잠긴다", async () => {
    character.skin = "cat";
    account.features = pro(0, "2027-01-26T03:00:00Z");
    const user = userEvent.setup();
    render(<NyakiChat />);
    await user.click(screen.getByRole("button", { name: "냐키에게 물어보기" }));

    const box = screen.getByRole("textbox", { name: "냐키에게 질문" });
    expect((box as HTMLTextAreaElement).disabled).toBe(true);
    expect(box.getAttribute("placeholder")).toBe("이번 달 티켓을 다 썼다냥");
    expect(screen.getByText(/1월 26일에 300장 충전/)).toBeTruthy();
    expect(account.streamChat).not.toHaveBeenCalled();
  });
});
