import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReviewGradeItem } from "@/lib/api-client";

/**
 * 채점 보내기 — 적어 두고, 1장마다 보내고, 서버가 받은 것만 지운다.
 *
 * 2026-12-21에 웹 테스트에서 80번쯤 채점했는데 30번만 서버에 갔다. 채점을 메모리에 모았다가
 * 세션이 끝날 때 보냈는데, 도중에 메인으로 가서 나머지가 사라졌다. 여기서는 그런 길이
 * 다시 생기지 않는지 본다.
 */

const pushGrades = vi.fn();
const pushGradesBeacon = vi.fn();

vi.mock("@/lib/api-client", () => ({
  pushGrades: (...args: unknown[]) => pushGrades(...args),
  pushGradesBeacon: (...args: unknown[]) => pushGradesBeacon(...args),
}));

const getToken = async () => "token";

function grade(id: string, value: "again" | "good" = "good"): ReviewGradeItem {
  return {
    id,
    wordId: `w-${id}`,
    cardId: `w-${id}:recognition`,
    grade: value,
    reviewedAt: "2026-12-21T05:00:00.000Z",
  };
}

function ids(call: number): string[] {
  return (pushGrades.mock.calls[call][1] as ReviewGradeItem[]).map((g) => g.id);
}

/** 상태가 모듈에 있어서 테스트마다 새로 불러온다. */
async function fresh() {
  vi.resetModules();
  return import("./grade-outbox");
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  pushGrades.mockResolvedValue({ applied: 1, skipped: 0, missing: 0 });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("grade-outbox", () => {
  it("채점하면 바로 보내고, 서버가 받으면 적어 둔 것을 지운다", async () => {
    const outbox = await fresh();
    await outbox.recordGrade("a", getToken, grade("1"));

    expect(pushGrades).toHaveBeenCalledOnce();
    expect(ids(0)).toEqual(["1"]);
    expect(outbox.pendingGradeCount("a")).toBe(0);
  });

  it("요청은 한 번에 하나 — 보내는 동안 쌓인 것은 끝난 뒤 순서대로 한 번에", async () => {
    const outbox = await fresh();
    let finish!: () => void;
    pushGrades.mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve({}))),
    );

    const first = outbox.recordGrade("b", getToken, grade("1"));
    await vi.waitFor(() => expect(pushGrades).toHaveBeenCalledOnce());
    // 첫 요청이 끝나기 전에 두 장을 더 채점한다.
    void outbox.recordGrade("b", getToken, grade("2", "again"));
    void outbox.recordGrade("b", getToken, grade("3"));
    expect(pushGrades).toHaveBeenCalledOnce();

    finish();
    await first;
    expect(pushGrades).toHaveBeenCalledTimes(2);
    expect(ids(1)).toEqual(["2", "3"]);
    expect(outbox.pendingGradeCount("b")).toBe(0);
  });

  it("100개씩 나눠 보낸다 — 서버가 한 번에 받는 상한", async () => {
    window.localStorage.setItem(
      "nyaki.pendingGrades.c",
      JSON.stringify(Array.from({ length: 230 }, (_, i) => grade(String(i)))),
    );
    const outbox = await fresh();
    await outbox.sendGrades("c", getToken);

    expect(pushGrades.mock.calls.map((call) => call[1].length)).toEqual([100, 100, 30]);
    expect(ids(0)[0]).toBe("0");
    expect(ids(2).at(-1)).toBe("229");
    expect(outbox.pendingGradeCount("c")).toBe(0);
  });

  it("실패하면 남겨 두었다가 잠시 뒤 다시 보낸다", async () => {
    vi.useFakeTimers();
    const outbox = await fresh();
    pushGrades.mockRejectedValueOnce(new Error("network"));

    await outbox.recordGrade("d", getToken, grade("1"));
    expect(outbox.pendingGradeCount("d")).toBe(1);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(pushGrades).toHaveBeenCalledTimes(2);
    expect(ids(1)).toEqual(["1"]);
    expect(outbox.pendingGradeCount("d")).toBe(0);
  });

  it("로그인 토큰이 없으면 보내지 않고 남겨 둔다", async () => {
    const outbox = await fresh();
    await outbox.recordGrade("e", async () => null, grade("1"));

    expect(pushGrades).not.toHaveBeenCalled();
    expect(outbox.pendingGradeCount("e")).toBe(1);
  });

  it("서버가 내용을 받지 않는다고 답하면(422) 버리고 뒤의 채점을 보낸다", async () => {
    window.localStorage.setItem(
      "nyaki.pendingGrades.f",
      JSON.stringify(Array.from({ length: 101 }, (_, i) => grade(String(i)))),
    );
    const outbox = await fresh();
    pushGrades.mockRejectedValueOnce(
      Object.assign(new Error("invalid"), { status: 422 }),
    );
    await outbox.sendGrades("f", getToken);

    expect(pushGrades).toHaveBeenCalledTimes(2);
    expect(ids(1)).toEqual(["100"]);
    expect(outbox.pendingGradeCount("f")).toBe(0);
  });

  it("로그인 · 서버 문제(401 · 500)로는 버리지 않는다", async () => {
    const outbox = await fresh();
    pushGrades.mockRejectedValueOnce(
      Object.assign(new Error("unauthorized"), { status: 401 }),
    );
    await outbox.recordGrade("g", getToken, grade("1"));
    expect(outbox.pendingGradeCount("g")).toBe(1);

    pushGrades.mockRejectedValueOnce(Object.assign(new Error("boom"), { status: 500 }));
    await outbox.sendGrades("g", getToken);
    expect(outbox.pendingGradeCount("g")).toBe(1);
  });

  it("계정마다 따로 적는다 — 다른 계정의 채점을 보내지 않는다", async () => {
    const outbox = await fresh();
    pushGrades.mockRejectedValueOnce(new Error("network"));
    await outbox.recordGrade("h1", getToken, grade("mine"));

    await outbox.recordGrade("h2", getToken, grade("theirs"));
    expect(ids(1)).toEqual(["theirs"]);
    expect(outbox.pendingGradeCount("h1")).toBe(1);
    expect(outbox.pendingGradeCount("h2")).toBe(0);
  });

  it("탭이 닫힐 때 남은 채점을 기다리지 않고 보낸다(keepalive)", async () => {
    const outbox = await fresh();
    pushGrades.mockRejectedValueOnce(new Error("network"));
    await outbox.recordGrade("i", getToken, grade("1"));

    window.dispatchEvent(new Event("pagehide"));

    expect(pushGradesBeacon).toHaveBeenCalledOnce();
    const [token, batch] = pushGradesBeacon.mock.calls[0];
    expect(token).toBe("token");
    expect(batch.map((g: ReviewGradeItem) => g.id)).toEqual(["1"]);
    // 받았는지 모르니 지우지 않는다 — 다음에 또 가도 서버가 id로 걸러 낸다.
    expect(outbox.pendingGradeCount("i")).toBe(1);
  });

  it("남은 게 없으면 탭이 닫혀도 아무것도 보내지 않는다", async () => {
    const outbox = await fresh();
    await outbox.recordGrade("j", getToken, grade("1"));

    window.dispatchEvent(new Event("pagehide"));
    expect(pushGradesBeacon).not.toHaveBeenCalled();
  });
});
