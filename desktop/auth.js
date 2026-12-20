// 웹 냐키 계정으로 로그인 — 브라우저(nyaki.kr)에서 로그인한 계정을 앱으로 넘겨받는다.
//
// Google은 앱 안의 창(Electron)에서 하는 로그인을 막는다. 그래서:
//   1. verifier(비밀 난수)와 그 SHA-256(challenge), state(임의의 값)를 만든다.
//   2. 이 맥 안에서만 받는 주소(127.0.0.1:임의 포트/callback)를 잠깐 연다.
//   3. 기본 브라우저로 nyaki.kr/desktop-login?port&state&challenge 를 연다.
//      웹에서 "냐키 앱에서 계속하기"를 누르면 서버가 일회용 code를 주고, 브라우저가
//      127.0.0.1/callback?code&state 로 돌아온다.
//   4. state가 맞으면 서버에 code + verifier를 내고 Firebase custom token을 받는다.
//   5. custom token으로 Firebase에 로그인(REST) → ID token(1시간) + refresh token.
//   6. 서버가 그 ID token을 받는지 한 번 확인하고, refresh token을 저장한다(store — 맥
//      키체인으로 암호화하는 쪽은 main.js가 준다). 그 뒤로는 refresh token으로 ID token을
//      새로 받으니 다시 로그인할 일이 없다.
//
// 바깥(fetch · 브라우저 열기 · 저장 · 시계)은 모두 받아서 쓴다 — 가짜로 바꿔 시험할 수 있게.

const crypto = require("node:crypto");
const http = require("node:http");

/** 브라우저에서 로그인을 마칠 때까지 기다리는 시간. */
const WAIT_MS = 5 * 60_000;
/** ID token이 이만큼 남으면 미리 새로 받는다. */
const REFRESH_MARGIN_MS = 60_000;

class LoginCancelled extends Error {
  constructor() {
    super("로그인을 취소했어요.");
    this.name = "LoginCancelled";
  }
}

function base64url(buffer) {
  return buffer.toString("base64url");
}

/** 127.0.0.1 HTML 결과 화면 — 브라우저 탭에 보인다. */
function resultPage(title, body) {
  const escape = (text) =>
    String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${escape(title)} · 냐키</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f7f5f0;color:#1a1a1a;
font:15px/1.6 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",sans-serif}
main{max-width:420px;padding:32px;text-align:center}h1{font-size:20px;margin:0 0 8px}p{margin:0;color:#6b6358}</style>
</head><body><main><h1>${escape(title)}</h1><p>${escape(body)}</p></main></body></html>`;
}

function createAuth({ config, store, openExternal, fetchImpl = fetch, now = () => Date.now() }) {
  /** { refreshToken, uid, email, name } — 저장해 둔 로그인. */
  let session = store.load();
  let idToken = null;
  let idTokenExpiresAt = 0;
  /** 브라우저에서 로그인을 기다리는 중이면 { cancel }. */
  let pending = null;

  function account() {
    return session ? { uid: session.uid, email: session.email, name: session.name } : null;
  }

  async function postJson(url, body, headers = {}) {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    return { response, data };
  }

  /** Firebase Auth REST(identitytoolkit). 실패하면 Firebase가 준 사유를 담아 던진다. */
  async function firebase(method, body) {
    const url = `${config.identityBase}/v1/accounts:${method}?key=${encodeURIComponent(config.firebaseApiKey)}`;
    const { response, data } = await postJson(url, body);
    if (!response.ok) {
      throw new Error(`Firebase 로그인에 실패했어요. (${data?.error?.message ?? response.status})`);
    }
    return data;
  }

  function remember(token, expiresInSeconds) {
    idToken = token;
    idTokenExpiresAt = now() + Number(expiresInSeconds || 3600) * 1000;
  }

  /** 서버에 code + verifier를 내고 Firebase에 로그인한다. 끝나면 저장까지. */
  async function complete(code, verifier) {
    const exchange = await postJson(`${config.apiBase}/v1/desktop-login/exchange`, { code, verifier });
    if (!exchange.response.ok || typeof exchange.data?.custom_token !== "string") {
      const detail = typeof exchange.data?.detail === "string" ? exchange.data.detail : null;
      throw new Error(detail ?? `서버에서 로그인 키를 받지 못했어요. (${exchange.response.status})`);
    }

    const signedIn = await firebase("signInWithCustomToken", {
      token: exchange.data.custom_token,
      returnSecureToken: true,
    });
    const lookup = await firebase("lookup", { idToken: signedIn.idToken });
    const user = lookup?.users?.[0] ?? {};

    // 서버가 이 ID token을 받는지 확인 — 받아야 웹과 같은 단어장을 쓸 수 있다.
    const check = await fetchImpl(`${config.apiBase}/v1/me/features`, {
      headers: { Authorization: `Bearer ${signedIn.idToken}` },
    });
    if (!check.ok) throw new Error(`서버가 로그인을 받지 않았어요. (${check.status})`);

    session = {
      refreshToken: signedIn.refreshToken,
      uid: user.localId ?? signedIn.localId ?? "",
      email: user.email ?? "",
      name: user.displayName ?? "",
    };
    remember(signedIn.idToken, signedIn.expiresIn);
    store.save(session);
    return account();
  }

  /** 127.0.0.1의 빈 포트를 하나 연다. */
  function listen() {
    return new Promise((resolve, reject) => {
      const server = http.createServer();
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => resolve(server));
    });
  }

  function isWaiting() {
    return pending !== null;
  }

  /** 기다리던 로그인을 그만둔다(login()은 LoginCancelled로 끝난다). */
  function cancel() {
    pending?.cancel();
  }

  /**
   * 브라우저로 로그인한다. 끝나면 account()를 돌려준다. 이미 기다리는 중이면 그것을
   * 그만두고 새로 시작한다(예전 브라우저 탭의 code는 state가 달라 받지 않는다).
   */
  async function login() {
    cancel();
    if (!config.firebaseApiKey) {
      throw new Error("Firebase 키가 없어요. desktop/config.local.json에 firebaseApiKey를 넣어 주세요.");
    }
    const verifier = base64url(crypto.randomBytes(32));
    const challenge = base64url(crypto.createHash("sha256").update(verifier).digest());
    const state = base64url(crypto.randomBytes(16));

    // 포트를 여는 동안에도 "기다리는 중"으로 보이게 먼저 자리를 잡는다.
    let cancelledEarly = false;
    pending = { cancel: () => (cancelledEarly = true) };
    const server = await listen();
    if (cancelledEarly) {
      server.close();
      pending = null;
      throw new LoginCancelled();
    }

    return new Promise((resolve, reject) => {
      let done = false;
      let busy = false;
      const timer = setTimeout(
        () => finish(new Error("시간이 지났어요. 다시 로그인해 주세요.")),
        WAIT_MS,
      );

      function finish(error, result) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (pending === mine) pending = null;
        server.close();
        if (error) reject(error);
        else resolve(result);
      }
      const mine = { cancel: () => finish(new LoginCancelled()) };
      pending = mine;

      function reply(res, status, title, body) {
        res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", Connection: "close" });
        res.end(resultPage(title, body));
      }

      server.on("request", async (req, res) => {
        const url = new URL(req.url ?? "/", "http://127.0.0.1");
        if (req.method !== "GET" || url.pathname !== "/callback") {
          res.writeHead(404, { Connection: "close" });
          res.end();
          return;
        }
        // 이 앱이 만든 요청의 응답만 받는다. 아니면 무시하고 계속 기다린다.
        if (url.searchParams.get("state") !== state) {
          reply(res, 400, "이 요청은 받을 수 없어요", "냐키 앱이 기다리던 로그인이 아니에요. 앱 메뉴에서 다시 로그인해 주세요.");
          return;
        }
        if (busy || done) {
          reply(res, 409, "이미 처리했어요", "이 창은 닫아도 돼요.");
          return;
        }
        busy = true;
        if (url.searchParams.get("error")) {
          reply(res, 200, "로그인을 취소했어요", "이 창은 닫아도 돼요.");
          finish(new LoginCancelled());
          return;
        }
        try {
          const result = await complete(url.searchParams.get("code") ?? "", verifier);
          reply(res, 200, "로그인했어요", "맥 냐키 앱으로 돌아가세요. 이 창은 닫아도 돼요.");
          finish(null, result);
        } catch (error) {
          reply(res, 500, "로그인하지 못했어요", `${error.message} 냐키 앱 메뉴에서 다시 로그인해 주세요.`);
          finish(error);
        }
      });

      const { port } = server.address();
      const query = new URLSearchParams({ port: String(port), state, challenge });
      Promise.resolve(openExternal(`${config.webBase}/desktop-login?${query}`)).catch((error) =>
        finish(new Error(`브라우저를 열지 못했어요. (${error.message})`)),
      );
    });
  }

  /**
   * API에 붙일 ID token. 1시간짜리라 끝나 가면 refresh token으로 새로 받는다.
   * 로그인이 끝났으면(refresh token이 막힘) 로그아웃하고 null.
   */
  async function getIdToken() {
    if (!session) return null;
    if (idToken && idTokenExpiresAt - now() > REFRESH_MARGIN_MS) return idToken;

    const response = await fetchImpl(
      `${config.secureTokenBase}/v1/token?key=${encodeURIComponent(config.firebaseApiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: session.refreshToken }),
      },
    );
    const data = await response.json().catch(() => null);
    if (response.status === 400) {
      // 비밀번호 변경 · 계정 삭제 · 오래 안 씀 — 다시 로그인해야 한다.
      logout();
      return null;
    }
    if (!response.ok || typeof data?.id_token !== "string") {
      throw new Error(`로그인을 이어 가지 못했어요. (${data?.error?.message ?? response.status})`);
    }
    if (data.refresh_token && data.refresh_token !== session.refreshToken) {
      session = { ...session, refreshToken: data.refresh_token };
      store.save(session);
    }
    remember(data.id_token, data.expires_in);
    return idToken;
  }

  function logout() {
    cancel();
    session = null;
    idToken = null;
    idTokenExpiresAt = 0;
    store.clear();
  }

  return { account, login, cancel, logout, isWaiting, getIdToken };
}

module.exports = { createAuth, LoginCancelled };
