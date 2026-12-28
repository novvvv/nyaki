import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ScannedWord } from "@/lib/api-client";
import type { Word, WordBook } from "@/lib/types";

/**
 * 휴대폰 단어장의 '사진으로 넣기'(실험).
 * 지키는 것: 사진을 고르면 줄여서 냐키에게 보내고(남은 티켓은 머리말로), 읽은 단어를 확인 목록으로 보인다.
 * 넣을 단어장에 이미 있는 단어 · 뜻이 없는 단어는 처음에 빠져 있다(뜻을 적으면 고른다).
 * 고른 것만 넣고, 못 넣은 줄은 남겨 다시 넣게 한다. 못 읽으면 서버 말을 보이고 다시 고르게 한다.
 */

const AT = "2026-12-01T00:00:00.000Z";

function word(term: string): Word {
  return {
    id: `w-${term}`,
    wordBookId: "b1",
    term,
    meaning: "뜻",
    createdAt: AT,
    updatedAt: AT,
  } as Word;
}

const BOOKS: WordBook[] = [
  {
    id: "b1",
    title: "N2",
    createdAt: AT,
    updatedAt: AT,
    words: [word("脱出")],
  },
  {
    id: "b2",
    title: "애니 대사",
    createdAt: AT,
    updatedAt: AT,
    words: [word("懸念")],
  },
];

const createWord = vi.fn();
vi.mock("@/lib/vocab-store", () => ({
  useVocab: () => ({ wordBooks: BOOKS, createWord }),
}));

const getToken = async () => "test-token";
vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({ getToken }),
}));

const scanWordPage = vi.fn();
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  scanWordPage: (...args: unknown[]) => scanWordPage(...args),
}));

const shrinkScanPhoto = vi.fn();
vi.mock("@/lib/photo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/photo")>()),
  shrinkScanPhoto: (...args: unknown[]) => shrinkScanPhoto(...args),
  blobToBase64: async () => "c2hydW5r",
}));

import { ApiError } from "@/lib/api-client";
import { ScanSheet } from "@/components/nyaki-app-scan";

const TICKETS = {
  plan: "pro",
  limit: 300,
  left: 41,
  monthly: 100,
  resetsAt: null,
};

const READ: ScannedWord[] = [
  {
    word: "脱出",
    reading: "だっしゅつ",
    meaning: "탈출",
    example: "",
    exampleMeaning: "",
    exampleTerm: "",
  },
  {
    word: "懸念",
    reading: "けねん",
    meaning: "걱정, 우려",
    example: "事故の懸念がある。",
    exampleMeaning: "사고 우려가 있다.",
    exampleTerm: "懸念",
  },
  {
    word: "遂行",
    reading: "すいこう",
    meaning: "",
    example: "",
    exampleMeaning: "",
    exampleTerm: "",
  },
];

function renderSheet() {
  const props = { onClose: vi.fn(), onTickets: vi.fn() };
  render(<ScanSheet bookId="b1" {...props} />);
  return props;
}

/** 사진을 고른다 — 고르는 칸은 숨어 있고 [사진 찍기 · 고르기]가 연다. */
function choosePhoto() {
  const file = new File(["photo"], "page.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByLabelText("단어장 사진"), {
    target: { files: [file] },
  });
  return file;
}

function checkbox(term: string) {
  return screen.getByRole("checkbox", { name: `${term} 넣기` });
}

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => "blob:page");
  URL.revokeObjectURL = vi.fn();
  shrinkScanPhoto.mockResolvedValue(
    new Blob(["small"], { type: "image/jpeg" }),
  );
  scanWordPage.mockResolvedValue({ words: READ, tickets: TICKETS });
  createWord.mockResolvedValue(undefined);
});

describe("사진으로 넣기", () => {
  it("사진을 줄여 보내고, 읽은 단어를 골라 고쳐서 연 단어장에 넣는다", async () => {
    const user = userEvent.setup();
    const props = renderSheet();
    expect(
      screen.getByRole("dialog", { name: "사진으로 넣기" }),
    ).toBeInTheDocument();
    expect(screen.getByText("실험")).toBeInTheDocument();
    expect(screen.getByText(/티켓 1장을 쓴다냥/)).toBeInTheDocument();

    const file = choosePhoto();
    expect(
      await screen.findByText("3개 읽었다냥 · 1개 고름"),
    ).toBeInTheDocument();
    expect(shrinkScanPhoto).toHaveBeenCalledWith(file);
    expect(scanWordPage).toHaveBeenCalledWith("test-token", {
      data: "c2hydW5r",
      mediaType: "image/jpeg",
    });
    expect(props.onTickets).toHaveBeenCalledWith(TICKETS);
    expect(screen.getByText(/잘못 읽을 수 있다냥/)).toBeInTheDocument();

    // 이미 있는 단어는 빼 두고, 뜻이 없는 단어는 고를 수 없다
    expect(checkbox("脱出")).not.toBeChecked();
    expect(screen.getByText("이미 있음")).toBeInTheDocument();
    expect(checkbox("懸念")).toBeChecked();
    expect(checkbox("遂行")).toBeDisabled();

    // 줄을 눌러 뜻을 적으면 고른다
    await user.click(screen.getByRole("button", { name: /遂行/ }));
    await user.type(screen.getByLabelText("뜻"), "수행");
    expect(checkbox("遂行")).toBeChecked();
    await user.click(screen.getByRole("button", { name: "다 고쳤다" }));

    await user.click(screen.getByRole("button", { name: "2개 넣기" }));
    expect(
      await screen.findByText("2개를 ‘N2’에 넣었다냥!"),
    ).toBeInTheDocument();
    expect(createWord.mock.calls).toEqual([
      [
        "b1",
        {
          term: "懸念",
          meaning: "걱정, 우려",
          pronunciation: "けねん",
          example: "事故の懸念がある。",
          exampleMeaning: "사고 우려가 있다.",
        },
      ],
      [
        "b1",
        {
          term: "遂行",
          meaning: "수행",
          pronunciation: "すいこう",
          example: undefined,
          exampleMeaning: undefined,
        },
      ],
    ]);

    await user.click(screen.getByRole("button", { name: "단어장 보기" }));
    expect(props.onClose).toHaveBeenCalledWith("b1");
  });

  it("넣을 단어장을 바꾸면 그 단어장에 이미 있는 단어를 빼고 그 단어장에 넣는다", async () => {
    const user = userEvent.setup();
    const props = renderSheet();
    choosePhoto();
    await screen.findByText("3개 읽었다냥 · 1개 고름");

    await user.selectOptions(screen.getByLabelText("넣을 단어장"), "b2");
    expect(checkbox("懸念")).not.toBeChecked();
    expect(screen.getByText("3개 읽었다냥 · 0개 고름")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "모두 고르기" }));
    expect(checkbox("脱出")).toBeChecked();
    expect(checkbox("懸念")).toBeChecked();
    await user.click(screen.getByRole("button", { name: "2개 넣기" }));
    await screen.findByText("2개를 ‘애니 대사’에 넣었다냥!");
    expect(createWord.mock.calls.map(([bookId]) => bookId)).toEqual([
      "b2",
      "b2",
    ]);

    await user.click(screen.getByRole("button", { name: "단어장 보기" }));
    expect(props.onClose).toHaveBeenCalledWith("b2");
  });

  it("못 읽으면 서버 말을 보이고 다시 고르게 한다", async () => {
    scanWordPage.mockRejectedValue(
      new ApiError("사진에서 단어를 찾지 못했어요. 티켓은 그대로예요.", 422),
    );
    const props = renderSheet();
    choosePhoto();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "사진에서 단어를 찾지 못했어요",
    );
    expect(
      screen.getByRole("button", { name: "사진 찍기 · 고르기" }),
    ).toBeInTheDocument();
    expect(props.onTickets).not.toHaveBeenCalled();
    expect(createWord).not.toHaveBeenCalled();
  });

  it("못 넣은 줄만 남겨 다시 넣게 하고, 다 넣으면 합쳐 알린다", async () => {
    const user = userEvent.setup();
    scanWordPage.mockResolvedValue({
      words: [READ[1], { ...READ[2], meaning: "수행" }],
      tickets: TICKETS,
    });
    createWord
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("network"));
    renderSheet();
    choosePhoto();
    await screen.findByText("2개 읽었다냥 · 2개 고름");

    await user.click(screen.getByRole("button", { name: "2개 넣기" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "1개는 못 넣었다냥",
    );
    expect(screen.queryByRole("checkbox", { name: "懸念 넣기" })).toBeNull();
    expect(checkbox("遂行")).toBeChecked();

    await user.click(screen.getByRole("button", { name: "1개 넣기" }));
    await waitFor(() => expect(createWord).toHaveBeenCalledTimes(3));
    expect(
      await screen.findByText("2개를 ‘N2’에 넣었다냥!"),
    ).toBeInTheDocument();
  });
});
