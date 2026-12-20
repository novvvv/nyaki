import { describe, expect, it } from "vitest";

import { desktopCallbackUrl, parseDesktopLoginRequest } from "./desktop-login";

const STATE = "s".repeat(22);
const CHALLENGE = "c".repeat(43);

function parse(query: string) {
  return parseDesktopLoginRequest(new URLSearchParams(query));
}

describe("parseDesktopLoginRequest — 앱이 연 로그인 주소 읽기", () => {
  it("앱이 만든 주소를 읽는다", () => {
    expect(parse(`port=52811&state=${STATE}&challenge=${CHALLENGE}`)).toEqual({
      port: 52811,
      state: STATE,
      challenge: CHALLENGE,
    });
  });

  it("하나라도 빠지면 버린다", () => {
    expect(parse(`state=${STATE}&challenge=${CHALLENGE}`)).toBeNull();
    expect(parse(`port=52811&challenge=${CHALLENGE}`)).toBeNull();
    expect(parse(`port=52811&state=${STATE}`)).toBeNull();
  });

  it("포트는 1024~65535의 숫자만", () => {
    for (const port of ["80", "1023", "65536", "99999", "52811a", "-1", "0x1F"]) {
      expect(parse(`port=${port}&state=${STATE}&challenge=${CHALLENGE}`)).toBeNull();
    }
    expect(parse(`port=1024&state=${STATE}&challenge=${CHALLENGE}`)).not.toBeNull();
    expect(parse(`port=65535&state=${STATE}&challenge=${CHALLENGE}`)).not.toBeNull();
  });

  it("state · challenge 모양이 틀리면 버린다", () => {
    expect(parse(`port=52811&state=short&challenge=${CHALLENGE}`)).toBeNull();
    expect(parse(`port=52811&state=${STATE}&challenge=${"c".repeat(42)}`)).toBeNull();
    expect(parse(`port=52811&state=${STATE}&challenge=${"c".repeat(42)}=`)).toBeNull();
    expect(parse(`port=52811&state=${STATE}%2F..&challenge=${CHALLENGE}`)).toBeNull();
  });
});

describe("desktopCallbackUrl — 앱으로 돌려보낼 주소", () => {
  const request = { port: 52811, state: STATE, challenge: CHALLENGE };

  it("늘 이 맥(127.0.0.1)의 앱 포트로 보낸다", () => {
    const url = new URL(desktopCallbackUrl(request, { code: "abc" }));
    expect(url.origin).toBe("http://127.0.0.1:52811");
    expect(url.pathname).toBe("/callback");
    expect(url.searchParams.get("state")).toBe(STATE);
    expect(url.searchParams.get("code")).toBe("abc");
    expect(url.searchParams.get("error")).toBeNull();
  });

  it("code에 특수 문자가 있어도 그대로 전한다", () => {
    const url = new URL(desktopCallbackUrl(request, { code: "a+b/c=&d" }));
    expect(url.searchParams.get("code")).toBe("a+b/c=&d");
  });

  it("취소는 code 없이 알린다", () => {
    const url = new URL(desktopCallbackUrl(request, { error: "cancelled" }));
    expect(url.searchParams.get("error")).toBe("cancelled");
    expect(url.searchParams.get("code")).toBeNull();
  });
});
