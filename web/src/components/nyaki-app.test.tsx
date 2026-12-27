import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ChatEntry } from "@/lib/api-client";

/**
 * 휴대폰 냐키(nyaki.kr/app) — 맥 채팅을 본뜬 화면.
 * 지키는 것: 서버 기록(맥에서 읽은 글 · 문답 · 단어 알림)을 오래된 것부터 그리고,
 * 물으면 앞 대화와 함께 보내 답을 받은 뒤 기록에 남긴다. 읽은 글에 "물어보기"를 누르면
 * 그 글을 붙여 묻는다. 지우기는 서버에서도 지운다. 기록을 못 받으면 다시 불러올 수 있다.
 * 고양이를 누르면 쓰다듬기를 한 번 알린다.
 */

const listChatEntries = vi.fn();
const streamChat = vi.fn();
const saveChatAsk = vi.fn();
const deleteChatEntry = vi.fn();
const petNyaki = vi.fn();
const push = vi.fn();

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  listChatEntries: (...args: unknown[]) => listChatEntries(...args),
  streamChat: (...args: unknown[]) => streamChat(...args),
  saveChatAsk: (...args: unknown[]) => saveChatAsk(...args),
  deleteChatEntry: (...args: unknown[]) => deleteChatEntry(...args),
  petNyaki: (...args: unknown[]) => petNyaki(...args),
}));

vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({ getToken: async () => "test-token", user: { uid: "u1" } }),
}));

// 티켓 찢기 · 받기 움직임은 그리지 않는다(브라우저의 동작 줄이기 확인이 테스트 환경에 없다).
vi.mock("@/components/ticket-burst", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ticket-burst")>()),
  burstTicket: vi.fn(),
  gainTicket: vi.fn(() => ({ landsIn: 0, remove: () => {} })),
}));

vi.mock("@/lib/features", () => ({
  useFeatures: () => ({
    cardPhotos: true,
    photoLimit: 10,
    photosUsed: 0,
    plan: "free",
    aiChat: true,
    aiTickets: { limit: 30, left: 7, monthly: 0, resetsAt: null },
  }),
}));

vi.mock("@/lib/vocab-store", () => ({
  useVocab: () => ({ wordBooks: [{ id: "b1", title: "애니" }] }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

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

import { NyakiApp } from "@/components/nyaki-app";

function entry(overrides: Partial<ChatEntry>): ChatEntry {
  return {
    id: "entry-0001",
    kind: "read",
    createdAt: "2026-12-27T03:00:00.000Z",
    text: "",
    translation: null,
    sourceLang: null,
    photoUrl: null,
    photoRemoved: false,
    question: null,
    quote: null,
    prompt: null,
    added: [],
    ...overrides,
  };
}

const READ = entry({
  id: "read-0001",
  text: "生意気な妹を",
  translation: "건방진 여동생을",
  sourceLang: "ja",
  photoUrl: "https://photos.example/r1.png",
});

const ASK = entry({
  id: "ask-old-0001",
  kind: "ask",
  createdAt: "2026-12-27T04:00:00.000Z",
  text: "**와카라세테**라고 읽는다냥.",
  question: "읽는 법?",
  prompt: "화면에서 읽은 글:\nわからせて\n\n읽는 법?",
});

beforeEach(() => {
  vi.clearAllMocks();
  listChatEntries.mockResolvedValue([READ, ASK]);
  saveChatAsk.mockImplementation(async (_token, input) => input);
  deleteChatEntry.mockResolvedValue(undefined);
  petNyaki.mockResolvedValue({
    granted: 0,
    quests: {},
    tickets: { limit: 30, left: 7, monthly: 0, resetsAt: null },
  });
  streamChat.mockImplementation(async (_token, _messages, onText) => {
    onText("알다의 ");
    onText("사역형이다냥.");
    return {
      type: "done",
      tickets: { limit: 30, left: 6, monthly: 0, resetsAt: null },
    };
  });
});

describe("휴대폰 냐키", () => {
  it("맥에서 읽은 글과 지난 문답을 서버 기록대로 그린다", async () => {
    render(<NyakiApp />);
    expect(await screen.findByText("生意気な妹を")).toBeInTheDocument();
    expect(screen.getByText("건방진 여동생을")).toBeInTheDocument();
    expect(screen.getByAltText("고른 화면")).toHaveAttribute(
      "src",
      READ.photoUrl,
    );
    expect(screen.getByText("읽는 법?")).toBeInTheDocument();
    // 답의 **굵게**는 기호 없이 굵은 글씨로
    expect(screen.getByText("와카라세테").tagName).toBe("B");
    expect(screen.getByLabelText("AI 티켓 7장 남음")).toBeInTheDocument();
  });

  it("물으면 앞 대화와 함께 보내고, 받은 답을 기록에 남긴다", async () => {
    const user = userEvent.setup();
    render(<NyakiApp />);
    await screen.findByText("읽는 법?");

    await user.type(screen.getByLabelText("냐키에게 질문"), "わからせる는?");
    await user.click(screen.getByRole("button", { name: "보내기" }));

    expect(await screen.findByText("알다의 사역형이다냥.")).toBeInTheDocument();
    const [, messages] = streamChat.mock.calls[0];
    expect(messages).toEqual([
      { role: "user", content: ASK.prompt },
      { role: "assistant", content: ASK.text },
      { role: "user", content: "わからせる는?" },
    ]);
    await waitFor(() => expect(saveChatAsk).toHaveBeenCalledTimes(1));
    expect(saveChatAsk.mock.calls[0][1]).toMatchObject({
      question: "わからせる는?",
      prompt: "わからせる는?",
      quote: null,
      text: "알다의 사역형이다냥.",
    });
    expect(saveChatAsk.mock.calls[0][1].id).toMatch(/^ask-/);
    expect(screen.getByLabelText("AI 티켓 6장 남음")).toBeInTheDocument();
  });

  it("읽은 글에 물어보기를 누르면 그 글을 붙여 기본 질문으로 묻는다", async () => {
    const user = userEvent.setup();
    render(<NyakiApp />);
    await screen.findByText("生意気な妹を");

    await user.click(screen.getByRole("button", { name: "물어보기" }));
    expect(screen.getByLabelText("냐키에게 질문")).toHaveValue(
      "이게 무슨 뜻이야?",
    );
    expect(screen.getByText("읽은 글")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "보내기" }));
    await waitFor(() => expect(saveChatAsk).toHaveBeenCalledTimes(1));
    const input = saveChatAsk.mock.calls[0][1];
    expect(input.quote).toBe("生意気な妹を");
    expect(input.prompt).toBe(
      "화면에서 읽은 글:\n生意気な妹を\n번역:\n건방진 여동생을\n\n이게 무슨 뜻이야?",
    );
  });

  it("지우기는 서버 기록에서도 지운다", async () => {
    const user = userEvent.setup();
    render(<NyakiApp />);
    const question = await screen.findByText("읽는 법?");
    expect(question).toBeInTheDocument();

    const answer = screen.getByText("와카라세테").closest("li");
    await user.click(
      within(answer as HTMLElement).getByRole("button", { name: "지우기" }),
    );
    expect(screen.queryByText("읽는 법?")).not.toBeInTheDocument();
    expect(deleteChatEntry).toHaveBeenCalledWith("test-token", ASK.id);
  });

  it("기록을 못 받으면 안내와 다시 불러오기", async () => {
    const user = userEvent.setup();
    const { ApiError } = await import("@/lib/api-client");
    listChatEntries.mockRejectedValueOnce(new ApiError("서버가 쉬는 중", 503));
    render(<NyakiApp />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "기록을 못 불러왔다냥.",
    );

    await user.click(screen.getByRole("button", { name: "다시 불러오기" }));
    expect(await screen.findByText("生意気な妹を")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("고양이를 누르면 쓰다듬기를 한 번만 알린다", async () => {
    const user = userEvent.setup();
    render(<NyakiApp />);
    await screen.findByText("生意気な妹を");
    const cat = screen.getByRole("button", { name: "냐키 쓰다듬기" });
    await user.click(cat);
    await user.click(cat);
    await waitFor(() => expect(petNyaki).toHaveBeenCalledTimes(1));
    expect(cat).toHaveAttribute("data-mood", "happy");
  });

  it("읽은 글의 단어장에 추가는 마지막 단어장의 단어 추가 폼으로", async () => {
    const user = userEvent.setup();
    render(<NyakiApp />);
    await screen.findByText("生意気な妹を");
    await user.click(screen.getByRole("button", { name: "단어장에 추가" }));
    expect(push).toHaveBeenCalledWith("/word-books/b1/words/new");
    expect(
      JSON.parse(sessionStorage.getItem("nyaki.word.draft") ?? "{}"),
    ).toMatchObject({
      term: "生意気な妹を",
      ai: false,
    });
  });
});
