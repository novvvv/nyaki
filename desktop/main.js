// 냐키 데스크탑(프로토타입) — 화면 오른쪽 아래에 냐키를 띄워 두고,
// 냐키를 누르면 채팅 창이 열린다. 채팅의 "화면 읽기"나 단축키로 고른 영역을 사진으로 보내면
// 냐키가 읽은 글자와 번역을 답으로 보내 준다.
//
// 흐름: 읽을 곳 고르기(모니터마다 어두운 선택 창 — renderer/select.*) → 고른 사각형만
//       screencapture -R로 임시 PNG → 줄인 JPEG(채팅 사진) · native/bin/nyaki-ocr(Live Text —
//       가로 · 세로쓰기, 못 쓰면 Apple Vision) → 글자 → 채팅. 임시 PNG는 바로 지운다.
// 기록: 로그인하면 냐키 서버(chat-log.js — 휴대폰 nyaki.kr/app과 같은 기록), 아니면 이 맥에만
//       (history.js) 남긴다. 처음 로그인한 계정에는 이 맥 기록을 한 번 옮긴다. 채팅의 "단어장에 추가"
//       (웹 단어 추가 폼과 같은 칸)로 만든 단어는 냐키 단어장(nyaki.kr과 같은 서버)에 넣는다(vocab.js).
//       맥 기본 고르기(screencapture -i)는 커서만 십자로 바뀌어서 아무것도 안 뜬 것처럼
//       보였다 — 그래서 고르는 화면을 직접 그린다.
// 번역: 읽은 글자를 먼저 말풍선에 띄우고, 이어서 native/bin/nyaki-translate(Apple 번역,
//       맥 안에서만)로 한국어로 옮겨 그 아래에 채운다. 언어 데이터가 없으면 받으라고 알린다.
// 로그인: 메뉴 막대 → "웹 냐키 계정으로 로그인…" — 브라우저(nyaki.kr)에서 로그인한 계정을
//       넘겨받는다(auth.js). 로그인은 맥 키체인으로 암호화해 사용자 데이터 폴더에 둔다.

const {
  app,
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  clipboard,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  net,
  protocol,
  safeStorage,
  screen,
  shell,
  systemPreferences,
} = require("electron");
const { execFile } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

// 설치한 앱(냐키.app)도 커서로 켠 개발 버전과 같은 데이터 폴더(~/Library/Application Support/
// nyaki-desktop)를 쓴다 — 채팅 기록 · 설정이 이어지고, 같은 폴더의 "한 번에 하나" 잠금 때문에
// 둘이 함께 켜지지도 않는다. 이름이 정해지기 전(맨 처음)에 바꿔야 한다.
app.setPath("userData", path.join(app.getPath("appData"), "nyaki-desktop"));

const { createAi } = require("./ai");
const { LoginCancelled, createAuth } = require("./auth");
const { createChatLog } = require("./chat-log");
const { loadConfig } = require("./config");
const { createHistory } = require("./history");
const { createReview } = require("./review");
const { WORD_LIMITS, createVocab } = require("./vocab");

/** 화면 글자 읽기 단축키 — 맥 스크린샷(⌘⇧3 · 4 · 5) 옆이라 외우기 쉽다. */
const SHORTCUT = "CommandOrControl+Shift+2";
const SHORTCUT_LABEL = "⌘⇧2";

/** 창 크기 — 냐키(오른쪽 아래)와 그 위 채팅 창(340×640)이 들어갈 만큼. 투명한 자리는 클릭이 뒤로 간다. */
const WIN_WIDTH = 380;
const WIN_HEIGHT = 860;
/** 크게 보기(prefs.chatWide) — 채팅 창 600에 양옆 여백은 보통과 같게. 왼쪽으로 넓어진다. */
const WIDE_WIN_WIDTH = 640;

/** 지금 창 너비 — 크게 보기면 넓게. */
function winWidth() {
  return prefs.chatWide ? WIDE_WIN_WIDTH : WIN_WIDTH;
}
/** 채팅 사진 — 긴 쪽을 이만큼으로 줄여 JPEG로. 서버 한도(2MB)보다 넉넉히 작게. */
const PHOTO_MAX_SIDE = 1600;
const PHOTO_MAX_BYTES = 1_500_000;
/** 카드 사진 — 웹(web/src/lib/photo.ts)처럼 긴 쪽 1000px로 줄여 올린다. */
const CARD_PHOTO_MAX_SIDE = 1000;
/** 폼에서 고를 수 있는 사진 — 웹(web/src/lib/photo.ts)과 같은 형식 · 원본 크기 */
const PICK_TYPES = ["jpg", "jpeg", "png", "webp"];
const PICK_MAX_BYTES = 10 * 1024 * 1024;
/** 화면에 보이는 말 — 냥키(사람)는 "~요", 냐키(하얀 고양이)는 냥체(renderer.js LINES와 같은 말투). */
function speak(plain, cat) {
  return character === "cat" ? cat : plain;
}
const PICK_MESSAGES = {
  type: () => speak("JPG, PNG, WebP 사진만 넣을 수 있어요.", "JPG, PNG, WebP 사진만 넣을 수 있다냥."),
  size: () => speak("10MB보다 큰 사진은 넣을 수 없어요.", "10MB보다 큰 사진은 못 넣는다냥."),
  busy: () => speak("다른 곳을 고르는 중이에요. 끝나면 다시 눌러 주세요.", "다른 곳을 고르는 중이다냥. 끝나면 다시 눌러 달라냥."),
  capture: () => speak("화면을 찍지 못했어요.", "화면을 못 찍었다냥."),
  permission: () =>
    speak(
      "화면을 볼 수 없어요. 설정 열기에서 냐키를 켠 뒤 냐키를 다시 켜 주세요.",
      "화면을 볼 수 없다냥. 설정 열기에서 냐키를 켠 뒤 다시 켜 달라냥.",
    ),
};
/** 화면 오른쪽 끝에서 띄우는 거리 */
const MARGIN = 16;

// 설치한 앱에서는 Swift 도우미가 app.asar 밖(app.asar.unpacked)에 있다 — 묶음 안의 파일은 실행할 수 없다.
const NATIVE_BIN = path.join(__dirname.replace(/\.asar$/, ".asar.unpacked"), "native", "bin");
const OCR_BIN = path.join(NATIVE_BIN, "nyaki-ocr");
const TRANSLATE_BIN = path.join(NATIVE_BIN, "nyaki-translate");
/** 번역할 언어 */
const TARGET_LANGUAGE = "ko";
const SCREEN_SETTINGS =
  "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture";
/** 시스템 설정 → 일반 → 언어 및 지역(맨 아래 "번역 언어…"에서 언어 데이터를 받는다) */
const TRANSLATION_SETTINGS = "x-apple.systempreferences:com.apple.Localization-Settings.extension";

/**
 * 원문 언어 코드를 번역 사이트가 아는 모양으로. 모르면 null(사이트가 알아서 감지).
 * 중국어는 NaturalLanguage가 zh-Hans · zh-Hant로 주는데, 파파고 · 구글은 zh-CN · zh-TW, DeepL은 zh.
 */
function siteLanguage(source, service) {
  if (typeof source !== "string" || !/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(source)) return null;
  if (source.startsWith("zh")) {
    if (service === "deepl") return "zh";
    return source === "zh-Hant" ? "zh-TW" : "zh-CN";
  }
  return source.split("-")[0];
}

/**
 * 다른 번역기 — 원문을 넣은 채로 브라우저에서 연다(원문 언어 → TARGET_LANGUAGE).
 * DeepL은 주소의 # 뒤를 "원문언어/번역언어/글"로 읽어서, 글 속의 /는 \/로 막아 둔다.
 * DeepL은 원문 언어를 비워 둘 수 없어서 모를 때는 일본어로 둔다.
 */
const TRANSLATORS = {
  papago: (text, source) =>
    `https://papago.naver.com/?sk=${siteLanguage(source, "papago") ?? "auto"}&tk=${TARGET_LANGUAGE}&st=${encodeURIComponent(text)}`,
  deepl: (text, source) =>
    `https://www.deepl.com/translator#${siteLanguage(source, "deepl") ?? "ja"}/${TARGET_LANGUAGE}/${encodeURIComponent(text.replace(/\//g, "\\/"))}`,
  google: (text, source) =>
    `https://translate.google.com/?sl=${siteLanguage(source, "google") ?? "auto"}&tl=${TARGET_LANGUAGE}&text=${encodeURIComponent(text)}&op=translate`,
};

/** @type {BrowserWindow | null} */
let win = null;
/** @type {Tray | null} */
let tray = null;
let busy = false;

/** 오른쪽 아래 캐릭터 — 냐키(하얀 고양이, 코드로 그림). 고른 건 settings.json에 둔다.
 *  냥키(사람 그림, 키 nyaki)는 잠시 뺐다 — 다시 넣으려면 아래 줄을 살리면 메뉴 막대 '캐릭터'가 돌아온다.
 *  예전에 냥키를 골랐던 설정도 냐키로 연다. 키(nyaki · cat)는 저장된 설정과 맞추려고 그대로 둔다. */
const CHARACTERS = [
  // ["nyaki", "냥키"],
  ["cat", "냐키"],
];
let character = "cat";
/** 웹 냐키 계정 로그인(auth.js) — app이 준비된 뒤 만든다(키체인을 쓰므로). */
let auth = null;
/** 채팅 기록 — 이 맥에만(history.js, 로그인 전) · 냐키 서버(chat-log.js, 로그인하면). store()로 고른다. */
let history = null;
let chatLog = null;
/** 냐키 단어장에 단어 넣기(vocab.js) */
let vocab = null;
/** 냐키 AI 채팅(티켓 한 장에 한 번) — ai.js */
let ai = null;
/** 복습 알림 · 채점(review.js) */
let review = null;
/** 마지막 맥 알림 — 붙잡아 두지 않으면 사라져서 눌러도 아무 일이 없다. */
let reviewNotice = null;
/** 지금 묻는 중인 질문 — 화면이 정한 id → 그만두기 */
const asking = new Map();
/** 단어장에 추가할 때 마지막으로 고른 단어장 — 다음에 먼저 고른다(settings.json). */
let lastBookId = null;
/** 폼에서 고른 사진 — 열쇠 → 줄인 JPEG. 화면에는 열쇠와 미리보기만 준다. 마지막 하나만 둔다. */
const pickedPhotos = new Map();
let config = null;
/** 끌어서 옮기는 중 — 커서를 따라 창을 움직인다. */
let drag = null;

// ── 자리 ─────────────────────────────────────────────────
// 창은 투명한 380×680이고 캐릭터는 그 오른쪽 아래 구석에 있다(나머지는 말풍선 · 채팅 자리).
// 창이 화면 끝에 닿으면 창은 거기 두고, 창 안에서 캐릭터를 더 민다(shift — 오른쪽 · 아래에서
// 더 떨어뜨리는 px). 그래서 캐릭터가 화면 네 귀퉁이 끝까지 간다. 말풍선은 화면 쪽이
// 캐릭터를 따라 놓는다(renderer.js placeBubble).

/** 캐릭터 칸 — style.css의 .nyaki · .cat(창 오른쪽 · 아래에서 떨어진 거리, 크기)과 맞춘다. */
const CHARACTER_BOX = {
  nyaki: { right: 8, bottom: 0, width: 150, height: 184 },
  cat: { right: 8, bottom: 4, width: 120, height: 90 },
};

/** 마지막으로 놓은 창 자리 — 맥이 창을 옮기면 여기로 되돌린다. */
let placed = null;
/** 창 안에서 캐릭터를 민 만큼 */
let shift = { right: 0, up: 0 };

function send(state) {
  if (win && !win.isDestroyed()) win.webContents.send("nyaki:state", state);
}

// ── 설정 — 사용자 데이터 폴더(~/Library/Application Support/nyaki-desktop)의 settings.json ──

function settingsFile() {
  return path.join(app.getPath("userData"), "settings.json");
}

/**
 * 채팅 설정.
 * "단어장에 추가" 토글 — 캡처한 줄에서 폼을 열 때. capturePhoto: 고른 화면을 카드 사진으로 넣어 둔다.
 * captureAsExample: 원문 · 번역을 예문 · 예문 뜻에(끄면 단어 · 의미에). 처음 값은 예전 그대로.
 * "화면" — skin: 미니멀(웹 미니멀처럼 종이 · 먹, 처음 값) · 냐키(예전 모양). theme: 미니멀의 밝기
 * (처음 값은 dark, system은 맥 설정을 따른다).
 * "AI" — aiEmphasis: AI로 채울 때 예문 속 단어를 칠한다. emphasisBold · emphasisUnderline ·
 * emphasisHighlight: 칠하는 모양(겹쳐도 된다, 처음 값은 굵게 + 밑줄). ticketBurst: 티켓을 쓸 때
 * 큰 티켓이 찢어지는 움직임(끄면 남은 장수 숫자만 굴러 준다). captureExplain: 캡처해서 읽으면 곧바로
 * 냐키에게 설명을 묻는다(뜻 + 중요한 단어 · 표현, 티켓 한 장 — 처음엔 켜짐).
 * openAtLogin: 맥에 로그인하면 냐키도 켠다(맥 로그인 항목). 설치한 앱에서만 — 커서로 켠 개발
 * 버전(Electron)을 로그인 항목에 넣으면 안 되니 설정 화면에도 보이지 않는다.
 * "복습" — reviewRemind: 복습할 단어가 있으면 알린다. reviewMode: 알리는 때 — times(매일 정한 시각에,
 * 처음 값) · every(간격마다). reviewTimes: 정한 시각("HH:MM" 1~4개, 처음엔 오후 6시 하나 — 휴대폰 냐키와
 * 같다). reviewEvery: 알림 간격(분, 5~1440).
 * reviewAlert: 알리는 곳(bubble 말풍선 · notify 맥 알림 · both 둘 다). reviewQuiet: 간격마다일 때 밤 11시~
 * 아침 8시에는 알리지 않는다(정한 시각은 고른 시각이라 보지 않는다). reviewSize: 복습 화면에서 한 번에 볼 카드 수(5 · 10 · 20장 중에 고르거나 1~200장을 직접 적는다). reviewShuffle: 랜덤 섞기 — 오늘 복습할
 * 카드에서 무작위로 고른다(끄면 오래 밀린 순서대로). reviewExampleFront: 예문 먼저 보기 — 카드 앞면에
 * 일본어 예문을 같이 보여 준다(예문 뜻은 뒤집어야, 처음엔 켜짐). reviewBooks: 복습할 단어장(id 목록, null이면 전체)
 * — 복습 머리말의 단어장 고르기로 바꾼다. 복습 알림 숫자도 이 단어장 것만 센다.
 * chatWide: 크게 보기 — 채팅 머리말의 단추로 켜고 끈다. 창이 왼쪽으로 넓어지고 캐릭터 자리는 그대로.
 */
const prefs = {
  capturePhoto: true,
  captureAsExample: false,
  skin: "minimal",
  theme: "dark",
  aiEmphasis: true,
  emphasisBold: true,
  emphasisUnderline: true,
  emphasisHighlight: false,
  ticketBurst: true,
  captureExplain: true,
  openAtLogin: true,
  reviewRemind: true,
  reviewMode: "times",
  reviewTimes: ["18:00"],
  reviewEvery: 180,
  reviewAlert: "bubble",
  reviewQuiet: true,
  reviewSize: 10,
  reviewShuffle: true,
  reviewPhotoBg: false,
  reviewExampleFront: true,
  reviewBooks: null,
  chatWide: false,
};
/** 고르는 설정의 값 — 여기도 PREF_NUMBERS에도 없는 설정은 켜고 끄는 것(true · false)이다. */
const PREF_CHOICES = {
  skin: ["minimal", "nyaki"],
  theme: ["system", "light", "dark"],
  reviewAlert: ["bubble", "notify", "both"],
  reviewMode: ["times", "every"],
};
/** 적는 숫자 설정 — [가장 작은 값, 가장 큰 값](정수) */
// reviewSize는 200장까지 — 랜덤 섞기가 한 번에 200장(review.js SHUFFLE_POOL)을 받아 그 안에서 고른다.
const PREF_NUMBERS = { reviewEvery: [5, 1440], reviewSize: [1, 200] };

/** 복습할 단어장 — null(전체) 또는 단어장 id 목록(빈 목록은 '고른 단어장 없음'). */
function validBooks(value) {
  return (
    value === null ||
    (Array.isArray(value) &&
      value.length <= 500 &&
      value.every((id) => typeof id === "string" && id.length > 0 && id.length <= 200))
  );
}

/** 정한 시각 — "HH:MM" 1~4개, 겹침 없이 이른 순(set-pref가 맞춰서 남긴다). */
const MAX_REVIEW_TIMES = 4;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function validTimes(value) {
  return (
    Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= MAX_REVIEW_TIMES &&
    value.every((time) => typeof time === "string" && TIME_PATTERN.test(time)) &&
    new Set(value).size === value.length
  );
}

function validPref(key, value) {
  if (!Object.hasOwn(prefs, key)) return false;
  if (key === "reviewBooks") return validBooks(value);
  if (key === "reviewTimes") return validTimes(value);
  const choices = PREF_CHOICES[key];
  if (choices) return choices.includes(value);
  const range = PREF_NUMBERS[key];
  if (range) return Number.isInteger(value) && value >= range[0] && value <= range[1];
  return typeof value === "boolean";
}

function loadSettings() {
  try {
    const saved = JSON.parse(fs.readFileSync(settingsFile(), "utf8"));
    if (CHARACTERS.some(([id]) => id === saved.character)) character = saved.character;
    if (typeof saved.lastBookId === "string") lastBookId = saved.lastBookId;
    for (const key of Object.keys(prefs)) {
      if (validPref(key, saved[key])) prefs[key] = saved[key];
    }
  } catch {
    // 처음 켤 때는 파일이 없다 — 기본값(냐키).
  }
}

/** 맥 로그인 항목을 설정에 맞춘다 — 설치한 앱에서만. */
function applyLoginItem() {
  if (!app.isPackaged) return;
  try {
    app.setLoginItemSettings({ openAtLogin: prefs.openAtLogin });
  } catch (error) {
    console.warn("로그인 항목을 바꾸지 못했어요.", error);
  }
}

function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify({ character, lastBookId, ...prefs }, null, 2));
  } catch (error) {
    console.warn("설정을 저장하지 못했어요.", error);
  }
}

function setCharacter(next) {
  if (next === character || !CHARACTERS.some(([id]) => id === next)) return;
  character = next;
  saveSettings();
  send({ kind: "character", character });
  // 크기가 달라서 — 지금 자리에서 다시 놓아 몸이 화면 밖으로 나가지 않게.
  placeAgain();
  updateTrayMenu();
}

/** 처음 자리 — 주 화면 작업 영역(메뉴 막대 · Dock 제외)의 오른쪽 아래. */
function homePosition() {
  const { workArea } = screen.getPrimaryDisplay();
  return {
    x: workArea.x + workArea.width - winWidth() - MARGIN,
    y: workArea.y + workArea.height - WIN_HEIGHT,
  };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/** 창을 (x, y)에 놓고 캐릭터를 창 안에서 (right, up)만큼 민다. 너비는 크게 보기에 따라. */
function setPlacement(x, y, right, up) {
  placed = { x, y };
  win?.setBounds({ x, y, width: winWidth(), height: WIN_HEIGHT });
  if (right !== shift.right || up !== shift.up) {
    shift = { right, up };
    send({ kind: "shift", ...shift });
  }
}

/**
 * 캐릭터가 늘 있는 자리(창 오른쪽 아래) 기준으로 창이 (anchorX, anchorY)에 있어야 할 때.
 * 창은 그 화면의 작업 영역(메뉴 막대 · Dock 제외) 안에 두고, 모자란 만큼은 캐릭터를
 * 창 안에서 민다. 캐릭터 몸은 늘 화면 안에 남는다.
 */
function placeAt(anchorX, anchorY, display) {
  const { workArea } = display;
  const box = CHARACTER_BOX[character];
  const width = winWidth();
  const x = clamp(anchorX, workArea.x, workArea.x + workArea.width - width);
  const y = clamp(anchorY, workArea.y, workArea.y + workArea.height - WIN_HEIGHT);
  setPlacement(
    x,
    y,
    clamp(x - anchorX, 0, width - box.right - box.width),
    clamp(y - anchorY, 0, WIN_HEIGHT - box.bottom - box.height),
  );
}

function goHome() {
  const { x, y } = homePosition();
  setPlacement(x, y, 0, 0);
}

/** 지금 캐릭터 자리 그대로 다시 놓는다 — 캐릭터를 바꾸면 크기가 달라서. */
function placeAgain() {
  if (!win) return;
  const [x, y] = win.getPosition();
  placeAt(x - shift.right, y - shift.up, screen.getDisplayMatching({ x, y, width: winWidth(), height: WIN_HEIGHT }));
}

/**
 * 크게 보기를 켜고 끈 뒤 — 캐릭터가 화면의 같은 자리에 남게, 늘어난(줄어든) 만큼 창을 왼쪽(오른쪽)으로.
 * 왼쪽에 자리가 모자라면 placeAt이 창을 화면 안에 두고 캐릭터를 창 안에서 민다.
 */
function placeForWidth(oldWidth) {
  if (!win) return;
  const [x, y] = win.getPosition();
  const anchorX = x - shift.right - (winWidth() - oldWidth);
  placeAt(anchorX, y - shift.up, screen.getDisplayMatching({ x, y, width: oldWidth, height: WIN_HEIGHT }));
}

function createWindow() {
  placed = homePosition();
  win = new BrowserWindow({
    ...placed,
    width: winWidth(),
    height: WIN_HEIGHT,
    transparent: true,
    backgroundColor: "#00000000",
    frame: false,
    hasShadow: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    // 맥이 이 창을 직접 옮기지 못하게. macOS 15의 창 타일링이 화면 귀퉁이로 끌어 놓은
    // 창을 화면 4분의 1 칸 가운데로 옮겨 버렸다. 옮기는 건 우리(setBounds)만 한다.
    movable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    // 다른 앱을 쓰다가 냐키를 한 번 눌러도 바로 반응하게(기본은 첫 클릭이 창 활성화로 끝난다).
    acceptFirstMouse: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.setAlwaysOnTop(true, "floating");
  // 데스크탑(스페이스)을 넘겨도, 전체 화면 앱 위에서도 보이게.
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // 처음에는 전부 통과 — 냐키 · 말풍선 위에 커서가 오면 화면 쪽에서 끈다(renderer.js).
  win.setIgnoreMouseEvents(true, { forward: true });

  // 다른 페이지로 가거나 새 창을 여는 일은 없다.
  win.webContents.on("will-navigate", (event) => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

  win.loadFile(path.join(__dirname, "renderer", "index.html"));
  win.once("ready-to-show", () => {
    win.showInactive();
    // 메뉴 막대 메뉴는 창이 뜨기 전에 만들어져서 "냐키 보이기"로 남아 있다 — 뜬 뒤에 다시 만든다.
    updateTrayMenu();
    send({ kind: "character", character });
    send({ kind: "shift", ...shift });
    send({ kind: "hint", shortcut: SHORTCUT_LABEL });
  });
  win.on("closed", () => {
    win = null;
  });

  // 그래도 맥이 창을 옮기면(타일링 · 화면 정리) 놓아 둔 자리로 한 번 되돌린다. 움직임이
  // 멎은 뒤에 본다. 되돌리고 1초 안에 또 옮겨지면 맥이 그 자리를 고집하는 것 — 받아들인다.
  let settleTimer = null;
  let restoredAt = 0;
  win.on("move", () => {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if (!win || drag || !placed) return;
      const bounds = win.getBounds();
      const same =
        bounds.x === placed.x &&
        bounds.y === placed.y &&
        bounds.width === winWidth() &&
        bounds.height === WIN_HEIGHT;
      if (same) return;
      // 되돌린 지 1초 안에 또 옮겨지면 맥이 고집하는 것(화면 배치가 바뀐 때 등) — 그 자리를
      // 받아들이되, 캐릭터가 화면 안에 남게 다시 맞춘다.
      if (Date.now() - restoredAt < 1000) return void placeAgain();
      restoredAt = Date.now();
      win.setBounds({ x: placed.x, y: placed.y, width: winWidth(), height: WIN_HEIGHT });
    }, 250);
  });
}

// ── 로그인 — 웹 냐키 계정(auth.js) ──────────────────────────
// 저장하는 것은 refresh token과 이메일 · 이름뿐이다. 맥 키체인의 키로 암호화한
// session.bin으로 둔다. 암호화를 못 쓰면 저장하지 않는다(켜 있는 동안만 로그인).

function sessionFile() {
  return path.join(app.getPath("userData"), "session.bin");
}

const sessionStore = {
  load() {
    try {
      // 로그인한 적이 없으면 키체인을 건드리지 않는다.
      if (!fs.existsSync(sessionFile())) return null;
      if (!safeStorage.isEncryptionAvailable()) return null;
      return JSON.parse(safeStorage.decryptString(fs.readFileSync(sessionFile())));
    } catch {
      return null;
    }
  },
  save(session) {
    if (!safeStorage.isEncryptionAvailable()) {
      console.warn("키체인 암호화를 쓸 수 없어서 로그인을 저장하지 않아요. 다시 켜면 다시 로그인해야 해요.");
      return;
    }
    try {
      fs.mkdirSync(path.dirname(sessionFile()), { recursive: true });
      fs.writeFileSync(sessionFile(), safeStorage.encryptString(JSON.stringify(session)), { mode: 0o600 });
    } catch (error) {
      console.warn("로그인을 저장하지 못했어요.", error);
    }
  },
  clear() {
    fs.rmSync(sessionFile(), { force: true });
  },
};

async function startLogin() {
  if (!auth) return;
  const done = auth.login();
  send({ kind: "login-waiting" });
  updateTrayMenu();
  try {
    const account = await done;
    send({ kind: "login-done", email: account.email || account.name });
    send({ kind: "history-changed" });
    moveLocalHistory();
  } catch (error) {
    if (error instanceof LoginCancelled) send({ kind: "login-cancelled" });
    else send({ kind: "login-error", message: error.message });
  } finally {
    updateTrayMenu();
  }
}

/** 지금 쓰는 채팅 기록 — 로그인하면 서버, 아니면 이 맥. */
function store() {
  return auth?.account() ? chatLog : history;
}

/** 이 맥 기록을 이 계정으로 한 번 옮긴다(chat-log.js migrate). 옮긴 줄이 있으면 채팅을 다시 불러온다.
 *  못 옮기면(연결 끊김 등) 다음에 켤 때 · 로그인할 때 이어서 옮긴다. */
function moveLocalHistory() {
  const account = auth?.account();
  if (!account || !chatLog || !history) return;
  void chatLog
    .migrate(account.uid, history)
    .then((moved) => {
      if (moved > 0 && auth?.account()?.uid === account.uid) send({ kind: "history-changed" });
    })
    .catch((error) => console.warn("이 맥 기록을 서버로 옮기지 못했어요.", error?.message ?? error));
}

function logout() {
  if (!auth) return;
  auth.logout();
  send({ kind: "logged-out" });
  send({ kind: "history-changed" });
  updateTrayMenu();
}

/** 메뉴 막대 메뉴의 계정 줄 — 로그인됨 · 기다리는 중 · 로그인 전. */
function accountMenu() {
  const account = auth?.account();
  if (account) {
    return [
      { label: `${account.email || account.name || "웹 냐키 계정"} 로그인됨`, enabled: false },
      { label: "로그아웃", click: logout },
    ];
  }
  if (auth?.isWaiting()) {
    return [
      { label: "브라우저에서 로그인 기다리는 중…", enabled: false },
      { label: "로그인 취소", click: () => auth.cancel() },
    ];
  }
  return [{ label: "웹 냐키 계정으로 로그인…", click: () => void startLogin() }];
}

function toggleWindow() {
  if (!win) return;
  if (win.isVisible()) win.hide();
  else win.showInactive();
  updateTrayMenu();
}

// 메뉴 막대에서 채팅 화면을 열 때 — 숨겨 뒀으면 다시 띄우고, 바로 쓸 수 있게 앞으로 가져온다.
function showForMenu(kind) {
  if (!win) return;
  if (!win.isVisible()) win.show();
  app.focus({ steal: true });
  win.focus();
  updateTrayMenu();
  send({ kind });
}

// 단어 추가 — 캡처 없이 단어장에 추가 폼을 빈 칸으로 연다(채팅 아래 칸의 "단어"와 같다).
function openAddWord() {
  showForMenu("add-word");
}

// 설정 — 채팅 머리말의 톱니와 같다.
function openSettings() {
  showForMenu("open-settings");
}

/**
 * 복습할 단어가 있다 — 설정(reviewAlert)대로 말풍선(화면이 그린다) · 맥 알림을 띄운다.
 * 맥 알림을 누르면 냐키가 보이고 채팅에 복습 화면이 열린다.
 */
function remindReview(total) {
  if (prefs.reviewAlert !== "notify") send({ kind: "review-due", total });
  if (prefs.reviewAlert === "bubble" || !Notification.isSupported()) return;
  reviewNotice?.close();
  reviewNotice = new Notification({
    title: "냐키",
    body: speak(`복습할 단어가 ${total}개 있어요.`, `복습할 단어가 ${total}개 있다냥!`),
  });
  reviewNotice.on("click", () => showForMenu("open-review"));
  reviewNotice.show();
}

/**
 * 냐키를 껐다 다시 켠다. 화면 녹화를 허용해도 맥은 앱이 다시 켜져야 알아채는데, 냐키는 Dock 아이콘이
 * 없어 강제 종료 목록에도 나오지 않는다 — 안내 단추와 메뉴 막대에서 바로 다시 켜게 한다.
 */
function relaunchApp() {
  app.relaunch();
  app.quit();
}

function updateTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: "화면 글자 읽기",
        accelerator: SHORTCUT,
        click: () => void readScreen(),
      },
      {
        label: "단어 추가",
        click: openAddWord,
      },
      {
        // 알림을 기다리지 않고 바로 복습 — 채팅을 열고 복습 시트를 띄운다(채팅 아래 "복습"과 같다).
        label: "복습하기",
        click: () => showForMenu("open-review"),
      },
      {
        // 기록 화면 — 채팅 머리말의 기록 단추와 같다.
        label: "오늘 기록",
        click: () => showForMenu("open-stats"),
      },
      {
        label: win?.isVisible() ? "냐키 숨기기" : "냐키 보이기",
        click: toggleWindow,
      },
      // 고를 캐릭터가 둘 이상일 때만
      ...(CHARACTERS.length > 1
        ? [
            {
              label: "캐릭터",
              submenu: CHARACTERS.map(([id, label]) => ({
                label,
                type: "radio",
                checked: character === id,
                click: () => setCharacter(id),
              })),
            },
          ]
        : []),
      {
        label: "오른쪽 아래로 돌려놓기",
        click: goHome,
      },
      {
        label: "설정…",
        click: openSettings,
      },
      { type: "separator" },
      ...accountMenu(),
      { type: "separator" },
      { label: "화면 녹화 권한 설정 열기", click: () => shell.openExternal(SCREEN_SETTINGS) },
      { label: "냐키 다시 켜기", click: relaunchApp },
      { type: "separator" },
      { label: "냐키 끝내기", role: "quit" },
    ]),
  );
}

function createTray() {
  // 메뉴 막대 아이콘 — 오른쪽 아래 고양이와 같은 모양으로 서 있는 옆모습(assets/tray, 원본 cat.svg).
  // 이름이 Template로 끝나는 검은 그림이라 맥이 막대 색(밝음 · 어두움)에 맞춰 칠하고, 눈 · 입은
  // 뚫어 둔다. 레티나에서는 catTemplate@2x.png(눈 · 입), 1배 모니터에서는 catTemplate.png
  // (작아서 입을 빼고 눈을 키움)를 알아서 고른다.
  const icon = nativeImage.createFromPath(path.join(__dirname, "assets", "tray", "catTemplate.png"));
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  // 그림을 못 읽으면 예전처럼 글자로.
  if (icon.isEmpty()) tray.setTitle("냐키");
  tray.setToolTip("냐키 — 화면 글자 읽기");
  updateTrayMenu();
}

function registerShortcut() {
  const ok = globalShortcut.register(SHORTCUT, () => void readScreen());
  if (!ok) console.warn(`단축키 ${SHORTCUT_LABEL}를 다른 앱이 쓰고 있어요. 메뉴 막대의 고양이 아이콘으로 읽어 주세요.`);
}

/** 명령을 돌려 표준 출력을 받는다. input이 있으면 표준 입력으로 넘긴다. 실패하면 stderr를 담은 오류. */
function run(command, args, input) {
  return new Promise((resolve, reject) => {
    const child = execFile(command, args, { maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) reject(new Error(String(stderr).trim() || error.message));
      else resolve(String(stdout));
    });
    if (input !== undefined) child.stdin?.end(input);
  });
}

function screenAccess() {
  try {
    return systemPreferences.getMediaAccessStatus("screen");
  } catch {
    return "unknown";
  }
}

let screenAsked = false;
/**
 * 화면 녹화 허락을 맥에 한 번 요청한다 — 맥이 "화면을 녹화하려고 합니다" 창을 띄우고, 개인정보 보호의
 * 화면 녹화 목록에 냐키를 올려 둔다. screencapture로 찍기만 해서는 목록에 생기지 않아 +로 찾아 넣어야
 * 했다. 설치한 앱에서만(개발 중에는 권한이 터미널 앱에 붙는다), 한 번 실행에 한 번만.
 */
function askScreenAccess() {
  if (screenAsked || !app.isPackaged) return;
  screenAsked = true;
  desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 0, height: 0 } }).catch(() => {});
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 읽을 곳 고르기 — 모니터마다 그 모니터를 덮는 어두운 선택 창(renderer/select.html)을 띄우고,
 * 어느 한 곳에서 드래그한 사각형을 전역 좌표(포인트, 주 모니터 왼쪽 위가 0,0)로 돌려준다.
 * 그만두면 null. 선택 창은 냐키(floating)보다 위(screen-saver)에 뜬다.
 * purpose — "read"(글자 읽기) · "photo"(카드 사진으로 찍기). 안내 문구만 다르다.
 * @returns {Promise<{x: number, y: number, width: number, height: number} | null>}
 */
function pickRegion(purpose = "read") {
  return new Promise((resolve) => {
    /** @type {Map<number, {overlay: BrowserWindow, bounds: Electron.Rectangle}>} webContents id → 창 · 모니터 */
    const overlays = new Map();
    let settled = false;

    function finish(region) {
      if (settled) return;
      settled = true;
      ipcMain.removeListener("select:done", onDone);
      ipcMain.removeListener("select:cancel", onCancel);
      for (const { overlay } of overlays.values()) {
        if (!overlay.isDestroyed()) overlay.destroy();
      }
      resolve(region);
    }

    function onDone(event, rect) {
      const entry = overlays.get(event.sender.id);
      if (!entry || !rect) return;
      const values = [rect.x, rect.y, rect.width, rect.height].map(Number);
      if (values.some((value) => !Number.isFinite(value))) return;
      const [rx, ry, rw, rh] = values;
      finish({
        x: Math.round(entry.bounds.x + rx),
        y: Math.round(entry.bounds.y + ry),
        width: Math.max(1, Math.round(rw)),
        height: Math.max(1, Math.round(rh)),
      });
    }

    function onCancel(event) {
      if (overlays.has(event.sender.id)) finish(null);
    }

    ipcMain.on("select:done", onDone);
    ipcMain.on("select:cancel", onCancel);

    const cursorDisplay = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    for (const display of screen.getAllDisplays()) {
      const overlay = new BrowserWindow({
        ...display.bounds,
        transparent: true,
        backgroundColor: "#00000000",
        frame: false,
        hasShadow: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        enableLargerThanScreen: true,
        acceptFirstMouse: true,
        show: false,
        webPreferences: {
          preload: path.join(__dirname, "select-preload.js"),
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });
      overlay.setAlwaysOnTop(true, "screen-saver");
      overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      overlay.webContents.on("will-navigate", (event) => event.preventDefault());
      overlays.set(overlay.webContents.id, { overlay, bounds: display.bounds });
      // 누가 창을 닫아 버리면(⌘W 등) 그만둔 것으로.
      overlay.on("closed", () => finish(null));
      overlay.once("ready-to-show", () => {
        if (settled) return;
        // 메뉴 막대 아래로 밀리지 않게 한 번 더 맞춘다.
        overlay.setBounds(display.bounds);
        overlay.show();
        // 커서가 있는 모니터의 창이 Esc를 받는다.
        if (display.id === cursorDisplay.id) {
          app.focus({ steal: true });
          overlay.focus();
        }
      });
      overlay.loadFile(path.join(__dirname, "renderer", "select.html"), { query: { character, purpose } });
    }
  });
}

/**
 * 읽은 글자를 TARGET_LANGUAGE로 옮겨 말풍선에 보낸다({kind: "translation", id, translation}).
 * translation.status — ok · same-language · needs-download · unsupported · unknown-language ·
 * empty · error · timeout (native/translate.swift)
 */
async function translate(id, text) {
  let translation;
  try {
    translation = JSON.parse(await run(TRANSLATE_BIN, [TARGET_LANGUAGE], text));
    // Apple 번역은 줄바꿈을 문단(빈 줄)으로 바꿔 돌려준다 — 원문에 빈 줄이 없으면 접는다.
    if (typeof translation.text === "string" && !/\n\s*\n/.test(text)) {
      translation.text = translation.text.replace(/\n\s*\n/g, "\n");
    }
  } catch (error) {
    translation = { status: "error", message: error instanceof Error ? error.message : String(error) };
  }
  send({ kind: "translation", id, translation });
  void store()?.updateTranslation(id, translation)?.catch(() => {});
}

/** 찍은 PNG를 채팅 사진(JPEG)으로 — 긴 쪽을 PHOTO_MAX_SIDE로 줄인다. 못 읽으면 null. */
function photoFrom(file) {
  let image = nativeImage.createFromPath(file);
  if (image.isEmpty()) return null;
  const { width, height } = image.getSize();
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(width, height));
  if (scale < 1) {
    image = image.resize({ width: Math.round(width * scale), height: Math.round(height * scale), quality: "best" });
  }
  let jpeg = image.toJPEG(82);
  if (jpeg.length > PHOTO_MAX_BYTES) jpeg = image.toJPEG(60);
  return jpeg.length > PHOTO_MAX_BYTES ? null : jpeg;
}

/** 채팅 사진(파일 경로 · JPEG 버퍼) → 카드 사진(JPEG, 긴 쪽 CARD_PHOTO_MAX_SIDE). 못 읽으면 null. */
function cardPhotoFrom(source) {
  let image = typeof source === "string" ? nativeImage.createFromPath(source) : nativeImage.createFromBuffer(source);
  if (image.isEmpty()) return null;
  const { width, height } = image.getSize();
  const scale = Math.min(1, CARD_PHOTO_MAX_SIDE / Math.max(width, height));
  if (scale < 1) {
    image = image.resize({ width: Math.round(width * scale), height: Math.round(height * scale), quality: "best" });
  }
  return image.toJPEG(82);
}

/** 영역을 골라 글자를 읽는다. 한 번에 하나만. */
async function readScreen() {
  if (busy || !win) return;
  if (!fs.existsSync(OCR_BIN)) {
    send({
      kind: "error",
      message: speak(
        "글자를 읽는 프로그램이 없어요. desktop 폴더에서 npm run build:ocr을 먼저 실행해 주세요.",
        "글자를 읽는 프로그램이 없다냥. desktop 폴더에서 npm run build:ocr을 먼저 실행해 달라냥.",
      ),
    });
    return;
  }
  // 권한을 거절한 게 확실하면 고르게 하지 않고 바로 알린다.
  const access = screenAccess();
  if (access === "denied" || access === "restricted") {
    askScreenAccess();
    send({ kind: "permission" });
    return;
  }

  busy = true;
  // 숨겨 둔 채 단축키를 누르면 다시 나온다(메뉴 막대의 보이기/숨기기 글자도 맞춘다).
  if (!win.isVisible()) {
    win.showInactive();
    updateTrayMenu();
  }
  const file = path.join(os.tmpdir(), `nyaki-capture-${process.pid}-${Date.now()}.png`);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  try {
    // 고르는 동안 말풍선 · 채팅을 치운다(골라 놓은 영역에 찍히지 않게).
    send({ kind: "capturing" });
    const region = await pickRegion();
    if (!region) {
      send({ kind: "idle" });
      return;
    }
    // 선택 창이 화면에서 완전히 사라진 다음에 찍는다(어두운 막이 같이 찍히지 않게).
    await wait(150);
    // -x 셔터 소리 없음, -R 고른 사각형(전역 좌표, 포인트)만.
    const { x, y, width, height } = region;
    await run("/usr/sbin/screencapture", ["-x", `-R${x},${y},${width},${height}`, file]);
    if (!fs.existsSync(file)) throw new Error(PICK_MESSAGES.capture());

    // 내가 보낸 사진 — 채팅에 바로 띄운다(냐키는 "읽는 중").
    const photo = photoFrom(file);
    send({
      kind: "capture",
      id,
      createdAt,
      photo: photo ? `data:image/jpeg;base64,${photo.toString("base64")}` : null,
    });
    const result = JSON.parse(await run(OCR_BIN, [file]));
    const text = String(result.text ?? "").trim();
    if (text) {
      const canTranslate = fs.existsSync(TRANSLATE_BIN);
      send({ kind: "result", id, text, translation: canTranslate ? { status: "pending" } : null });
      // 저장 · 번역은 기다리지 않는다 — 그동안에도 다시 고를 수 있게.
      void store()
        ?.add({ id, createdAt, text, translation: null, source: null, image: photo })
        .then((saved) => send({ kind: "saved", id, ...saved }))
        .catch(() => send({ kind: "saved", id, note: speak("기록을 남기지 못했어요.", "기록을 못 남겼다냥.") }));
      if (canTranslate) void translate(id, text);
    }
    // 권한이 없으면 배경 화면만 찍혀서 글자가 안 나온다.
    else if (screenAccess() !== "granted") send({ kind: "permission", id });
    else send({ kind: "empty", id });
  } catch (error) {
    send({ kind: "error", id, message: error instanceof Error ? error.message : String(error) });
  } finally {
    fs.rm(file, { force: true }, () => {});
    busy = false;
  }
}

// ── 화면(renderer)에서 오는 요청 ──────────────────────────────

ipcMain.on("nyaki:click-through", (_event, on) => {
  win?.setIgnoreMouseEvents(Boolean(on), { forward: true });
});

function stopDrag() {
  if (drag) clearInterval(drag.timer);
  const moved = Boolean(drag?.moved);
  drag = null;
  return moved;
}

// 끌기 — 커서 위치를 main에서 직접 읽어 창을 옮긴다(창 밖으로 커서가 빨리 나가도 놓치지 않게).
// 4px 넘게 움직여야 끌기로 본다 — 그보다 적으면 클릭(글자 읽기)이다.
ipcMain.on("nyaki:drag-start", () => {
  if (!win) return;
  stopDrag();
  const cursor = screen.getCursorScreenPoint();
  const [x, y] = win.getPosition();
  // 캐릭터를 창 안에서 밀어 둔 만큼 빼서, 캐릭터가 늘 있는 자리 기준으로 잰다.
  const state = {
    offsetX: cursor.x - (x - shift.right),
    offsetY: cursor.y - (y - shift.up),
    startX: cursor.x,
    startY: cursor.y,
    moved: false,
    timer: null,
  };
  state.timer = setInterval(() => {
    if (!win) return void stopDrag();
    const point = screen.getCursorScreenPoint();
    if (!state.moved && Math.hypot(point.x - state.startX, point.y - state.startY) < 4) return;
    state.moved = true;
    // 커서가 있는 화면 안에서 — 끝에 닿으면 창 대신 캐릭터가 간다(placeAt).
    placeAt(point.x - state.offsetX, point.y - state.offsetY, screen.getDisplayNearestPoint(point));
  }, 16);
  drag = state;
});

ipcMain.handle("nyaki:drag-end", () => stopDrag());

ipcMain.on("nyaki:read-screen", () => void readScreen());

ipcMain.on("nyaki:copy", (_event, text) => {
  if (typeof text === "string") clipboard.writeText(text);
});

ipcMain.on("nyaki:open-permission", () => {
  void shell.openExternal(SCREEN_SETTINGS);
});

// 화면 녹화 권한 안내의 "냐키 다시 켜기" — 맥은 냐키가 다시 켜져야 허락을 알아챈다.
ipcMain.on("nyaki:relaunch", relaunchApp);

ipcMain.on("nyaki:open-translation-settings", () => {
  void shell.openExternal(TRANSLATION_SETTINGS);
});

// 주소는 여기서만 만든다 — 화면에서는 번역기 이름과 글만 받는다.
ipcMain.on("nyaki:open-translator", (_event, service, text, source) => {
  if (typeof service !== "string" || !Object.hasOwn(TRANSLATORS, service)) return;
  if (typeof text !== "string" || !text.trim()) return;
  void shell.openExternal(TRANSLATORS[service](text, source));
});

// 채팅 기록 — 열 때 불러온다. 못 읽으면 error를 담아 빈 목록.
// 로그인하면 서버 기록(휴대폰에서 물은 것 · 넣은 단어도), 아니면 이 맥 기록.
ipcMain.handle("nyaki:history", async () => {
  const loggedIn = Boolean(auth?.account());
  const current = store();
  if (!current) return { loggedIn, items: [] };
  try {
    return { loggedIn, items: await current.list() };
  } catch (error) {
    return { loggedIn, items: [], error: error.message };
  }
});

// 단어장에 추가 화면을 열 때 — { loggedIn, books, cardPhotos, photoLimit, photosUsed, lastBookId, limits, error? }.
// 냐키 AI 채팅 — 쓸 수 있는지 · 요금제 · 남은 티켓. { aiChat, plan, tickets: { limit, left, monthly, resetsAt } | null }.
ipcMain.handle("nyaki:ai-status", async () => {
  if (!auth?.account() || !ai) return { aiChat: false, tickets: null };
  return ai.status();
});

// 냐키에게 묻기 — 답 글자는 오는 대로 "nyaki:ai-text"(id, 글자)로 보내고, 끝난 모양을 돌려준다.
// { type: "done", tickets } · { type: "refusal" | "error", message } · { type: "aborted" }.
ipcMain.handle("nyaki:ai-ask", async (event, requestId, messages) => {
  if (!ai || typeof requestId !== "string" || !Array.isArray(messages)) {
    return { type: "error", message: "물어볼 수 없다냥." };
  }
  if (!auth?.account()) {
    return { type: "error", message: "웹 냐키 계정으로 로그인하면 물어볼 수 있다냥." };
  }
  const turns = messages
    .filter(
      (turn) =>
        (turn?.role === "user" || turn?.role === "assistant") &&
        typeof turn.content === "string" &&
        turn.content.trim() !== "",
    )
    .slice(-20)
    .map((turn) => ({ role: turn.role, content: turn.content }));
  const controller = new AbortController();
  asking.get(requestId)?.abort();
  asking.set(requestId, controller);
  try {
    return await ai.ask(
      turns,
      (text) => {
        if (!event.sender.isDestroyed()) event.sender.send("nyaki:ai-text", requestId, text);
      },
      controller.signal,
    );
  } finally {
    if (asking.get(requestId) === controller) asking.delete(requestId);
  }
});

ipcMain.on("nyaki:ai-cancel", (_event, requestId) => {
  asking.get(requestId)?.abort();
});

// 다 받은 AI 문답을 기록에 남긴다 — 로그인했을 때만(서버). { ok } · { ok: false, skipped }(로그인 전).
ipcMain.handle("nyaki:save-ask", async (_event, ask) => {
  if (!chatLog || !auth?.account()) return { ok: false, skipped: true };
  const text = (value) => (typeof value === "string" ? value : "");
  if (!ask || typeof ask.id !== "string" || !text(ask.question).trim() || !text(ask.text).trim()) {
    return { ok: false };
  }
  try {
    await chatLog.saveAsk({
      id: ask.id,
      createdAt: text(ask.createdAt) || new Date().toISOString(),
      question: text(ask.question),
      quote: text(ask.quote) || null,
      prompt: text(ask.prompt) || text(ask.question),
      text: text(ask.text),
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
});

// 단어장에 추가 폼의 'AI로 채우기'(티켓 한 장) — { type: "done", fields, tickets } · { type: "error", message }.
ipcMain.handle("nyaki:ai-fill", async (_event, input) => {
  if (!ai) return { type: "error", message: "지금은 채울 수 없어요." };
  if (!auth?.account()) return { type: "error", message: "웹 냐키 계정으로 로그인하면 쓸 수 있어요." };
  const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
  const word = text(input?.word, 100);
  if (!word) return { type: "error", message: "단어를 먼저 적어 주세요." };
  return ai.fill({
    word,
    meaning: text(input?.meaning, 200),
    example: text(input?.example, 500),
    exampleMeaning: text(input?.exampleMeaning, 500),
  });
});

ipcMain.handle("nyaki:word-form", async () => {
  const base = {
    loggedIn: Boolean(auth?.account()),
    books: [],
    cardPhotos: false,
    photoLimit: null,
    photosUsed: 0,
    lastBookId,
    limits: WORD_LIMITS,
  };
  if (!base.loggedIn || !vocab) return base;
  try {
    return { ...base, ...(await vocab.formData()) };
  } catch (error) {
    return { ...base, error: error instanceof Error ? error.message : String(error) };
  }
});

// 카드 사진 고르기 — 맥의 파일 고르기 창. 웹처럼 JPG · PNG · WebP, 10MB 이하.
// Electron은 WebP를 못 읽어서 맥의 sips로 JPEG로 바꾼 뒤 긴 쪽 1000px로 줄인다.
// 돌려주는 것 — { token, preview(data: 주소) } · { canceled } · { error }.
ipcMain.handle("nyaki:pick-photo", async () => {
  // 메뉴 막대 앱이라 앞으로 나와야 고르기 창이 다른 창 뒤에 숨지 않는다.
  app.focus({ steal: true });
  const picked = await dialog.showOpenDialog({
    title: "카드 사진 고르기",
    properties: ["openFile"],
    filters: [{ name: "사진 (JPG · PNG · WebP)", extensions: PICK_TYPES }],
  });
  const file = picked.filePaths?.[0];
  if (picked.canceled || !file) return { canceled: true };
  if (!PICK_TYPES.includes(path.extname(file).slice(1).toLowerCase())) return { error: PICK_MESSAGES.type() };
  try {
    if (fs.statSync(file).size > PICK_MAX_BYTES) return { error: PICK_MESSAGES.size() };
  } catch {
    return { error: PICK_MESSAGES.type() };
  }
  const temp = path.join(app.getPath("temp"), `nyaki-pick-${crypto.randomUUID()}.jpg`);
  try {
    await run("/usr/bin/sips", ["-s", "format", "jpeg", file, "--out", temp]);
    const jpeg = cardPhotoFrom(temp);
    return jpeg ? keepPicked(jpeg) : { error: PICK_MESSAGES.type() };
  } catch {
    return { error: PICK_MESSAGES.type() };
  } finally {
    fs.rm(temp, { force: true }, () => {});
  }
});

/** 폼이 고른 사진(JPEG)을 넣을 때까지 둔다 — 화면에는 열쇠와 미리보기만 준다. 마지막 한 장만. */
function keepPicked(jpeg) {
  const token = crypto.randomUUID();
  pickedPhotos.clear();
  pickedPhotos.set(token, jpeg);
  return { token, preview: `data:image/jpeg;base64,${jpeg.toString("base64")}` };
}

// 단어장에 추가 폼의 "화면 캡처" — 글자 읽기와 같은 선택 화면으로 고른 곳을 찍어 카드 사진으로.
// 글자를 읽거나 채팅에 줄을 만들지 않는다. 글자 읽기와 한 번에 하나만(busy).
// 돌려주는 것 — { token, preview } · { canceled } · { error }
ipcMain.handle("nyaki:capture-photo", async () => {
  if (busy || !win) return { error: PICK_MESSAGES.busy() };
  const access = screenAccess();
  if (access === "denied" || access === "restricted") {
    askScreenAccess();
    return { error: PICK_MESSAGES.permission(), permission: true };
  }
  busy = true;
  const file = path.join(os.tmpdir(), `nyaki-photo-${process.pid}-${Date.now()}.png`);
  try {
    const region = await pickRegion("photo");
    if (!region) return { canceled: true };
    // 선택 창이 화면에서 완전히 사라진 다음에 찍는다(어두운 막이 같이 찍히지 않게).
    await wait(150);
    const { x, y, width, height } = region;
    await run("/usr/sbin/screencapture", ["-x", `-R${x},${y},${width},${height}`, file]);
    if (!fs.existsSync(file)) return { error: PICK_MESSAGES.capture() };
    // 권한이 없으면 배경 화면만 찍힌다 — 미리보기에 그대로 보이니 따로 막지 않는다(개발 중에는
    // 권한이 터미널 앱에 붙어서 냐키 쪽 상태로는 알 수 없다).
    const jpeg = cardPhotoFrom(file);
    return jpeg ? keepPicked(jpeg) : { error: PICK_MESSAGES.capture() };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  } finally {
    fs.rm(file, { force: true }, () => {});
    busy = false;
  }
});

/** 폼이 고른 사진 → JPEG. { kind: "capture" }(그 줄의 고른 화면 — 로그인하면 서버 기록의 사진) ·
 *  { kind: "picked", token } · 없음. */
async function formPhoto(readId, photo) {
  if (photo?.kind === "capture") {
    if (auth?.account()) {
      const jpeg = await chatLog?.photoBuffer(readId);
      return jpeg ? cardPhotoFrom(jpeg) : null;
    }
    const file = history?.photoFile(readId);
    return file ? cardPhotoFrom(file) : null;
  }
  if (photo?.kind === "picked" && typeof photo.token === "string") return pickedPhotos.get(photo.token) ?? null;
  return null;
}

/** 서식 기호(웹과 같은 **굵게** · ==형광== · ++밑줄++, 겹쳐도 된다)를 걷어 낸 글자. */
function stripInline(text) {
  const next = text.replace(/\*\*([\s\S]+?)\*\*|==([\s\S]+?)==|\+\+([\s\S]+?)\+\+/g, (_match, bold, highlight, underline) =>
    stripInline(bold ?? highlight ?? underline),
  );
  return next;
}

// 단어장에 단어 넣기 — 채팅 한 줄(readId)에서, 또는 캡처 없이 직접(readId null — "단어 추가").
// photo는 카드 사진(formPhoto). 돌려주는 것 — { ok, added?(그 줄의 추가 기록 전체),
// word?(직접 넣었으면 새로 남긴 한 줄 { id, createdAt, added }), note?, error? }.
ipcMain.handle("nyaki:add-word", async (_event, readId, input) => {
  if (!vocab || !auth?.account()) {
    return { ok: false, error: speak("로그인해야 단어장에 넣을 수 있어요.", "로그인해야 단어장에 넣을 수 있다냥.") };
  }
  if ((readId !== null && typeof readId !== "string") || !input || typeof input !== "object") {
    return { ok: false, error: speak("이건 넣을 수 없어요.", "이건 못 넣는다냥.") };
  }
  const { bookId, bookTitle, fields } = input;
  if (typeof bookId !== "string" || !bookId || !fields || typeof fields !== "object") {
    return { ok: false, error: speak("단어장을 골라 주세요.", "단어장을 골라 달라냥.") };
  }
  try {
    const photo = await formPhoto(readId, input.photo);
    if (input.photo && !photo) {
      return { ok: false, error: speak("사진을 찾지 못했어요. 다시 골라 주세요.", "사진을 못 찾았다냥. 다시 골라 달라냥.") };
    }
    const result = await vocab.addWord({ bookId, fields, photo });
    if (input.photo?.kind === "picked") pickedPhotos.delete(input.photo.token);
    lastBookId = bookId;
    saveSettings();
    const record = {
      bookId,
      bookTitle: typeof bookTitle === "string" ? bookTitle : "",
      wordId: result.wordId,
      // 채팅 알림 카드에 보일 글자 — 서식 기호(**굵게** · ==형광== · ++밑줄++)는 걷어 낸다.
      term: stripInline(String(fields.term ?? "")).trim(),
      meaning: stripInline(String(fields.meaning ?? "")).trim(),
      photo: result.photoSaved,
      at: new Date().toISOString(),
    };
    let added = null;
    let word = null;
    if (readId === null) {
      // 단어는 이미 들어갔다 — 기록에 못 남겨도 넣은 것으로 알린다(이번 실행에서만 보인다).
      word = { id: crypto.randomUUID(), createdAt: record.at, added: [record] };
      await store()?.addWord({ id: word.id, createdAt: word.createdAt, added: record }).catch(() => {});
    } else {
      added = await store()?.markAdded(readId, record).catch(() => null);
    }
    const note = result.photoError === undefined
      ? null
      : speak(
          `사진은 붙이지 못했어요.${result.photoError ? ` ${result.photoError}` : ""} 단어는 넣어 뒀어요.`,
          `사진은 못 붙였다냥.${result.photoError ? ` ${result.photoError}` : ""} 단어는 넣어 뒀다냥.`,
        );
    return { ok: true, added: added ?? null, word, note };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
});

// 단어장에 추가 · 설정 화면에서 로그인 — 메뉴 막대의 로그인과 같다.
ipcMain.on("nyaki:login", () => {
  if (!auth?.account() && !auth?.isWaiting()) void startLogin();
});

// 설정 화면의 계정 — { status: "in" | "waiting" | "out", email? }.
ipcMain.handle("nyaki:account", () => {
  const account = auth?.account();
  if (account) return { status: "in", email: account.email || account.name || "" };
  if (auth?.isWaiting()) return { status: "waiting" };
  return { status: "out" };
});

// 설정 화면의 토글 · 고르기 — { capturePhoto, captureAsExample, skin, theme }. 바꾸면 settings.json에 남긴다.
// packaged: 설치한 앱인지 — 아니면 설정 화면이 "맥을 켜면 냐키도 켜기"를 숨긴다.
ipcMain.handle("nyaki:prefs", () => ({ ...prefs, packaged: app.isPackaged }));

ipcMain.handle("nyaki:set-pref", (_event, key, value) => {
  if (validPref(key, value)) {
    const oldWidth = winWidth();
    prefs[key] = key === "reviewTimes" ? [...value].sort() : value;
    saveSettings();
    if (key === "openAtLogin") applyLoginItem();
    if (key === "chatWide" && winWidth() !== oldWidth) placeForWidth(oldWidth);
  }
  return { ...prefs, packaged: app.isPackaged };
});

// 복습 — 오늘 낼 카드(limit장, 설정의 한 번에 볼 카드 수 · 이번에 이미 본 카드 exclude는 빼고) ·
// 한 장 채점 · 끝냄.
ipcMain.handle("nyaki:review-cards", async (_event, limit, exclude) => {
  if (!review || !auth?.account()) return { error: "login" };
  const [min, max] = PREF_NUMBERS.reviewSize;
  const size = Number.isInteger(limit) && limit >= min && limit <= max ? limit : prefs.reviewSize;
  const seen = Array.isArray(exclude) ? exclude.filter((id) => typeof id === "string").slice(0, 1000) : [];
  try {
    // books — 지금 복습할 단어장(지워진 단어장을 걸렀으면 바뀐 값). 화면이 머리말 글을 맞춘다.
    const cards = await review.cards(size, seen);
    return { cards, books: prefs.reviewBooks };
  } catch (error) {
    if (error?.status === 401) return { error: "login" };
    return { error: speak("카드를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.", "카드를 못 불러왔다냥. 잠시 뒤 다시 해 달라냥.") };
  }
});

ipcMain.handle("nyaki:review-grade", (_event, input) => Boolean(review?.grade(input ?? {})));

// 복습 중 즐겨찾기 — 카드 오른쪽 위 ☆ · ★. 단어 카드는 단어, 빈칸 카드는 노트. { ok } · { error: "login" | "failed" }.
// 화면이 보낸 칸은 글자인지만 보고 그대로 넘긴다 — 서버가 단어장 · 단어 주인을 다시 확인한다.
ipcMain.handle("nyaki:review-bookmark", async (_event, input) => {
  if (!vocab || !auth?.account()) return { error: "login" };
  const text = (value) => (typeof value === "string" ? value : "");
  const card = {
    bookId: text(input?.bookId),
    wordId: text(input?.wordId),
    cloze: input?.cloze === true,
    term: text(input?.term),
    meaning: text(input?.meaning),
    createdAt: text(input?.createdAt) || null,
  };
  if (!card.bookId || !card.wordId) return { error: "failed" };
  if (!card.cloze && (!card.term || !card.meaning || !card.createdAt)) return { error: "failed" };
  try {
    await vocab.setBookmark(card, input?.on === true);
    return { ok: true };
  } catch (error) {
    if (error?.status === 401) return { error: "login" };
    return { error: "failed" };
  }
});

// 기록 화면 — 날짜별 복습 수(연속 일수를 세려고 1년치) · 추가 수(그래프 14일)와 지금 복습할 수,
// 맨 위 "오늘의 티켓"(출석 · 오늘 할 일 · 남은 티켓 — 못 받으면 null이고 카드만 빠진다).
// { reviewed: [{ date, count }], added, due, today } · { error: "login" | 말 }.
ipcMain.handle("nyaki:stats", async () => {
  if (!vocab || !auth?.account()) return { error: "login" };
  try {
    const [counts, memory, due, today] = await Promise.all([
      vocab.dailyStats(366, 14),
      // 기억 그래프 — 못 받아도 기록 화면은 연다(기억 칸만 비어 있다).
      vocab.memoryStats(14).catch(() => []),
      (review ? review.dueCount() : vocab.dueCount()).catch(() => null),
      vocab.daily().catch(() => null),
    ]);
    return { ...counts, memory, due, today };
  } catch (error) {
    if (error?.status === 401) return { error: "login" };
    return { error: speak("기록을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.", "기록을 못 불러왔다냥. 잠시 뒤 다시 해 달라냥.") };
  }
});

ipcMain.on("nyaki:review-finished", () => review?.reviewed());

// 단어장 시트 · 복습 단어장 고르기 — { books: [{ id, title, folderId, createdAt, itemCount, masteryRate, due }],
// folders: [{ id, title, createdAt }] } · { error }.
ipcMain.handle("nyaki:books", async () => {
  if (!vocab || !auth?.account()) return { error: "login" };
  try {
    return await vocab.books();
  } catch (error) {
    if (error?.status === 401) return { error: "login" };
    return { error: speak("단어장을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.", "단어장을 못 불러왔다냥. 잠시 뒤 다시 해 달라냥.") };
  }
});

/** 화면이 보낸 id · 이름 · 시각 — 모양만 본다(서버가 한 번 더 본다). */
const validId = (value) => typeof value === "string" && value.length > 0 && value.length <= 80;
const validTitle = (value) => typeof value === "string" && value.trim().length > 0 && value.trim().length <= 200;
const validAt = (value) => value == null || (typeof value === "string" && value.length <= 40);

/**
 * 단어장 시트에서 고치기 — 단어장 · 폴더 만들기 · 이름 바꾸기 · 폴더 옮기기 · 지우기(웹 단어장 화면과 같은 API).
 * { ok: true, id } · { error }.
 */
ipcMain.handle("nyaki:edit-library", async (_event, change) => {
  if (!vocab || !auth?.account()) return { error: "login" };
  const { action, id, title, folderId, createdAt } = change ?? {};
  try {
    if (action === "save-book") {
      if ((id != null && !validId(id)) || !validTitle(title) || !validAt(createdAt)) return { error: "failed" };
      if (folderId !== undefined && folderId !== null && !validId(folderId)) return { error: "failed" };
      return { ok: true, ...(await vocab.saveBook({ id, title, folderId, createdAt })) };
    }
    if (action === "move-book") {
      if (!validId(id) || !validTitle(title) || !validAt(createdAt)) return { error: "failed" };
      if (folderId !== null && !validId(folderId)) return { error: "failed" };
      return { ok: true, ...(await vocab.saveBook({ id, title, folderId, createdAt })) };
    }
    if (action === "delete-book") {
      if (!validId(id)) return { error: "failed" };
      await vocab.deleteBook(id);
      return { ok: true, id };
    }
    if (action === "save-folder") {
      if ((id != null && !validId(id)) || !validTitle(title) || !validAt(createdAt)) return { error: "failed" };
      return { ok: true, ...(await vocab.saveFolder({ id, title, createdAt })) };
    }
    if (action === "delete-folder") {
      if (!validId(id)) return { error: "failed" };
      await vocab.deleteFolder(id);
      return { ok: true, id };
    }
    return { error: "failed" };
  } catch (error) {
    if (error?.status === 401) return { error: "login" };
    return { error: speak("바꾸지 못했어요. 잠시 뒤 다시 해 주세요.", "못 바꿨다냥. 잠시 뒤 다시 해 달라냥.") };
  }
});

// 단어장 하나의 단어 — { words: [{ id, term, pronunciation, meaning }] } · { error }.
ipcMain.handle("nyaki:book-words", async (_event, bookId) => {
  if (!vocab || !auth?.account()) return { error: "login" };
  if (typeof bookId !== "string" || !bookId || bookId.length > 200) return { error: "failed" };
  try {
    return { words: await vocab.bookWords(bookId) };
  } catch (error) {
    if (error?.status === 401) return { error: "login" };
    return { error: speak("단어를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.", "단어를 못 불러왔다냥. 잠시 뒤 다시 해 달라냥.") };
  }
});

// 오늘 할 일 보상 효과 — 계정에 한 번만 보여 준다. 가장 먼저 물은 기기만 show(웹 · 휴대폰 · 맥 중).
// { show, amount, tickets } · { error }.
ipcMain.handle("nyaki:reward-seen", async () => {
  if (!vocab || !auth?.account()) return { error: "login" };
  try {
    return await vocab.rewardSeen();
  } catch (error) {
    if (error?.status === 401) return { error: "login" };
    return { error: "failed" };
  }
});

// 출석 — 하루 한 번(오전 5시에 바뀐다) 티켓을 받는다. { first, granted, attendance, tickets } · { error }.
ipcMain.handle("nyaki:check-in", async () => {
  if (!vocab || !auth?.account()) return { error: "login" };
  try {
    return await vocab.checkIn();
  } catch (error) {
    if (error?.status === 401) return { error: "login" };
    return { error: speak("출석하지 못했어요. 잠시 뒤 다시 해 주세요.", "출석을 못 했다냥. 잠시 뒤 다시 해 달라냥.") };
  }
});

// 냐키 쓰다듬기 — 오늘 할 일 하나. 고양이를 누르거나 기록 화면에서. { granted, quests, tickets } · { error }.
ipcMain.handle("nyaki:pet", async () => {
  if (!vocab || !auth?.account()) return { error: "login" };
  try {
    return await vocab.pet();
  } catch (error) {
    if (error?.status === 401) return { error: "login" };
    return { error: "failed" };
  }
});

// 설정 화면의 바로가기 — nyaki.kr 첫 화면. 기록 화면의 "웹에서 자세히 보기"는 대시보드(page "dashboard"),
// 단어장 시트의 웹 고치기 · 만들기는 그 단어장(page "word-book", id) · 단어장 목록(page "word-books").
ipcMain.on("nyaki:open-web", (_event, page, id) => {
  const base = config?.webBase ?? "https://nyaki.kr";
  let url = base;
  if (page === "dashboard") url = `${base}/dashboard`;
  else if (page === "word-books") url = `${base}/word-books`;
  else if (page === "my") url = `${base}/my`;
  else if (page === "word-book" && typeof id === "string" && id && id.length <= 200) {
    url = `${base}/word-books/${encodeURIComponent(id)}`;
  }
  void shell.openExternal(url);
});

ipcMain.on("nyaki:logout", () => {
  if (auth?.account()) logout();
});

ipcMain.on("nyaki:cancel-login", () => {
  if (auth?.isWaiting()) auth.cancel();
});

ipcMain.handle("nyaki:delete-read", async (_event, id) => {
  if (typeof id !== "string") return false;
  try {
    await store()?.remove(id);
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle("nyaki:clear-history", async () => {
  try {
    await store()?.clear();
    return true;
  } catch {
    return false;
  }
});

// 단어장 목록 — 단어장에 추가하려는데 단어장이 하나도 없을 때.
ipcMain.on("nyaki:open-word-books", () => {
  void shell.openExternal(`${config?.webBase ?? "https://nyaki.kr"}/word-books`);
});

// 요금제 — 단어장에 추가 화면에서 무료 사진을 다 썼을 때.
ipcMain.on("nyaki:open-pricing", () => {
  void shell.openExternal(`${config?.webBase ?? "https://nyaki.kr"}/pricing`);
});

ipcMain.on("nyaki:hide", () => {
  win?.hide();
  updateTrayMenu();
});

// ── 앱 ────────────────────────────────────────────────────

// 채팅 사진(이 맥에 있는 것) — nyaki-image://local/{id}.
// 화면은 파일 경로를 모르고, 여기서 history.js가 아는 폴더의 파일로만 이어 준다.
protocol.registerSchemesAsPrivileged([
  { scheme: "nyaki-image", privileges: { standard: true, secure: true } },
]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.whenReady().then(() => {
    // Dock에 아이콘을 두지 않는다 — 메뉴 막대와 냐키만.
    app.dock?.hide();
    loadSettings();
    applyLoginItem();
    config = loadConfig();
    auth = createAuth({
      config,
      store: sessionStore,
      openExternal: (url) => shell.openExternal(url),
    });
    history = createHistory({ dir: path.join(app.getPath("userData"), "history") });
    chatLog = createChatLog({
      apiBase: config.apiBase,
      auth,
      movedFile: path.join(app.getPath("userData"), "history", "moved.json"),
    });
    vocab = createVocab({ apiBase: config.apiBase, auth });
    ai = createAi({ apiBase: config.apiBase, auth });
    review = createReview({
      vocab,
      isLoggedIn: () => Boolean(auth?.account()),
      getPrefs: () => prefs,
      onDue: remindReview,
      // 고른 단어장이 웹에서 지워졌으면 빼서 남긴다(다 지워졌으면 전체).
      onBooksChanged: (books) => {
        prefs.reviewBooks = books;
        saveSettings();
      },
      file: path.join(app.getPath("userData"), "review-outbox.json"),
    });
    review.start();
    protocol.handle("nyaki-image", (request) => {
      const url = new URL(request.url);
      const file = history.imageFile(url.hostname, url.pathname.slice(1));
      if (!file) return new Response(null, { status: 404 });
      return net.fetch(pathToFileURL(file).toString());
    });
    createWindow();
    createTray();
    registerShortcut();
    // 로그인한 채로 켰으면 아직 못 옮긴 이 맥 기록을 옮긴다.
    moveLocalHistory();

    // 냐키가 있던 모니터를 빼면 주 화면 오른쪽 아래로 돌아온다.
    screen.on("display-removed", goHome);
    // 해상도 · Dock 크기가 바뀌면 쓸 수 있는 자리가 달라진다 — 캐릭터를 그 안으로.
    screen.on("display-metrics-changed", () => placeAgain());
  });

  app.on("will-quit", () => {
    globalShortcut.unregisterAll();
    review?.stop();
    // 브라우저 로그인을 기다리던 127.0.0.1 주소를 닫는다.
    auth?.cancel();
  });
}
