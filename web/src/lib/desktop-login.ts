/**
 * 맥 냐키 앱 로그인 — 앱이 브라우저로 연 /desktop-login 주소를 읽고, 결과를 앱으로 돌려보낼 주소를 만든다.
 *
 * 앱은 자기 맥 안에서만 받는 주소(127.0.0.1:port/callback)를 잠깐 열어 두고 기다린다.
 * 돌려보낼 곳은 늘 127.0.0.1로 고정한다 — 주소창의 값으로 다른 곳에 code를 보낼 수 없다.
 *
 * - port: 앱이 연 포트(1024~65535)
 * - state: 앱이 만든 임의의 값. 돌아온 응답이 자기 요청의 것인지 앱이 확인한다
 * - challenge: 앱만 아는 verifier의 SHA-256(base64url, 43자). 서버가 code에 붙여 둔다
 */
export interface DesktopLoginRequest {
  port: number;
  state: string;
  challenge: string;
}

const STATE = /^[A-Za-z0-9_-]{16,128}$/;
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;

export function parseDesktopLoginRequest(
  params: Pick<URLSearchParams, "get">,
): DesktopLoginRequest | null {
  const rawPort = params.get("port") ?? "";
  const state = params.get("state") ?? "";
  const challenge = params.get("challenge") ?? "";
  if (!/^\d{4,5}$/.test(rawPort)) return null;
  const port = Number(rawPort);
  if (port < 1024 || port > 65535) return null;
  if (!STATE.test(state) || !CHALLENGE.test(challenge)) return null;
  return { port, state, challenge };
}

/** 앱으로 돌려보낼 주소. code를 실어 보내거나, 사용자가 취소했다고 알린다. */
export function desktopCallbackUrl(
  request: DesktopLoginRequest,
  result: { code: string } | { error: "cancelled" },
): string {
  const query = new URLSearchParams({ state: request.state });
  if ("code" in result) query.set("code", result.code);
  else query.set("error", result.error);
  return `http://127.0.0.1:${request.port}/callback?${query.toString()}`;
}
