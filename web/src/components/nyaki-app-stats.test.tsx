import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Attendance, Progress, Quests, Wallet } from "@/lib/api-client";
import { studyNow } from "@/lib/study-day";

/**
 * 휴대폰 냐키의 기록 시트 — 맥 기록 화면과 같다.
 * 지키는 것: 오늘의 티켓(남은 장수) → 출석(이번 주 출석한 날 점 · 연속 출석 · 출석 단추) →
 * Todo(할 일 세 가지, "다 했다냥" 같은 말 없이 n/3만) → 오늘(복습 · 새 단어 · 남은 복습) → 14일 그래프 순서.
 * 그래프는 복습 | 추가(날마다 막대)와 기억(외운 카드 곡선 — 단어장을 모두 더한 값)을 바꿔 본다.
 * 출석하면 받은 장수만큼 티켓이 날아오고 부모(채팅 머리말)도 새 숫자를 받는다.
 * 다른 곳에서 조용히 받은 보상은 서버에 먼저 잡은 뒤에만 보여 준다(계정에 한 번).
 */

const fetchProgress = vi.fn();
const fetchDailyReviewed = vi.fn();
const fetchDailyAdded = vi.fn();
const fetchDueCounts = vi.fn();
const fetchMasteryHistory = vi.fn();
const checkIn = vi.fn();
const petNyaki = vi.fn();
const claimRewardEffect = vi.fn();
const gainTicket = vi.fn(() => ({ landsIn: 0, remove: () => {} }));

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  fetchProgress: (...args: unknown[]) => fetchProgress(...args),
  fetchDailyReviewed: (...args: unknown[]) => fetchDailyReviewed(...args),
  fetchDailyAdded: (...args: unknown[]) => fetchDailyAdded(...args),
  fetchDueCounts: (...args: unknown[]) => fetchDueCounts(...args),
  fetchMasteryHistory: (...args: unknown[]) => fetchMasteryHistory(...args),
  checkIn: (...args: unknown[]) => checkIn(...args),
  petNyaki: (...args: unknown[]) => petNyaki(...args),
  claimRewardEffect: (...args: unknown[]) => claimRewardEffect(...args),
}));

// 실제 getToken처럼 늘 같은 함수 — 바뀌면 기록을 다시 받는다(로그인한 사람이 바뀐 것이므로).
const getToken = async () => "test-token";
vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({ getToken }),
}));

vi.mock("@/components/ticket-burst", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ticket-burst")>()),
  gainTicket: (...args: unknown[]) => gainTicket(...(args as [])),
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

import { StatsSheet } from "@/components/nyaki-app-stats";

/** 냐키의 오늘에서 offset일 떨어진 날 YYYY-MM-DD */
function day(offset: number): string {
  const date = studyNow();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

/** 이번 주 월요일부터 오늘까지 지난 날 수 */
const SINCE_MONDAY = (studyNow().getDay() + 6) % 7;

const WALLET: Wallet = {
  plan: "pro",
  left: 120,
  limit: 300,
  monthly: 0,
  resetsAt: null,
  attendance: 5,
  quests: 5,
};

const QUESTS: Quests = {
  pet: { status: "done", left: 0 },
  addWord: { status: "open", left: 0 },
  review: { status: "open", left: 4 },
  reward: 5,
  rewarded: false,
  rewardAmount: 0,
  rewardUnseen: false,
};

function attendance(overrides: Partial<Attendance> = {}): Attendance {
  const at = new Date();
  at.setHours(5, 0, 0, 0);
  if (at.getTime() <= Date.now()) at.setDate(at.getDate() + 1);
  return {
    checkedInToday: false,
    streak: 3,
    nextResetAt: at.toISOString(),
    reward: 5,
    // 월요일(오늘이 월요일이면 오늘)만 출석했다
    week: [day(-SINCE_MONDAY)],
    ...overrides,
  };
}

function progress(overrides: Partial<Progress> = {}): Progress {
  return {
    dailyNewLimit: 20,
    dailyReviewLimit: 200,
    learningSteps: [],
    relearningSteps: [],
    graduatingIntervalDays: 1,
    attendance: attendance(),
    quests: QUESTS,
    tickets: WALLET,
    ...overrides,
  };
}

function renderSheet() {
  const props = {
    onClose: vi.fn(),
    onReview: vi.fn(),
    onAddWord: vi.fn(),
    onTickets: vi.fn(),
  };
  render(<StatsSheet {...props} />);
  return props;
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  fetchProgress.mockResolvedValue(progress());
  fetchDailyReviewed.mockResolvedValue([
    { date: day(0), count: 6 },
    { date: day(-1), count: 9 },
  ]);
  fetchDailyAdded.mockResolvedValue([{ date: day(0), count: 2 }]);
  fetchDueCounts.mockResolvedValue({ total: 4, byBook: { b1: 3, b2: 1 } });
  // 단어장 둘 — b2는 어제 만들어 오늘만 카드가 있다
  fetchMasteryHistory.mockResolvedValue({
    b1: [
      { date: day(-1), ok: 3, cards: 10 },
      { date: day(0), ok: 5, cards: 12 },
    ],
    b2: [{ date: day(0), ok: 1, cards: 3 }],
  });
});

describe("휴대폰 기록 시트", () => {
  it("오늘의 티켓 · 출석 · Todo · 오늘 · 그래프를 맥과 같은 차례로 그린다", async () => {
    renderSheet();
    const sheet = await screen.findByRole("dialog", { name: "기록" });
    expect(
      within(sheet).getByLabelText("AI 티켓 120장 남음"),
    ).toBeInTheDocument();

    const labels = [...sheet.querySelectorAll(".nyk-stats-label")].map(
      (node) => node.textContent,
    );
    expect(labels).toEqual(["오늘의 티켓", "출석", "Todo", "오늘"]);

    // 출석 — 연속 일수와 이번 주 출석한 날 점(월요일 하나)
    const attendanceCard = within(sheet).getByRole("region", { name: "출석" });
    expect(within(attendanceCard).getByText("3일 연속")).toBeInTheDocument();
    expect(attendanceCard.querySelectorAll(".nyk-stats-day.on")).toHaveLength(
      1,
    );
    expect(attendanceCard.querySelector(".nyk-stats-day.today")).not.toBeNull();

    // Todo — 한 개수만, "다 했다냥 · N장 받았다냥" 같은 말은 없다
    const todo = within(sheet).getByRole("region", { name: "Todo" });
    expect(within(todo).getByText("1/3")).toBeInTheDocument();
    expect(sheet.textContent).not.toMatch(/받았다냥|다 했다냥/);

    // 오늘 — 복습 6 · 새 단어 2 · 남은 복습 4
    expect(
      within(sheet).getByRole("button", { name: "지금 복습하기 · 4" }),
    ).toBeInTheDocument();
    expect(within(sheet).getByText("14일 · 15")).toBeInTheDocument();
  });

  it("출석하면 받은 장수만큼 티켓이 날아오고 단추가 잠긴다", async () => {
    const user = userEvent.setup();
    const after = { ...WALLET, left: 125 };
    checkIn.mockResolvedValue({
      first: true,
      granted: 5,
      date: day(0),
      tickets: after,
      attendance: attendance({
        checkedInToday: true,
        streak: 4,
        week: [day(-SINCE_MONDAY), day(0)],
      }),
    });
    const props = renderSheet();
    await user.click(
      await screen.findByRole("button", { name: "출석하고 5장 받기" }),
    );

    expect(checkIn).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByRole("button", { name: "출석 완료" }),
    ).toBeDisabled();
    expect(screen.getByText("4일 연속")).toBeInTheDocument();
    expect(gainTicket).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.any(HTMLElement),
      5,
    );
    expect(props.onTickets).toHaveBeenLastCalledWith(after);
  });

  it("할 일 단추는 단어 추가 · 복습으로 보내고, 복습할 카드가 없으면 안내만 한다", async () => {
    const user = userEvent.setup();
    const props = renderSheet();
    await user.click(await screen.findByRole("button", { name: "추가하기" }));
    expect(props.onAddWord).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "복습하기" }));
    expect(props.onReview).toHaveBeenCalledTimes(1);
  });

  it("복습할 카드가 0장이면 복습하기 단추 대신 단어를 넣으라고 한다", async () => {
    fetchProgress.mockResolvedValue(
      progress({ quests: { ...QUESTS, review: { status: "empty", left: 0 } } }),
    );
    renderSheet();
    expect(
      await screen.findByText("복습할 카드가 없다냥 · 단어를 하나 넣어 달라냥"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "복습하기" }),
    ).not.toBeInTheDocument();
  });

  it("남은 복습은 복습에서 고른 단어장 것만 센다", async () => {
    window.localStorage.setItem(
      "nyaki.app.review",
      JSON.stringify({ books: ["b2"] }),
    );
    renderSheet();
    expect(
      await screen.findByRole("button", { name: "지금 복습하기 · 1" }),
    ).toBeInTheDocument();
  });

  it("조용히 받은 보상은 서버에 먼저 잡은 기기만 보여 준다", async () => {
    fetchProgress.mockResolvedValue(
      progress({
        quests: {
          ...QUESTS,
          rewarded: true,
          rewardAmount: 5,
          rewardUnseen: true,
        },
      }),
    );
    claimRewardEffect.mockResolvedValue({
      show: true,
      amount: 5,
      tickets: WALLET,
    });
    renderSheet();
    await waitFor(() => expect(claimRewardEffect).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(gainTicket).toHaveBeenCalledWith(
        expect.any(HTMLElement),
        expect.any(HTMLElement),
        5,
      ),
    );
  });

  it("다른 기기가 먼저 보여 줬으면 숫자만 맞춘다", async () => {
    fetchProgress.mockResolvedValue(
      progress({
        quests: {
          ...QUESTS,
          rewarded: true,
          rewardAmount: 5,
          rewardUnseen: true,
        },
      }),
    );
    claimRewardEffect.mockResolvedValue({
      show: false,
      amount: 5,
      tickets: WALLET,
    });
    const props = renderSheet();
    await waitFor(() => expect(claimRewardEffect).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(props.onTickets).toHaveBeenCalledTimes(2));
    expect(gainTicket).not.toHaveBeenCalled();
  });

  it("그래프는 복습 | 추가 | 기억을 바꿔 본다", async () => {
    const user = userEvent.setup();
    renderSheet();
    expect(await screen.findByText("14일 · 15")).toBeInTheDocument();
    expect(fetchMasteryHistory).toHaveBeenCalledWith("test-token", 14);
    await user.click(screen.getByRole("button", { name: "추가" }));
    expect(screen.getByText("14일 · 2")).toBeInTheDocument();

    // 기억 — 오늘 두 단어장을 더한 외운 카드 6 / 전체 15를 곡선으로
    await user.click(screen.getByRole("button", { name: "기억" }));
    expect(screen.getByText("외운 카드 6 / 전체 15")).toBeInTheDocument();
    expect(
      screen.getByRole("img", {
        name: "최근 14일 외운 카드 — 오늘 6장, 전체 15장",
      }),
    ).toBeInTheDocument();
    expect(document.querySelector(".nyk-stats-bar")).toBeNull();
    expect(document.querySelectorAll(".nyk-memory-hits span")).toHaveLength(14);
  });

  it("기억을 못 받아도 기록 시트는 열리고, 기억 칸은 비어 있다고 한다", async () => {
    const user = userEvent.setup();
    fetchMasteryHistory.mockRejectedValue(new Error("down"));
    renderSheet();
    expect(await screen.findByText("14일 · 15")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "기억" }));
    expect(screen.getByText("외운 카드 0 / 전체 0")).toBeInTheDocument();
    expect(screen.getByText("아직 기록이 없다냥.")).toBeInTheDocument();
  });
});
