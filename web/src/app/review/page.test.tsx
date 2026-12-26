import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DueCard, DueWords } from "@/lib/api-client";
import type { Word } from "@/lib/types";

/**
 * 복습 세션의 흐름.
 *
 * 여기서 지키는 것은 **한 카드는 세션에서 한 번만 나온다**와 **진행 표시의
 * 분모가 고정된다**이다. 예전에는 학습 단계를 켜면 채점한 카드를 대기열 뒤에
 * 다시 붙여서, 풀수록 전체 개수가 늘고 끝이 보이지 않았다.
 */

const pushGrades = vi.fn().mockResolvedValue({
  applied: 0,
  skipped: 0,
  missing: 0,
});
const fetchDueWords = vi.fn();
const fetchDueCounts = vi.fn();
const setClozeNoteBookmark = vi.fn().mockResolvedValue({});
const updateWord = vi.fn().mockResolvedValue({});

vi.mock("@/lib/api-client", () => ({
  fetchDueWords: (...args: unknown[]) => fetchDueWords(...args),
  fetchDueCounts: (...args: unknown[]) => fetchDueCounts(...args),
  pushGrades: (...args: unknown[]) => pushGrades(...args),
  pushGradesBeacon: vi.fn(),
  setClozeNoteBookmark: (...args: unknown[]) => setClozeNoteBookmark(...args),
}));

vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({ getToken: async () => "test-token", user: { uid: "u1" } }),
}));

// 폴더 묶음 테스트가 바꿔 끼운다. 기본은 폴더 없이 단어장 둘.
const DEFAULT_BOOKS = [
  { id: "b1", title: "냐키", words: [] },
  { id: "b2", title: "비어있음", words: [] },
];
let mockBooks: {
  id: string;
  title: string;
  words: never[];
  folderId?: string;
}[] = DEFAULT_BOOKS;
let mockFolders: { id: string; title: string }[] = [];

vi.mock("@/lib/vocab-store", () => ({
  useVocab: () => ({
    wordBooks: mockBooks,
    folders: mockFolders,
    updateWord: (...args: unknown[]) => updateWord(...args),
  }),
}));

const NOW = "2026-09-24T00:00:00.000Z";

function word(id: string, term: string): Word {
  return {
    id,
    wordBookId: "b1",
    term,
    meaning: `${term} 뜻`,
    memorizationStatus: "unmemorized",
    isBookmarked: false,
    tags: [],
    srsIntervalDays: 0,
    srsLearningStep: null,
    createdAt: NOW,
    updatedAt: NOW,
    isDeleted: false,
  };
}

/** 학습 단계를 켠 상태를 흉내 낸다 — 모름 1분, 외움 10분. */
function dueWords(
  words: Word[],
  kind: DueCard["kind"] = "recognition",
): DueWords {
  return {
    cards: words.map((word) => ({
      id: `${word.id}:${kind}`,
      kind,
      sourceType: "word" as const,
      wordBookId: word.wordBookId,
      word,
      preview: { againSeconds: 60, goodSeconds: 600 },
    })),
  };
}

async function startSession(user: ReturnType<typeof userEvent.setup>) {
  const { default: ReviewPage } = await import("./page");
  render(<ReviewPage />);

  const start = await screen.findByRole("button", { name: /시작하기/ });
  await waitFor(() => expect(start).not.toBeDisabled());
  await user.click(start);
}

beforeEach(() => {
  vi.clearAllMocks();
  mockBooks = DEFAULT_BOOKS;
  mockFolders = [];
  // 앞 테스트가 켜둔 화면 설정(단어장 선택·간격 표시)이 넘어오지 않게.
  window.localStorage.clear();
  fetchDueWords.mockResolvedValue(
    dueWords([word("w1", "cat"), word("w2", "nap")]),
  );
  fetchDueCounts.mockResolvedValue({ total: 2, byBook: { b1: 2 } });
});

describe("복습 세션", () => {
  it("채점한 카드는 세션에서 다시 나오지 않는다", async () => {
    const user = userEvent.setup();
    await startSession(user);

    const first = screen.getByText(/cat|nap/).textContent;
    await user.click(screen.getByRole("button", { name: "모름" }));

    // 모름을 눌러도 같은 카드가 이어서 또 나오면 안 된다.
    const second = screen.getByText(/cat|nap/).textContent;
    expect(second).not.toBe(first);
  });

  it("진행 표시의 분모가 채점할수록 늘지 않는다", async () => {
    const user = userEvent.setup();
    await startSession(user);

    expect(screen.getByText("0 / 2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "모름" }));
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
  });

  it("고른 개수만큼 채점하면 세션이 끝난다", async () => {
    const user = userEvent.setup();
    await startSession(user);

    await user.click(screen.getByRole("button", { name: "외움" }));
    await user.click(screen.getByRole("button", { name: "외움" }));

    expect(await screen.findByText("테스트 완료")).toBeInTheDocument();
  });

  it("채점은 1장마다 바로 보낸다 — 도중에 다른 화면으로 가도 푼 만큼은 남는다", async () => {
    const user = userEvent.setup();
    await startSession(user);

    await user.click(screen.getByRole("button", { name: "외움" }));
    // 세션이 끝나기 전에 벌써 갔다.
    await waitFor(() => expect(pushGrades).toHaveBeenCalledOnce());
    expect(
      pushGrades.mock.calls[0][1].map((g: { grade: string }) => g.grade),
    ).toEqual(["good"]);

    await user.click(screen.getByRole("button", { name: "모름" }));
    await waitFor(() => expect(pushGrades).toHaveBeenCalledTimes(2));
    expect(
      pushGrades.mock.calls[1][1].map((g: { grade: string }) => g.grade),
    ).toEqual(["again"]);
    // 서버가 받았으니 적어 둔 것은 지운다.
    expect(window.localStorage.getItem("nyaki.pendingGrades.u1")).toBeNull();
  });

  it("보내지 못한 채점은 적어 두었다가 테스트 화면을 다시 열면 보낸다", async () => {
    pushGrades.mockRejectedValueOnce(new Error("network"));
    const user = userEvent.setup();
    await startSession(user);

    await user.click(screen.getByRole("button", { name: "외움" }));
    await waitFor(() => expect(pushGrades).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(
        JSON.parse(
          window.localStorage.getItem("nyaki.pendingGrades.u1") ?? "[]",
        ),
      ).toHaveLength(1),
    );
    const sentFirst = pushGrades.mock.calls[0][1][0].id;

    // 다른 화면에 갔다가 테스트 화면으로 돌아온다.
    cleanup();
    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await waitFor(() => expect(pushGrades).toHaveBeenCalledTimes(2));
    expect(
      pushGrades.mock.calls[1][1].map((g: { id: string }) => g.id),
    ).toEqual([sentFirst]);
    await waitFor(() =>
      expect(window.localStorage.getItem("nyaki.pendingGrades.u1")).toBeNull(),
    );
  });

  it("방향키로는 채점하지 않는다 — 버튼으로만", async () => {
    const user = userEvent.setup();
    await startSession(user);

    await user.keyboard("{ArrowRight}");
    await user.keyboard("{ArrowLeft}");

    expect(screen.getByText("0 / 2")).toBeInTheDocument();
    expect(pushGrades).not.toHaveBeenCalled();
  });

  it("예상 간격은 기본으로 감춘다 — 답 대신 간격을 보고 고르게 된다", async () => {
    const user = userEvent.setup();
    await startSession(user);

    expect(screen.queryByText("1분")).not.toBeInTheDocument();
    expect(screen.queryByText("10분")).not.toBeInTheDocument();
  });

  it("마이페이지에서 켜두면 버튼 위에 서버가 준 예상 간격을 띄운다", async () => {
    window.localStorage.setItem("nyaki.review.showDelays", "on");

    const user = userEvent.setup();
    await startSession(user);

    expect(screen.getByText("1분")).toBeInTheDocument();
    expect(screen.getByText("10분")).toBeInTheDocument();
  });

  it("채점에 card_id를 실어 보낸다 — 서버가 어느 카드인지 알아야 한다", async () => {
    const user = userEvent.setup();
    await startSession(user);

    await user.click(screen.getByRole("button", { name: "외움" }));

    await waitFor(() => expect(pushGrades).toHaveBeenCalledOnce());
    const [, grades] = pushGrades.mock.calls[0];
    expect(grades[0].cardId).toBe("w1:recognition");
  });

  it("recall 카드는 뜻을 먼저 보여준다", async () => {
    fetchDueWords.mockResolvedValue(dueWords([word("w1", "cat")], "recall"));

    const user = userEvent.setup();
    await startSession(user);

    // 앞면이 뜻이고, 뒤집으면 단어가 나온다.
    expect(screen.getByText("cat 뜻")).toBeInTheDocument();
    expect(screen.queryByText("cat")).not.toBeInTheDocument();
    expect(screen.getByText("눌러서 단어 보기")).toBeInTheDocument();

    await user.click(screen.getByText("cat 뜻"));
    expect(screen.getByText("cat")).toBeInTheDocument();
  });

  it("빈칸 카드는 그 자리에서 답으로 바뀐다", async () => {
    fetchDueWords.mockResolvedValue({
      cards: [
        {
          id: "n1:c1",
          kind: "c1",
          sourceType: "cloze" as const,
          wordBookId: "b1",
          cloze: {
            noteId: "n1",
            segments: [
              { text: "TCP는 ", blank: false },
              { text: "연결 지향", blank: true },
              { text: " 프로토콜이다", blank: false },
            ],
          },
          preview: { againSeconds: 60, goodSeconds: 600 },
        },
      ],
    });

    const user = userEvent.setup();
    await startSession(user);

    // 뒤집기 전에는 답이 없다.
    expect(screen.getByText("TCP는")).toBeInTheDocument();
    expect(screen.queryByText("연결 지향")).not.toBeInTheDocument();
    expect(screen.getByText("빈칸")).toBeInTheDocument();

    await user.click(screen.getByText("TCP는"));

    // 답이 문장 안에 들어간다 — 아래에 문장을 또 쓰지 않는다.
    expect(screen.getByText("연결 지향")).toBeInTheDocument();
    expect(screen.getAllByText("TCP는")).toHaveLength(1);
  });

  it("복습할 단어가 없으면 시작 자체가 막힌다", async () => {
    fetchDueWords.mockResolvedValue(dueWords([]));
    fetchDueCounts.mockResolvedValue({ total: 0, byBook: {} });

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    expect(
      await screen.findByText("오늘은 복습할 단어가 없다냥"),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /시작하기/ })).toBeDisabled(),
    );

    // 낼 게 없으면 0이다. 전에는 최소 1로 올려서 "1개"가 적혀 있었다.
    const count = screen.getByLabelText("출제할 단어 개수");
    expect(count).toHaveValue(0);
    expect(count).toBeDisabled();
    expect(screen.getByLabelText("출제할 단어 개수 조절")).toBeDisabled();
  });
});

describe("시작 화면 — 단어장 선택", () => {
  it("고르지 않은 단어장의 빈칸 카드는 세지 않는다", async () => {
    // 빈칸 카드는 단어가 없어서, 예전에는 어느 단어장을 골라도 항상 포함됐다.
    fetchDueWords.mockResolvedValue({
      cards: [
        {
          id: "n9:c1",
          kind: "c1",
          sourceType: "cloze" as const,
          wordBookId: "b2",
          cloze: {
            noteId: "n9",
            segments: [{ text: "다른 단어장", blank: false }],
          },
          preview: { againSeconds: 60, goodSeconds: 600 },
        },
      ],
    });
    fetchDueCounts.mockResolvedValue({ total: 0, byBook: { b1: 0, b2: 1 } });
    window.localStorage.setItem("nyaki.review.books", JSON.stringify(["b1"]));

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    // b1만 골랐으니 b2의 빈칸 카드로는 시작할 수 없다.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /시작하기/ })).toBeDisabled(),
    );
  });

  beforeEach(() => {
    window.localStorage.clear();
  });

  it("오늘 낼 게 없는 단어장은 기본으로 꺼져 있다", async () => {
    fetchDueCounts.mockResolvedValue({ total: 2, byBook: { b1: 2, b2: 0 } });

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /냐키/ })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
    expect(screen.getByRole("button", { name: /비어있음/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("고른 단어장을 기억한다", async () => {
    fetchDueCounts.mockResolvedValue({ total: 2, byBook: { b1: 2, b2: 1 } });

    const user = userEvent.setup();
    const { default: ReviewPage } = await import("./page");
    const view = render(<ReviewPage />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /냐키/ })).toBeInTheDocument(),
    );
    await user.click(screen.getByRole("button", { name: /냐키/ }));

    expect(window.localStorage.getItem("nyaki.review.books")).toBe(
      JSON.stringify(["b2"]),
    );

    // 다시 들어와도 그대로다.
    view.unmount();
    render(<ReviewPage />);
    await waitFor(() =>
      expect(
        screen.getAllByRole("button", { name: /냐키/ })[0],
      ).toHaveAttribute("aria-pressed", "false"),
    );
  });
});

describe("출제 개수", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("고른 단어장의 개수보다 큰 값은 보이지 않는다", async () => {
    // 기본값 20이 남아 있어도, 1개뿐이면 1로 보여야 한다.
    fetchDueWords.mockResolvedValue(dueWords([word("w1", "cat")]));
    fetchDueCounts.mockResolvedValue({ total: 1, byBook: { b1: 1 } });

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    const input = await screen.findByLabelText("출제할 단어 개수");
    await waitFor(() => expect(input).toHaveValue(1));
  });
});

describe("테스트 중 저장", () => {
  it("단어 카드는 단어 즐겨찾기를 켠다 — 다른 칸은 그대로 보낸다", async () => {
    const user = userEvent.setup();
    await startSession(user);

    const term = screen.getByText(/cat|nap/).textContent!;
    await user.click(screen.getByRole("button", { name: "☆ 저장" }));

    expect(
      screen.getByRole("button", { name: "★ 저장됨" }),
    ).toBeInTheDocument();
    expect(updateWord).toHaveBeenCalledTimes(1);
    const [bookId, , input] = updateWord.mock.calls[0]!;
    expect(bookId).toBe("b1");
    expect(input).toMatchObject({
      term,
      meaning: `${term} 뜻`,
      isBookmarked: true,
    });
  });

  it("실패하면 표시를 되돌린다", async () => {
    updateWord.mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    await startSession(user);

    await user.click(screen.getByRole("button", { name: "☆ 저장" }));

    expect(
      await screen.findByRole("button", { name: "☆ 저장" }),
    ).toBeInTheDocument();
  });

  it("빈칸 카드는 노트 즐겨찾기를 켜고, 이미 저장한 노트는 저장됨으로 시작한다", async () => {
    fetchDueWords.mockResolvedValue({
      cards: [
        {
          id: "n1:c1",
          kind: "c1",
          sourceType: "cloze" as const,
          wordBookId: "b1",
          cloze: {
            noteId: "n1",
            segments: [{ text: "TCP", blank: true }],
            isBookmarked: true,
          },
          preview: { againSeconds: 60, goodSeconds: 600 },
        },
      ],
    });
    const user = userEvent.setup();
    await startSession(user);

    await user.click(screen.getByRole("button", { name: "★ 저장됨" }));

    expect(setClozeNoteBookmark).toHaveBeenCalledWith(
      "test-token",
      "b1",
      "n1",
      false,
    );
    expect(screen.getByRole("button", { name: "☆ 저장" })).toBeInTheDocument();
  });
});

describe("단어장 고르기 — 폴더별 묶음", () => {
  beforeEach(() => {
    mockFolders = [{ id: "f1", title: "정보처리기사" }];
    mockBooks = [
      { id: "b1", title: "2020 기출", words: [], folderId: "f1" },
      { id: "b2", title: "2021 기출", words: [], folderId: "f1" },
      { id: "b3", title: "비즈니스 일본어", words: [] },
    ];
    fetchDueCounts.mockResolvedValue({
      total: 6,
      byBook: { b1: 2, b2: 1, b3: 3 },
    });
  });

  // 폴더 줄은 두 버튼이다 — 이름(한꺼번에 고르기)과 꺾쇠(접기).
  const FOLDER = /^정보처리기사\s*\d+$/;

  async function renderPage() {
    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);
    return screen.findByRole("button", { name: FOLDER });
  }

  it("폴더 아래에 그 폴더의 단어장이 모이고, 숫자는 합이다", async () => {
    const folder = await renderPage();
    expect(folder).toHaveTextContent("3");
    expect(
      screen.getByRole("button", { name: /2020 기출/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /비즈니스 일본어/ }),
    ).toBeInTheDocument();
  });

  it("폴더 이름을 누르면 안의 단어장을 한꺼번에 끄고 켠다", async () => {
    const user = userEvent.setup();
    const folder = await renderPage();
    // 고른 적이 없으면 낼 게 있는 단어장이 다 켜져 있다.
    await waitFor(() => expect(folder).toHaveAttribute("aria-pressed", "true"));

    await user.click(folder);
    expect(screen.getByRole("button", { name: /2020 기출/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByRole("button", { name: /2021 기출/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    // 폴더 밖 단어장은 그대로다.
    expect(
      screen.getByRole("button", { name: /비즈니스 일본어/ }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(folder);
    expect(screen.getByRole("button", { name: /2020 기출/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("일부만 켜져 있으면 폴더는 켜짐이 아니다 — 누르면 나머지까지 켠다", async () => {
    const user = userEvent.setup();
    const folder = await renderPage();
    await waitFor(() => expect(folder).toHaveAttribute("aria-pressed", "true"));

    await user.click(screen.getByRole("button", { name: /2021 기출/ }));
    expect(folder).toHaveAttribute("aria-pressed", "false");

    await user.click(folder);
    expect(screen.getByRole("button", { name: /2021 기출/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("머리의 전체 · 해제로 단어장을 한꺼번에 고르고, 끝 줄에 고른 수가 보인다", async () => {
    const user = userEvent.setup();
    const folder = await renderPage();
    // 끝 줄 — 단어를 받는 동안은 숫자 자리가 "…"라 다 받을 때까지 기다린다.
    const summary = (text: string) =>
      waitFor(() =>
        expect(
          screen.getByText(
            (_, el) =>
              el?.tagName === "P" && /^단어장 \d+개/.test(el.textContent ?? ""),
          ).textContent,
        ).toBe(text),
      );
    await waitFor(() => expect(folder).toHaveAttribute("aria-pressed", "true"));
    await summary("단어장 3개 · 복습할 단어 6개");

    await user.click(screen.getByRole("button", { name: "단어장 모두 해제" }));
    for (const name of [/2020 기출/, /2021 기출/, /비즈니스 일본어/])
      expect(screen.getByRole("button", { name })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
    await summary("단어장 0개 · 복습할 단어 0개");
    expect(screen.getByRole("button", { name: /시작하기/ })).toBeDisabled();

    await user.click(
      screen.getByRole("button", { name: "단어장 모두 고르기" }),
    );
    await summary("단어장 3개 · 복습할 단어 6개");
  });

  it("랜덤 섞기는 스위치, 개수는 ‘전체’로 한 번에", async () => {
    const user = userEvent.setup();
    await renderPage();

    const shuffle = screen.getByRole("switch", { name: /랜덤 섞기/ });
    expect(shuffle).toHaveAttribute("aria-checked", "false");
    await user.click(shuffle);
    expect(shuffle).toHaveAttribute("aria-checked", "true");

    const count = screen.getByRole("spinbutton", { name: "출제할 단어 개수" });
    await waitFor(() => expect(count).not.toHaveValue(0));
    await user.clear(count);
    await user.type(count, "1");
    const all = screen.getByRole("button", { name: /^전체 \d+개$/ });
    expect(all).toHaveAttribute("aria-pressed", "false");
    await user.click(all);
    expect(all).toHaveAttribute("aria-pressed", "true");
    expect(count).not.toHaveValue(1);
  });

  it("꺾쇠로 접으면 안의 단어장이 숨고, 다시 와도 접혀 있다", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByRole("button", { name: "정보처리기사 접기" }));
    expect(screen.queryByRole("button", { name: /2020 기출/ })).toBeNull();
    // 접어도 고른 것은 그대로다 — 폴더 줄은 여전히 켜짐이다.
    expect(screen.getByRole("button", { name: FOLDER })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    cleanup();
    await renderPage();
    expect(
      screen.getByRole("button", { name: "정보처리기사 펼치기" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /2020 기출/ })).toBeNull();
  });
});
