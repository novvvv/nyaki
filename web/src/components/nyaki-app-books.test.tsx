import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Folder, WordBook } from "@/lib/types";

/**
 * 휴대폰 냐키의 단어장 시트.
 * 지키는 것: 폴더 → 단어장 두 단계(폴더를 누르면 펼치고, 펼친 폴더는 기억한다),
 * 머리말 +로 단어장 · 폴더 만들기, 줄마다 ⋯로 이름 바꾸기 · 폴더 옮기기 · 지우기
 * (폴더를 지우면 안의 단어장도 지워진다고 먼저 말한다). 이름이 비면 보내지 않는다.
 * AI가 켜진 계정만 단어장 안에 '사진으로 넣기'(실험)가 있다.
 */

const createWordBook = vi.fn();
const updateWordBook = vi.fn();
const moveWordBook = vi.fn();
const deleteWordBook = vi.fn();
const createFolder = vi.fn();
const renameFolder = vi.fn();
const deleteFolder = vi.fn();
const fetchDueCounts = vi.fn();

const AT = "2026-12-01T00:00:00.000Z";

const FOLDERS: Folder[] = [
  { id: "f1", title: "JLPT", createdAt: AT, updatedAt: AT },
];

function book(id: string, title: string, folderId?: string): WordBook {
  return { id, title, folderId, createdAt: AT, updatedAt: AT, words: [] };
}

const BOOKS: WordBook[] = [
  book("b1", "N2", "f1"),
  book("b2", "N1", "f1"),
  book("b3", "애니 대사"),
];

vi.mock("@/lib/vocab-store", () => ({
  useVocab: () => ({
    wordBooks: BOOKS,
    folders: FOLDERS,
    summaries: {
      b1: { itemCount: 312, masteryRate: 64 },
      b2: { itemCount: 80, masteryRate: 10 },
      b3: { itemCount: 48, masteryRate: 31 },
    },
    loading: false,
    createWordBook,
    updateWordBook,
    moveWordBook,
    deleteWordBook,
    createFolder,
    renameFolder,
    deleteFolder,
  }),
}));

const getToken = async () => "test-token";
vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({ getToken }),
}));

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  fetchDueCounts: (...args: unknown[]) => fetchDueCounts(...args),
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

import { BooksSheet } from "@/components/nyaki-app-books";

function renderSheet() {
  const props = { onClose: vi.fn(), onReview: vi.fn(), onAddWord: vi.fn() };
  render(<BooksSheet {...props} />);
  return props;
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  fetchDueCounts.mockResolvedValue({ total: 13, byBook: { b1: 12, b3: 1 } });
  createWordBook.mockResolvedValue(book("b9", "새 단어장"));
  createFolder.mockResolvedValue({
    id: "f9",
    title: "새 폴더",
    createdAt: AT,
    updatedAt: AT,
  });
  updateWordBook.mockResolvedValue(undefined);
  moveWordBook.mockResolvedValue(undefined);
  deleteWordBook.mockResolvedValue(undefined);
  renameFolder.mockResolvedValue(undefined);
  deleteFolder.mockResolvedValue(undefined);
});

describe("휴대폰 단어장 시트", () => {
  it("폴더는 접혀 있다가 누르면 안의 단어장이 펼쳐지고, 다시 열어도 기억한다", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <BooksSheet onClose={vi.fn()} onReview={vi.fn()} onAddWord={vi.fn()} />,
    );
    expect(screen.getByText("애니 대사")).toBeInTheDocument();
    expect(screen.queryByText("N2")).not.toBeInTheDocument();

    const folder = screen.getByRole("button", { name: /^JLPT\s*2개$/ });
    expect(folder).toHaveAttribute("aria-expanded", "false");
    expect(within(folder).getByText("2개")).toBeInTheDocument();
    await user.click(folder);
    expect(folder).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("N2")).toBeInTheDocument();
    expect(await screen.findByText("복습 12")).toBeInTheDocument();

    unmount();
    renderSheet();
    expect(screen.getByText("N2")).toBeInTheDocument();
  });

  it("+로 폴더 안에 새 단어장을 만든다 — 이름이 비면 보내지 않는다", async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.click(screen.getByRole("button", { name: "새로 만들기" }));
    await user.click(screen.getByRole("button", { name: "만들기" }));
    expect(screen.getByText("이름을 적어 달라냥.")).toBeInTheDocument();
    expect(createWordBook).not.toHaveBeenCalled();

    await user.type(
      screen.getByRole("textbox", { name: "단어장 이름" }),
      " 드라마 ",
    );
    await user.click(screen.getByRole("radio", { name: "JLPT" }));
    await user.click(screen.getByRole("button", { name: "만들기" }));
    expect(createWordBook).toHaveBeenCalledWith({
      title: "드라마",
      folderId: "f1",
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("textbox", { name: "단어장 이름" }),
      ).not.toBeInTheDocument(),
    );
    // 넣은 폴더를 펼쳐 둔다
    expect(
      screen.getByRole("button", { name: /^JLPT\s*2개$/ }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("+에서 폴더를 고르면 폴더를 만든다", async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.click(screen.getByRole("button", { name: "새로 만들기" }));
    await user.click(screen.getByRole("radio", { name: "폴더" }));
    await user.type(
      screen.getByRole("textbox", { name: "폴더 이름" }),
      "애니{Enter}",
    );
    expect(createFolder).toHaveBeenCalledWith("애니");
  });

  it("⋯ → 이름 바꾸기는 이름과 설명만 보낸다", async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.click(screen.getByRole("button", { name: "애니 대사 고치기" }));
    await user.click(screen.getByRole("button", { name: "이름 바꾸기" }));
    const name = screen.getByRole("textbox", { name: "단어장 이름" });
    await user.clear(name);
    await user.type(name, "애니");
    await user.click(screen.getByRole("button", { name: "저장" }));
    expect(updateWordBook).toHaveBeenCalledWith("b3", {
      title: "애니",
      description: undefined,
    });
  });

  it("⋯ → 폴더 옮기기는 지금 폴더면 막고, 다른 곳을 고르면 옮긴다", async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.click(screen.getByRole("button", { name: "애니 대사 고치기" }));
    await user.click(screen.getByRole("button", { name: "폴더 옮기기" }));
    expect(screen.getByRole("button", { name: "옮기기" })).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: "JLPT" }));
    await user.click(screen.getByRole("button", { name: "옮기기" }));
    expect(moveWordBook).toHaveBeenCalledWith("b3", "f1");
  });

  it("폴더를 지우면 안의 단어장도 지워진다고 먼저 말한다", async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.click(screen.getByRole("button", { name: "JLPT 고치기" }));
    expect(
      screen.queryByRole("button", { name: "폴더 옮기기" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "지우기" }));
    expect(
      screen.getByText(
        "‘JLPT’ 폴더를 지울까냥? 안의 단어장 2개와 단어도 모두 지워진다냥.",
      ),
    ).toBeInTheDocument();
    expect(deleteFolder).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "지우기" }));
    expect(deleteFolder).toHaveBeenCalledWith("f1");
  });

  it("못 바꾸면 칸을 남기고 다시 해 달라고 한다", async () => {
    const user = userEvent.setup();
    deleteWordBook.mockRejectedValue(new Error("network"));
    renderSheet();
    await user.click(screen.getByRole("button", { name: "애니 대사 고치기" }));
    await user.click(screen.getByRole("button", { name: "지우기" }));
    expect(
      screen.getByText(
        "‘애니 대사’ 단어장을 지울까냥? 안의 단어 48개도 같이 지워진다냥.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "지우기" }));
    expect(
      await screen.findByText("못 바꿨다냥. 조금 뒤 다시 해 달라냥."),
    ).toBeInTheDocument();
  });

  it("AI가 켜져 있으면 단어장에서 '사진으로 넣기'를 열고, ‹로 그 단어장에 돌아온다", async () => {
    const user = userEvent.setup();
    render(
      <BooksSheet
        onClose={vi.fn()}
        onReview={vi.fn()}
        onAddWord={vi.fn()}
        canScan
      />,
    );
    await user.click(screen.getByText("애니 대사"));
    await user.click(
      screen.getByRole("button", { name: "사진으로 넣기 실험" }),
    );
    expect(
      screen.getByRole("dialog", { name: "사진으로 넣기" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "채팅으로 돌아가기" }));
    expect(
      screen.getByRole("dialog", { name: "애니 대사" }),
    ).toBeInTheDocument();
  });

  it("'사진으로 넣기'에서 돌아오면 복습할 수를 다시 받아 '이 단어장 복습하기'가 켜진다", async () => {
    fetchDueCounts
      .mockResolvedValueOnce({ total: 12, byBook: { b1: 12 } })
      .mockResolvedValueOnce({ total: 16, byBook: { b1: 12, b3: 4 } });
    const user = userEvent.setup();
    render(
      <BooksSheet
        onClose={vi.fn()}
        onReview={vi.fn()}
        onAddWord={vi.fn()}
        canScan
      />,
    );
    await user.click(screen.getByText("애니 대사"));
    expect(
      await screen.findByRole("button", { name: "이 단어장 복습하기 · 0" }),
    ).toBeDisabled();

    await user.click(
      screen.getByRole("button", { name: "사진으로 넣기 실험" }),
    );
    await user.click(screen.getByRole("button", { name: "채팅으로 돌아가기" }));

    expect(
      await screen.findByRole("button", { name: "이 단어장 복습하기 · 4" }),
    ).toBeEnabled();
    expect(fetchDueCounts).toHaveBeenCalledTimes(2);
  });

  it("AI가 꺼져 있으면 '사진으로 넣기'가 없다", async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.click(screen.getByText("애니 대사"));
    expect(
      screen.getByRole("button", { name: "단어 추가" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /사진으로 넣기/ }),
    ).not.toBeInTheDocument();
  });

  it("‹는 열린 칸부터 닫고, 그다음에 시트를 닫는다", async () => {
    const user = userEvent.setup();
    const props = renderSheet();
    await user.click(screen.getByRole("button", { name: "애니 대사 고치기" }));
    await user.click(screen.getByRole("button", { name: "채팅으로 돌아가기" }));
    expect(
      screen.queryByRole("button", { name: "이름 바꾸기" }),
    ).not.toBeInTheDocument();
    expect(props.onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "채팅으로 돌아가기" }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
