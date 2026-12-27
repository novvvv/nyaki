import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { type DailyTicketsData, TodayTickets } from "@/components/today-tickets";
import type { Quests, Wallet } from "@/lib/api-client";

/**
 * 대시보드 맨 위 "오늘의 티켓".
 * 지키는 것: 출석 단추 글자가 상태(받기 전 · 가득 참 · 받은 뒤)를 따르고,
 * 할 일 세 가지가 서버 상태대로 보이며(복습할 카드가 없으면 단추 없이 안내),
 * 고양이를 누르면 쓰다듬기를 알린다. 무료 플랜에만 Pro 안내가 흐리게 붙는다.
 * 받은 티켓은 받기 전 숫자에서 굴러 올라 새 숫자가 된다.
 */

const WALLET: Wallet = {
  plan: "free",
  left: 7,
  limit: 30,
  monthly: 0,
  resetsAt: null,
  attendance: 1,
  quests: 1,
};

const QUESTS: Quests = {
  pet: { status: "open", left: 0 },
  addWord: { status: "open", left: 0 },
  review: { status: "open", left: 4 },
  reward: 1,
  rewarded: false,
  rewardAmount: 0,
  rewardUnseen: false,
};

/** 다음 오전 5시 — 서버가 주는 다음 리셋 시각과 같은 꼴. */
function nextFive(): string {
  const at = new Date();
  at.setHours(5, 0, 0, 0);
  if (at.getTime() <= Date.now()) at.setDate(at.getDate() + 1);
  return at.toISOString();
}

function data(overrides: Partial<DailyTicketsData> = {}): DailyTicketsData {
  return {
    attendance: {
      checkedInToday: false,
      streak: 2,
      nextResetAt: nextFive(),
      reward: 1,
      week: [],
    },
    quests: QUESTS,
    tickets: WALLET,
    checkingIn: false,
    gain: null,
    fullOnCheckIn: false,
    addHref: "/word-books/b1/words/new",
    onCheckIn: vi.fn(),
    onPet: vi.fn(),
    ...overrides,
  };
}

describe("오늘의 티켓", () => {
  it("출석 전에는 받을 장수를 단추에 쓰고, 누르면 출석을 알린다", async () => {
    const user = userEvent.setup();
    const props = data();
    render(<TodayTickets data={props} skin="nyaki" />);

    expect(screen.getByText("2일 연속 출석")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "출석하고 1장 받기" }));
    expect(props.onCheckIn).toHaveBeenCalledTimes(1);
  });

  it("출석한 뒤에는 단추가 잠기고 오전 5시에 다시 받는다고 알린다", () => {
    render(
      <TodayTickets
        data={data({
          attendance: {
            checkedInToday: true,
            streak: 3,
            nextResetAt: nextFive(),
            reward: 1,
            week: [],
          },
        })}
        skin="minimal"
      />,
    );

    expect(screen.getByRole("button", { name: "출석 완료" })).toBeDisabled();
    expect(screen.getByText(/오전 5시에 다시 받을 수 있어요/)).toBeInTheDocument();
  });

  it("티켓이 가득 차도 출석은 할 수 있다", () => {
    render(
      <TodayTickets
        data={data({ tickets: { ...WALLET, left: 30 } })}
        skin="nyaki"
      />,
    );

    expect(screen.getByRole("button", { name: "출석하기" })).toBeEnabled();
    expect(
      screen.getByText("가득 찼어요 · 티켓을 쓰면 다시 받을 수 있어요"),
    ).toBeInTheDocument();
  });

  it("고양이를 누르면 쓰다듬기를 알린다", async () => {
    const user = userEvent.setup();
    const props = data();
    render(<TodayTickets data={props} skin="nyaki" />);

    await user.click(screen.getByRole("button", { name: "냐키 쓰다듬기" }));
    expect(props.onPet).toHaveBeenCalledTimes(1);
  });

  it("할 일마다 갈 곳을 보여 준다 — 복습은 한 장만 채점해도 돼서 남은 카드 수는 안 쓴다", () => {
    render(<TodayTickets data={data()} skin="nyaki" />);

    expect(screen.getByText("0/3 · 다 하면 1장")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "추가하기" }).getAttribute("href"),
    ).toBe("/word-books/b1/words/new");
    expect(
      screen.getByRole("link", { name: "복습하기" }).getAttribute("href"),
    ).toBe("/review");
    expect(screen.queryByText(/남은 카드/)).toBeNull();
  });

  it("복습할 카드가 없으면 단추 없이 단어를 추가하라고 안내한다", () => {
    render(
      <TodayTickets
        data={data({
          quests: { ...QUESTS, review: { status: "empty", left: 0 } },
        })}
        skin="nyaki"
      />,
    );

    expect(
      screen.getByText("복습할 카드가 없어요 · 단어를 하나 추가해 주세요"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "복습하기" })).toBeNull();
  });

  it("다 하면 받은 장수를 보여 주고 끝낸 일에는 단추가 없다", () => {
    render(
      <TodayTickets
        data={data({
          quests: {
            pet: { status: "done", left: 0 },
            addWord: { status: "done", left: 0 },
            review: { status: "done", left: 0 },
            reward: 1,
            rewarded: true,
            rewardAmount: 1,
            rewardUnseen: false,
          },
        })}
        skin="nyaki"
      />,
    );

    expect(screen.getByText("다 했어요 · 1장 받았어요")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "냐키 쓰다듬기" })).toBeNull();
    expect(screen.queryByRole("link", { name: "추가하기" })).toBeNull();
  });

  it("Pro 안내는 무료 플랜에만 보인다", () => {
    const { rerender } = render(<TodayTickets data={data()} skin="nyaki" />);
    expect(screen.getByText("Pro는 출석 · 오늘 할 일마다 5장")).toBeInTheDocument();

    rerender(
      <TodayTickets
        data={data({
          tickets: { ...WALLET, plan: "pro", limit: 300, monthly: 100, attendance: 5, quests: 5 },
        })}
        skin="nyaki"
      />,
    );
    expect(screen.queryByText("Pro는 출석 · 오늘 할 일마다 5장")).toBeNull();
  });

  it("받은 티켓은 받기 전 숫자에서 굴러 올라 새 숫자가 된다", async () => {
    // 출석으로 5장 — 지갑은 이미 12장이지만, 날아온 티켓이 닿기 전까지는 7장으로 보인다.
    render(
      <TodayTickets
        data={data({ tickets: { ...WALLET, left: 12 }, gain: { amount: 5, key: 1 } })}
        skin="nyaki"
      />,
    );
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(await screen.findByText("12")).toBeInTheDocument();
    expect(screen.getByText("티켓 5장을 받았어요")).toBeInTheDocument();
  });
});
