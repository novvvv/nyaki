import { describe, expect, it } from "vitest";

import { everyLabel, keyBytes } from "@/lib/push";

/** 복습 알림 — 간격을 말로 바꾸기, 서버 공개 키(base64url)를 바이트로. */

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
