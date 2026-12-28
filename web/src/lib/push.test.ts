import { describe, expect, it } from "vitest";

import {
  cleanTimes,
  everyLabel,
  keyBytes,
  newTime,
  timeLabel,
} from "@/lib/push";

/** 복습 알림 — 간격 · 시각을 말로 바꾸기, 정한 시각 고르기, 서버 공개 키(base64url)를 바이트로. */

describe("everyLabel", () => {
  it("분 · 시간 · 하루로 읽는다", () => {
    expect(everyLabel(5)).toBe("5분");
    expect(everyLabel(60)).toBe("1시간");
    expect(everyLabel(90)).toBe("1시간 30분");
    expect(everyLabel(180)).toBe("3시간");
    expect(everyLabel(1440)).toBe("하루");
  });
});

describe("keyBytes", () => {
  it("base64url(= 없이)을 바이트로 바꾼다", () => {
    const bytes = new Uint8Array([251, 239, 190, 255, 255, 255, 1]);
    const encoded = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    expect(encoded).toMatch(/-/);
    expect(encoded).toMatch(/_/);
    expect(Array.from(keyBytes(encoded))).toEqual(Array.from(bytes));
  });
});

describe("정한 시각", () => {
  it("HH:MM만 남기고 겹침 없이 이른 순으로, 최대 4개 — 비면 오후 6시", () => {
    expect(cleanTimes(["21:00", "08:30", "21:00"])).toEqual(["08:30", "21:00"]);
    expect(cleanTimes(["9:00", "24:00", "", "noon"])).toEqual(["18:00"]);
    expect(cleanTimes([])).toEqual(["18:00"]);
    expect(
      cleanTimes(["01:00", "02:00", "03:00", "04:00", "05:00"]),
    ).toHaveLength(4);
  });

  it("오전 · 오후로 읽는다", () => {
    expect(timeLabel("18:00")).toBe("오후 6:00");
    expect(timeLabel("00:30")).toBe("오전 12:30");
    expect(timeLabel("12:05")).toBe("오후 12:05");
    expect(timeLabel("09:00")).toBe("오전 9:00");
  });

  it("더할 시각은 아직 없는 것 중에서", () => {
    expect(newTime(["18:00"])).toBe("09:00");
    expect(newTime(["18:00", "09:00"])).toBe("12:00");
  });
});
