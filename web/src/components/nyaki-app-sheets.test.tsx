import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PushDenied } from "@/lib/push";

/**
 * 휴대폰 냐키 설정 시트의 '복습 알림'(웹 푸시) — 브라우저 알림 · 서버는 가짜로.
 * 지키는 것: 켜면 허락받고 구독한 뒤 서버에 간격 · 밤에는 쉬기와 함께 남긴다. 막으면 안내한다.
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

function settings(enabled: boolean, everyMinutes = 180, quiet = true) {
  return { enabled, everyMinutes, quiet, nextAt: null };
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
    async (_token: string, input: { everyMinutes: number; quiet: boolean }) =>
      settings(true, input.everyMinutes, input.quiet),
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
    expect(savePushSubscription).toHaveBeenCalledWith("test-token", {
      endpoint: ENDPOINT,
      keys: { p256dh: "pk", auth: "au" },
      everyMinutes: 180,
      quiet: true,
    });
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
    expect(screen.getByLabelText("알림 간격")).toHaveValue(180);
    expect(screen.getByText(/지금은 3시간마다다냥/)).toBeInTheDocument();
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

  it("이미 켠 기기는 서버 값을 보여 주고, 간격 · 밤에는 쉬기를 바꾸면 다시 남긴다", async () => {
    currentSubscription.mockResolvedValue(fakeSubscription());
    getPushSubscription.mockResolvedValue(settings(true, 60, true));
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
    expect(screen.queryByLabelText("알림 간격")).toBeNull();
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

  it("원하는 수를 적으면 남기고, 1~100을 넘으면 끝으로 맞춘다", async () => {
    const user = userEvent.setup();
    renderSheet();
    const size = screen.getByRole("spinbutton", { name: "한 번에 볼 카드" });
    expect(size).toHaveValue(10);

    await user.clear(size);
    await user.type(size, "37{Enter}");
    expect(size).toHaveValue(37);
    expect(
      JSON.parse(window.localStorage.getItem("nyaki.app.review") ?? "{}").size,
    ).toBe(37);

    await user.clear(size);
    await user.type(size, "500");
    await user.tab();
    expect(size).toHaveValue(100);
  });

  it("비우고 나가면 원래 수로 돌아간다", async () => {
    const user = userEvent.setup();
    renderSheet();
    const size = screen.getByRole("spinbutton", { name: "한 번에 볼 카드" });
    await user.clear(size);
    await user.tab();
    expect(size).toHaveValue(10);
  });
});
