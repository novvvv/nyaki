import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PushDenied } from "@/lib/push";

/**
 * 휴대폰 냐키 설정 시트의 '복습 알림'(웹 푸시) — 브라우저 알림 · 서버는 가짜로.
 * 지키는 것: 켜면 허락받고 구독한 뒤 서버에 알리는 때(처음엔 정한 시각 · 오후 6시)와 함께 남긴다.
 * 막으면 안내한다. 정한 시각은 더하고 바꾸고 빼면(4개까지, 마지막 하나는 못 뺀다) 다시 남긴다.
 * 이미 켠 기기는 서버 값을 보여 주고, 간격(5~1440분)과 밤에는 쉬기를 바꾸면 다시 남긴다.
 * 끄거나 로그아웃하면 서버와 브라우저 둘 다에서 지운다. 설치 안 한 아이폰 · 준비 안 된 서버는 안내만.
 */

const getPushKey = vi.fn();
const getPushSubscription = vi.fn();
const savePushSubscription = vi.fn();
const deletePushSubscription = vi.fn();
const pushSupport = vi.fn();
const currentSubscription = vi.fn();
const subscribePush = vi.fn();
const pushBlocked = vi.fn();
const signOutUser = vi.fn();

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  getPushKey: (...args: unknown[]) => getPushKey(...args),
  getPushSubscription: (...args: unknown[]) => getPushSubscription(...args),
  savePushSubscription: (...args: unknown[]) => savePushSubscription(...args),
  deletePushSubscription: (...args: unknown[]) =>
    deletePushSubscription(...args),
}));

vi.mock("@/lib/push", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/push")>()),
  pushSupport: () => pushSupport(),
  currentSubscription: () => currentSubscription(),
  subscribePush: (...args: unknown[]) => subscribePush(...args),
  pushBlocked: () => pushBlocked(),
}));

// 실제 getToken은 useCallback으로 같은 함수다 — 가짜도 렌더마다 새로 만들지 않는다
const auth = {
  getToken: async () => "test-token",
  user: { uid: "u1", email: "cat@example.com" },
  signOutUser: (...args: unknown[]) => signOutUser(...args),
};

vi.mock("@/components/auth-provider", () => ({
  useAuth: () => auth,
}));

const { SettingsSheet } = await import("@/components/nyaki-app-sheets");

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/device-1";

function fakeSubscription() {
  return {
    endpoint: ENDPOINT,
    options: { applicationServerKey: null },
    toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: "pk", auth: "au" } }),
    unsubscribe: vi.fn(async () => true),
  };
}

function settings(
  enabled: boolean,
  everyMinutes = 180,
  quiet = true,
  mode: "times" | "every" = "times",
  times: string[] = ["18:00"],
) {
  return { enabled, mode, times, everyMinutes, quiet, nextAt: null };
}

function renderSheet() {
  return render(
    <SettingsSheet onClose={() => {}} onClear={async () => true} />,
  );
}

const reminderSwitch = () => screen.findByRole("switch", { name: "복습 알림" });

beforeEach(() => {
  vi.clearAllMocks();
  pushSupport.mockReturnValue("ok");
  pushBlocked.mockReturnValue(false);
  getPushKey.mockResolvedValue({ enabled: true, publicKey: "server-key" });
  currentSubscription.mockResolvedValue(null);
  savePushSubscription.mockImplementation(
    async (
      _token: string,
      input: {
        everyMinutes: number;
        quiet: boolean;
        mode: "times" | "every";
        times: string[];
      },
    ) =>
      settings(true, input.everyMinutes, input.quiet, input.mode, input.times),
  );
  deletePushSubscription.mockResolvedValue(undefined);
});

describe("복습 알림", () => {
  it("설치하지 않은 아이폰은 설치 안내만 한다", () => {
    pushSupport.mockReturnValue("install");
    renderSheet();
    expect(
      screen.getByText(/홈 화면에 설치한 냐키에서만 알림을/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "복습 알림" })).toBeNull();
    expect(getPushKey).not.toHaveBeenCalled();
  });

  it("서버에 키가 없으면 기다려 달라고 한다", async () => {
    getPushKey.mockResolvedValue({ enabled: false, publicKey: "" });
    renderSheet();
    expect(
      await screen.findByText(/아직 알림을 보낼 준비가 안 됐다냥/),
    ).toBeInTheDocument();
  });

  it("켜면 허락받고 구독한 뒤 서버에 남긴다", async () => {
    const subscription = fakeSubscription();
    subscribePush.mockResolvedValue(subscription);
    const user = userEvent.setup();
    renderSheet();

    const toggle = await reminderSwitch();
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await user.click(toggle);

    expect(subscribePush).toHaveBeenCalledWith("server-key");
    // 처음엔 정한 시각 — 매일 오후 6시
    expect(savePushSubscription).toHaveBeenCalledWith("test-token", {
      endpoint: ENDPOINT,
      keys: { p256dh: "pk", auth: "au" },
      mode: "times",
      times: ["18:00"],
      everyMinutes: 180,
      quiet: true,
    });
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
    expect(screen.getByRole("radio", { name: "정한 시각" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByLabelText("알림 시각 1")).toHaveValue("18:00");
    // 하나뿐이면 뺄 수 없다
    expect(screen.queryByRole("button", { name: /빼기$/ })).toBeNull();
    expect(screen.queryByLabelText("알림 간격")).toBeNull();
  });

  it("정한 시각을 더하고 바꾸고 빼면 그때마다 이른 순으로 다시 남긴다", async () => {
    currentSubscription.mockResolvedValue(fakeSubscription());
    getPushSubscription.mockResolvedValue(settings(true));
    const user = userEvent.setup();
    renderSheet();

    await user.click(
      await screen.findByRole("button", { name: "+ 시각 추가" }),
    );
    await waitFor(() =>
      expect(savePushSubscription).toHaveBeenLastCalledWith(
        "test-token",
        expect.objectContaining({ mode: "times", times: ["09:00", "18:00"] }),
      ),
    );

    // 두 번째 칸(오후 6시)을 오전 7시로 — 칸을 벗어날 때 저장한다
    const second = await screen.findByLabelText("알림 시각 2");
    fireEvent.change(second, { target: { value: "07:00" } });
    expect(savePushSubscription).toHaveBeenCalledTimes(1);
    fireEvent.blur(second);
    await waitFor(() =>
      expect(savePushSubscription).toHaveBeenLastCalledWith(
        "test-token",
        expect.objectContaining({ times: ["07:00", "09:00"] }),
      ),
    );

    await user.click(
      await screen.findByRole("button", { name: "오전 7:00 빼기" }),
    );
    await waitFor(() =>
      expect(savePushSubscription).toHaveBeenLastCalledWith(
        "test-token",
        expect.objectContaining({ times: ["09:00"] }),
      ),
    );
    expect(screen.queryByRole("button", { name: /빼기$/ })).toBeNull();
  });

  it("시각은 4개까지 — 다 차면 더하기 단추가 사라진다", async () => {
    currentSubscription.mockResolvedValue(fakeSubscription());
    getPushSubscription.mockResolvedValue(
      settings(true, 180, true, "times", ["07:00", "12:00", "18:00", "22:00"]),
    );
    renderSheet();
    expect(await screen.findByLabelText("알림 시각 4")).toHaveValue("22:00");
    expect(screen.queryByRole("button", { name: "+ 시각 추가" })).toBeNull();
  });

  it("알림을 막으면 휴대폰 설정에서 풀라고 한다", async () => {
    subscribePush.mockRejectedValue(new PushDenied());
    const user = userEvent.setup();
    renderSheet();

    const toggle = await reminderSwitch();
    await user.click(toggle);

    expect(
      await screen.findByText(/휴대폰 설정에서 냐키\(또는 브라우저\) 알림을/),
    ).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(savePushSubscription).not.toHaveBeenCalled();
  });

  it("간격마다로 바꾸면 간격 · 밤에는 쉬기가 나오고, 바꾸면 다시 남긴다", async () => {
    currentSubscription.mockResolvedValue(fakeSubscription());
    getPushSubscription.mockResolvedValue(settings(true, 60, true));
    const switcher = userEvent.setup();
    renderSheet();
    await switcher.click(
      await screen.findByRole("radio", { name: "간격마다" }),
    );
    await waitFor(() =>
      expect(savePushSubscription).toHaveBeenLastCalledWith(
        "test-token",
        expect.objectContaining({ mode: "every", everyMinutes: 60 }),
      ),
    );
    expect(await screen.findByLabelText("알림 간격")).toHaveValue(60);
    expect(screen.queryByLabelText("알림 시각 1")).toBeNull();
  });

  it("이미 켠 기기는 서버 값을 보여 주고, 간격 · 밤에는 쉬기를 바꾸면 다시 남긴다", async () => {
    currentSubscription.mockResolvedValue(fakeSubscription());
    getPushSubscription.mockResolvedValue(settings(true, 60, true, "every"));
    const user = userEvent.setup();
    renderSheet();

    const input = await screen.findByLabelText("알림 간격");
    expect(getPushSubscription).toHaveBeenCalledWith("test-token", ENDPOINT);
    expect(input).toHaveValue(60);

    // 범위 밖은 되돌리고 안내한다
    await user.clear(input);
    await user.type(input, "3{Enter}");
    expect(
      await screen.findByText(/5분에서 1440분 사이로/),
    ).toBeInTheDocument();
    expect(input).toHaveValue(60);
    expect(savePushSubscription).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, "30{Enter}");
    await waitFor(() =>
      expect(savePushSubscription).toHaveBeenLastCalledWith(
        "test-token",
        expect.objectContaining({ everyMinutes: 30, quiet: true }),
      ),
    );
    expect(await screen.findByText(/지금은 30분마다다냥/)).toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: "밤에는 쉬기" }));
    await waitFor(() =>
      expect(savePushSubscription).toHaveBeenLastCalledWith(
        "test-token",
        expect.objectContaining({ everyMinutes: 30, quiet: false }),
      ),
    );
  });

  it("끄면 서버와 브라우저 둘 다에서 지운다", async () => {
    const subscription = fakeSubscription();
    currentSubscription.mockResolvedValue(subscription);
    getPushSubscription.mockResolvedValue(settings(true));
    const user = userEvent.setup();
    renderSheet();

    const toggle = await reminderSwitch();
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
    await user.click(toggle);

    await waitFor(() =>
      expect(toggle).toHaveAttribute("aria-checked", "false"),
    );
    expect(deletePushSubscription).toHaveBeenCalledWith("test-token", ENDPOINT);
    expect(subscription.unsubscribe).toHaveBeenCalled();
    expect(screen.queryByLabelText("알림 시각 1")).toBeNull();
  });

  it("로그아웃하면 이 기기 알림을 먼저 끈다", async () => {
    const subscription = fakeSubscription();
    currentSubscription.mockResolvedValue(subscription);
    getPushSubscription.mockResolvedValue(settings(true));
    const user = userEvent.setup();
    renderSheet();

    await user.click(await screen.findByRole("button", { name: "로그아웃" }));

    await waitFor(() => expect(signOutUser).toHaveBeenCalled());
    expect(deletePushSubscription).toHaveBeenCalledWith("test-token", ENDPOINT);
    expect(subscription.unsubscribe).toHaveBeenCalled();
  });
});

describe("복습 — 한 번에 볼 카드", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  function savedSize() {
    return JSON.parse(window.localStorage.getItem("nyaki.app.review") ?? "{}")
      .size;
  }

  it("5 · 10 · 20장 중에 고른다 — 처음엔 10장, 적는 칸은 닫혀 있다", async () => {
    const user = userEvent.setup();
    renderSheet();
    const group = screen.getByRole("radiogroup", { name: "한 번에 볼 카드" });
    expect(within(group).getByRole("radio", { name: "10장" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(
      screen.queryByRole("spinbutton", { name: "직접 적기" }),
    ).not.toBeInTheDocument();

    await user.click(within(group).getByRole("radio", { name: "20장" }));
    expect(savedSize()).toBe(20);
    expect(within(group).getByRole("radio", { name: "20장" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("[직접]을 누르면 칸이 열리고, 적은 수를 남긴다 — 200을 넘으면 200으로", async () => {
    const user = userEvent.setup();
    renderSheet();
    const group = screen.getByRole("radiogroup", { name: "한 번에 볼 카드" });
    await user.click(within(group).getByRole("radio", { name: "직접" }));
    const size = screen.getByRole("spinbutton", { name: "직접 적기" });
    expect(size).toHaveValue(10);

    await user.clear(size);
    await user.type(size, "150{Enter}");
    expect(size).toHaveValue(150);
    expect(savedSize()).toBe(150);

    await user.clear(size);
    await user.type(size, "500");
    await user.tab();
    expect(size).toHaveValue(200);
    expect(savedSize()).toBe(200);
  });

  it("5 · 10 · 20이 아닌 수면 [직접]이 골라진 채로 칸이 열려 있고, 비우고 나가면 원래 수로 돌아간다", async () => {
    window.localStorage.setItem(
      "nyaki.app.review",
      JSON.stringify({ size: 37 }),
    );
    const user = userEvent.setup();
    renderSheet();
    const group = screen.getByRole("radiogroup", { name: "한 번에 볼 카드" });
    expect(within(group).getByRole("radio", { name: "직접" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    const size = screen.getByRole("spinbutton", { name: "직접 적기" });
    expect(size).toHaveValue(37);
    await user.clear(size);
    await user.tab();
    expect(size).toHaveValue(37);
  });
});
