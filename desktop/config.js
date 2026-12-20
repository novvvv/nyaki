// 냐키 데스크탑 설정 — 기본값 위에 config.local.json(git에 안 올림), 그 위에 환경 변수를 덮는다.
//
// firebaseApiKey는 nyaki.kr과 같은 Firebase 웹 API 키다(web/.env.local의
// NEXT_PUBLIC_FIREBASE_API_KEY). 웹 페이지에도 그대로 실리는 공개 값이지만, 저장소에는
// 올리지 않는 지금 규칙을 따라 config.local.json에 둔다. 비어 있으면 로그인만 꺼진다.

const fs = require("node:fs");
const path = require("node:path");

const DEFAULTS = {
  webBase: "https://nyaki.kr",
  apiBase: "https://api.nyangki.com",
  firebaseApiKey: "",
  // 아래 둘은 시험할 때만 바꾼다(가짜 서버로).
  identityBase: "https://identitytoolkit.googleapis.com",
  secureTokenBase: "https://securetoken.googleapis.com",
};

const ENV = {
  webBase: "NYAKI_WEB_BASE",
  apiBase: "NYAKI_API_BASE",
  firebaseApiKey: "NYAKI_FIREBASE_API_KEY",
  identityBase: "NYAKI_IDENTITY_BASE",
  secureTokenBase: "NYAKI_SECURE_TOKEN_BASE",
};

function loadConfig(dir = __dirname, env = process.env) {
  let local = {};
  try {
    local = JSON.parse(fs.readFileSync(path.join(dir, "config.local.json"), "utf8"));
  } catch {
    // 없으면 기본값 — 로그인은 firebaseApiKey가 없다고 알린다.
  }
  const config = {};
  for (const [key, fallback] of Object.entries(DEFAULTS)) {
    const value = env[ENV[key]] ?? (typeof local[key] === "string" ? local[key] : fallback);
    // 주소 끝의 /는 뗀다 — 뒤에 경로를 붙인다.
    config[key] = key.endsWith("Base") ? value.replace(/\/+$/, "") : value.trim();
  }
  return config;
}

module.exports = { loadConfig };
