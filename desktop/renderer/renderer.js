// 냐키 화면 — main.js가 보내는 상태에 맞춰 표정 · 말풍선 · 채팅을 바꾼다.
// 캐릭터를 누르면 채팅 창이 열리고, 한 번 더 누르면 닫힌다. 채팅에서 "화면 읽기"(또는 ⌘⇧2)로
// 고른 화면은 오른쪽에 사진으로, 냐키는 왼쪽에서 읽은 글자 · 번역을 답으로 보내 준다.
// 번역 아래 파파고 · DeepL · 구글 아이콘은 원문을 넣은 채로 그 사이트를 연다.
// 읽은 것은 이 맥에만 남는다. 냐키 답의 "저장"을 누르면 채팅을 덮는 저장 화면이 열리고,
// 거기서 고르면(사진 넣기 · 무료 사진 장수 안내) 그 한 줄만 클라우드에 올린다(main.js · history.js).
// 끌면 옮기기. 투명한 자리는 클릭이 뒤 창으로 통과한다.
// 캐릭터는 냥키(사람 그림, 키 nyaki) 또는 냐키(하얀 고양이, 키 cat, 코드로 그림) — 냐키는 냥체로 말한다. 냐키는
// 아무것도 안 띄우고 가만히 두면 웅크렸다가 잠들고, 마우스를 올리면 일어선다.

const bubble = document.getElementById("bubble");
const bubbleBody = document.getElementById("bubble-body");
const bubbleActions = document.getElementById("bubble-actions");
const chat = document.getElementById("chat");
const chatList = document.getElementById("chat-list");
const chatNotice = document.getElementById("chat-notice");
const chatName = document.getElementById("chat-name");
const chatSub = document.getElementById("chat-sub");
const chatFace = chat.querySelector(".chat-face img");
const chatClear = document.getElementById("chat-clear");
const saveSheet = document.getElementById("save-sheet");
const figure = document.getElementById("nyaki");
const cat = document.getElementById("cat");

/** 표정 — 기다릴 때 normal, 읽는 동안 fighting, 다 읽으면 happy, 안 되면 angry. */
const MOODS = {
  normal: "../assets/nyaki/normal.webp",
  fighting: "../assets/nyaki/fighting.webp",
  happy: "../assets/nyaki/happy.webp",
  angry: "../assets/nyaki/angry.webp",
};

/** 채팅 머리말 · 냐키 말 옆의 얼굴 */
const FACES = {
  nyaki: "../assets/nyaki/normal.webp",
  cat: "../assets/cat/normal.svg",
};

/** 처음 안내 · 로그인 소식 말풍선이 저절로 닫히기까지 */
const HINT_MS = 7000;
/** 무료 계정이 클라우드에 남기는 사진 수(서버 app/desktop/reads.py FREE_PHOTOS) */
const FREE_PHOTOS = 10;

// ── 말 ──────────────────────────────────────────────────
// 냥키(사람, 키 "nyaki")는 "~요", 냐키(하얀 고양이, 키 "cat")는 냥체 — 한다체 끝에 냥을 붙인다
// (읽어 주겠다냥 · 골라 달라냥). 안내(요금제 · 저장 위치)는 캐릭터와 상관없이 "~요".

const LINES = {
  nyaki: {
    hint: (key) => `저를 누르면 채팅이 열려요.\n${key}를 누르면 바로 화면 글자를 읽어 드릴게요.`,
    greeting: "읽고 싶은 곳을 골라 주세요.\n글자를 읽고 한국어로 옮겨 드릴게요.",
    reading: "읽는 중이에요",
    read: "읽어 왔어요.",
    empty: "글자를 찾지 못했어요.\n글자가 있는 곳을 조금 넓게 골라 주세요.",
    permission:
      "화면을 볼 수 없어요.\n시스템 설정 → 개인정보 보호 및 보안 →\n화면 및 시스템 오디오 녹화에서 허용하고\n냐키를 다시 켜 주세요.\n(개발 중에는 냐키를 실행한 터미널 앱을 허용)",
    error: (message) => `읽다가 문제가 생겼어요.\n${message}`,
    translating: "번역하는 중이에요…",
    needsDownload: (source) =>
      `번역하려면 언어 데이터를 받아야 해요.\n시스템 설정 → 일반 → 언어 및 지역 →\n번역 언어에서 ${source} · 한국어를 받아 주세요.`,
    unsupported: "이 언어는 번역할 수 없어요.",
    unknownLanguage: "어떤 언어인지 알 수 없어요.",
    timeout: "번역이 너무 오래 걸려서 멈췄어요.",
    translateError: "번역하다가 문제가 생겼어요.",
    copied: "복사했어요",
    loginWaiting: "브라우저에서 로그인을 마쳐 주세요.\n웹 냐키에 로그인돼 있으면\n'냐키 앱에서 계속하기'만 누르면 돼요.",
    loginDone: (email) => `${email}\n계정으로 로그인했어요.`,
    loginCancelled: "로그인을 취소했어요.",
    loginError: (message) => `로그인하지 못했어요.\n${message}`,
    loggedOut: "로그아웃했어요.",
  },
  cat: {
    hint: (key) => `나를 누르면 채팅이 열린다냥.\n${key}를 누르면 바로 화면 글자를 읽어 주겠다냥.`,
    greeting: "읽고 싶은 곳을 골라 달라냥.\n글자를 읽고 한국어로 옮겨 주겠다냥.",
    reading: "읽는 중이다냥",
    read: "읽어 왔다냥!",
    empty: "글자를 못 찾았다냥.\n글자가 있는 곳을 조금 넓게 골라 달라냥.",
    permission:
      "화면을 볼 수 없다냥.\n시스템 설정 → 개인정보 보호 및 보안 →\n화면 및 시스템 오디오 녹화에서 허용하고\n다시 켜 달라냥.\n(개발 중에는 실행한 터미널 앱을 허용)",
    error: (message) => `읽다가 문제가 생겼다냥.\n${message}`,
    translating: "번역하는 중이다냥…",
    needsDownload: (source) =>
      `번역하려면 언어 데이터를 받아야 한다냥.\n시스템 설정 → 일반 → 언어 및 지역 →\n번역 언어에서 ${source} · 한국어를 받아 달라냥.`,
    unsupported: "이 언어는 번역할 수 없다냥.",
    unknownLanguage: "무슨 언어인지 모르겠다냥.",
    timeout: "번역이 너무 오래 걸려서 그만뒀다냥.",
    translateError: "번역하다 문제가 생겼다냥.",
    copied: "복사했다냥",
    loginWaiting: "브라우저에서 로그인을 마쳐 달라냥.\n웹 냐키에 로그인돼 있으면\n'냐키 앱에서 계속하기'만 누르면 된다냥.",
    loginDone: (email) => `${email}\n계정으로 로그인했다냥.`,
    loginCancelled: "로그인을 취소했다냥.",
    loginError: (message) => `로그인하지 못했다냥.\n${message}`,
    loggedOut: "로그아웃했다냥.",
  },
};

let character = "nyaki";

function lines() {
  return LINES[character];
}

let hintTimer = null;
/** 단축키 — main이 처음 안내(hint)와 함께 보낸다. */
let shortcut = "⌘⇧2";
/** 지금 기분 — 캐릭터를 바꿔도 같은 기분으로 보이게. */
let currentMood = "normal";

const languageNames = new Intl.DisplayNames(["ko"], { type: "language" });
const dayFormat = new Intl.DateTimeFormat("ko", { month: "long", day: "numeric", weekday: "short" });

function setMood(mood) {
  currentMood = MOODS[mood] ? mood : "normal";
  const src = MOODS[currentMood];
  if (!figure.src.endsWith(src.slice(2))) figure.src = src;
  // 고양이는 그림을 바꾸지 않고 data-mood로 눈 · 귀 · 꼬리 움직임을 바꾼다(style.css).
  cat.dataset.mood = currentMood;
}

/** 캐릭터 바꾸기 — "nyaki" · "cat". 말풍선 높이 · 꼬리 자리는 body 클래스로(style.css). */
function applyCharacter(name) {
  character = name === "cat" ? "cat" : "nyaki";
  const isCat = character === "cat";
  figure.hidden = isCat;
  cat.hidden = !isCat;
  document.body.classList.toggle("character-cat", isCat);
  setMood(currentMood);
  // 말투 · 얼굴이 바뀐다.
  if (!chat.hidden) renderChat();
  placePanel();
}

// ── 말풍선 · 채팅 자리 ──────────────────────────────────────
// 창이 화면 끝에 닿으면 main이 캐릭터를 창 안에서 민다(shift). 말풍선 · 채팅도 캐릭터를
// 따라가서 위에 자리가 모자라면 캐릭터 아래로 내린다. 그래도 모자라면 줄인다.

/** 캐릭터 칸 오른쪽 끝에서 머리까지 · 말풍선 오른쪽 끝에서 꼬리까지(기본 자리) · 위아래 틈 */
const BUBBLE_FIT = {
  nyaki: { head: 76, tail: 62, above: 18, below: 12 },
  cat: { head: 91, tail: 77, above: 10, below: 12 },
};
/** 창 가장자리 여백 — 위 · 아래(그림자 자리 포함), 옆 */
const EDGE_Y = 10;
const EDGE_X = 16;
/** 채팅 창 높이 — 자리가 모자라면 MIN까지 줄인다. */
const CHAT_HEIGHT = 460;
const CHAT_MIN_HEIGHT = 240;

function clampNumber(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function applyShift({ right, up }) {
  document.body.style.setProperty("--shift-right", `${right}px`);
  document.body.style.setProperty("--shift-up", `${up}px`);
  placePanel();
}

function characterBox() {
  return (character === "cat" ? cat : figure).getBoundingClientRect();
}

function placePanel() {
  if (!chat.hidden) placeChat();
  else if (!bubble.hidden) placeBubble();
}

function placeBubble() {
  const fit = BUBBLE_FIT[character];
  const box = characterBox();
  const width = window.innerWidth;
  const height = window.innerHeight;

  // 자연 크기부터 잰다 — 지난번 자리와 줄인 글 칸을 되돌리고. 지난번 right가 남아 있으면
  // 그만큼 좁은 폭으로 재서, 옮긴 뒤 말풍선이 창 끝에 붙는다.
  bubble.style.right = "";
  bubbleBody.style.maxHeight = "";
  const bubbleWidth = bubble.offsetWidth;
  const bubbleHeight = bubble.offsetHeight;

  // 가로 — 꼬리가 머리를 가리키게 오른쪽 끝을 정하고, 창 안으로 넣는다.
  const headX = box.right - fit.head;
  const rightEdge = clampNumber(headX + fit.tail + 6, EDGE_X + bubbleWidth, width - EDGE_X);
  bubble.style.right = `${width - rightEdge}px`;
  bubble.style.setProperty("--tail-right", `${clampNumber(rightEdge - headX - 6, 14, bubbleWidth - 26)}px`);

  // 세로 — 위가 기본, 모자라고 아래가 더 넓으면 아래.
  const roomAbove = box.top - fit.above - EDGE_Y;
  const roomBelow = height - (box.bottom + fit.below) - EDGE_Y;
  const below = bubbleHeight > roomAbove && roomBelow > roomAbove;
  bubble.classList.toggle("below", below);
  if (below) {
    bubble.style.top = `${box.bottom + fit.below}px`;
    bubble.style.bottom = "auto";
  } else {
    bubble.style.top = "auto";
    bubble.style.bottom = `${height - (box.top - fit.above)}px`;
  }
  const room = below ? roomBelow : roomAbove;
  if (bubbleHeight > room) {
    const body = bubbleBody.offsetHeight;
    bubbleBody.style.maxHeight = `${Math.max(48, body - (bubbleHeight - room))}px`;
  }
}

/** 채팅 — 캐릭터 위(모자라면 아래)에, 오른쪽 끝을 캐릭터 오른쪽 끝에 맞춘다. */
function placeChat() {
  const fit = BUBBLE_FIT[character];
  const box = characterBox();
  const width = window.innerWidth;
  const height = window.innerHeight;
  const chatWidth = chat.offsetWidth;

  const rightEdge = clampNumber(box.right, EDGE_X + chatWidth, width - EDGE_X);
  chat.style.right = `${width - rightEdge}px`;

  const roomAbove = box.top - fit.above - EDGE_Y;
  const roomBelow = height - (box.bottom + fit.below) - EDGE_Y;
  const below = roomAbove < Math.min(CHAT_HEIGHT, roomBelow) && roomBelow > roomAbove;
  const room = below ? roomBelow : roomAbove;
  chat.style.height = `${clampNumber(room, CHAT_MIN_HEIGHT, CHAT_HEIGHT)}px`;
  if (below) {
    chat.style.top = `${box.bottom + fit.below}px`;
    chat.style.bottom = "auto";
  } else {
    chat.style.top = "auto";
    chat.style.bottom = `${height - (box.top - fit.above)}px`;
  }
}

// 말풍선 · 채팅을 띄우는 곳이 여러 군데라, 뜨거나 내용이 바뀌는 것을 지켜보고 자리를 잡는다.
new MutationObserver(placePanel).observe(bubble, { attributes: true, attributeFilter: ["hidden"] });
new MutationObserver(placePanel).observe(chat, { attributes: true, attributeFilter: ["hidden"] });
for (const part of [bubbleBody, bubbleActions]) {
  new MutationObserver(placePanel).observe(part, { childList: true, subtree: true, characterData: true });
}

// ── 말풍선(짧은 말) ───────────────────────────────────────

/**
 * 말풍선을 띄운다. 채팅이 열려 있으면 채팅에 냐키 말로 남긴다.
 * @param {string} text
 * @param {{ style?: "muted", actions?: [string, () => void, boolean?][], autoHide?: boolean }} options
 *   actions — [이름, 누르면 할 일, 주요 버튼인지]
 */
function say(text, { style, actions = [], autoHide = false } = {}) {
  clearTimeout(hintTimer);
  if (!chat.hidden) {
    addEntry({ type: "say", text, createdAt: new Date().toISOString() });
    return;
  }
  bubbleBody.textContent = text;
  bubbleBody.className = `bubble-body${style ? ` ${style}` : ""}`;
  bubbleBody.scrollTop = 0;
  bubbleActions.replaceChildren(...actions.map(([label, onClick, primary]) => button(label, onClick, primary)));
  bubble.hidden = false;
  if (autoHide) hintTimer = setTimeout(hideBubble, HINT_MS);
}

function hideBubble() {
  clearTimeout(hintTimer);
  bubble.hidden = true;
}

/** 글자 버튼 — [이름, 누르면 할 일(버튼을 받는다), 주요 버튼인지] */
function button(label, onClick, primary = false) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  if (primary) element.className = "primary";
  element.addEventListener("click", () => onClick(element));
  return element;
}

/** 누르면 복사하고 잠깐 "복사했어요"로 바뀌는 버튼의 할 일 */
function copyAction(text) {
  return (element) => {
    window.nyaki.copy(text);
    const label = element.textContent;
    element.textContent = lines().copied;
    setTimeout(() => {
      element.textContent = label;
    }, 1500);
  };
}

// ── 채팅 ─────────────────────────────────────────────────
// entries — 화면에 그릴 순서(오래된 것부터).
//   { type: "read", id, createdAt, photo, photoRemoved, status: "reading" | "done" | "failed",
//     text, translation, source, fail?: { kind, message }, note?,
//     local(이 맥에 남김), saved(클라우드에 저장함), savedPhoto(사진도 클라우드에) }
//   { type: "say", text, createdAt } — 저장하지 않는 냐키 말(로그인 소식 등)

/** @type {any[]} */
let entries = [];
const chatState = {
  loggedIn: false,
  /** 클라우드에 남는 사진 수 — 로그인했을 때만(0이면 지금은 사진을 못 받음, null이면 모름) */
  photoLimit: null,
  loaded: false,
  loading: false,
  /** 이 맥 기록을 못 읽음 */
  error: null,
  /** 클라우드에 저장한 기록을 못 불러옴(이 맥 기록은 보인다) */
  cloudError: null,
};
/** 저장 화면 — 열려 있으면 { id, withPhoto, saving, error } */
let saveState = null;
/** 고르는 동안 잠깐 치운 채팅을 다시 열지 */
let reopenChat = false;
/** 기록 지우기 — 한 번 더 누르면 지운다. */
let clearArmedUntil = 0;

function face(className = "") {
  const span = document.createElement("span");
  span.className = `face ${className}`.trim();
  span.setAttribute("aria-hidden", "true");
  const image = document.createElement("img");
  image.src = FACES[character];
  image.alt = "";
  image.draggable = false;
  span.append(image);
  return span;
}

async function loadHistory() {
  chatState.loading = true;
  renderChat();
  const data = await window.nyaki.loadHistory().catch((error) => ({ items: [], error: String(error) }));
  chatState.loading = false;
  chatState.loaded = true;
  chatState.loggedIn = Boolean(data.loggedIn);
  chatState.photoLimit = data.photoLimit ?? null;
  chatState.error = data.error ?? null;
  chatState.cloudError = data.cloudError ?? null;
  const loaded = (data.items ?? []).map((item) => ({ type: "read", status: "done", ...item }));
  const ids = new Set(loaded.map((entry) => entry.id));
  entries = [...loaded, ...inFlight().filter((entry) => !ids.has(entry.id))];
  renderChat({ toBottom: true });
  renderSaveSheet();
}

/** 아직 이 맥에 남기기 전인 것(읽는 중 · 방금 읽음) — 기록을 다시 불러와도 남긴다. */
function inFlight() {
  return entries.filter(
    (entry) => entry.type === "read" && (entry.status === "reading" || (entry.status === "done" && !entry.local && !entry.saved)),
  );
}

function openChat() {
  clearTimeout(hintTimer);
  hideBubble();
  chat.hidden = false;
  if (!chatState.loaded && !chatState.loading) void loadHistory();
  else renderChat({ toBottom: true });
}

function closeChat() {
  closeSaveSheet();
  chat.hidden = true;
  reopenChat = false;
  setMood("normal");
}

function toggleChat() {
  if (chat.hidden) openChat();
  else closeChat();
}

function addEntry(entry) {
  entries.push(entry);
  renderChat({ toBottom: true });
}

function findRead(id) {
  return entries.find((entry) => entry.type === "read" && entry.id === id) ?? null;
}

/** 번역 칸에 적을 말 — [글, 흐리게인지]. 번역 칸을 띄우지 않으면 null(이미 한국어 등). */
function translationLine(translation) {
  if (!translation) return null;
  const say = lines();
  switch (translation.status) {
    case "ok":
      return [translation.text ?? "", false];
    case "pending":
      return [say.translating, true];
    case "same-language":
      return null;
    case "needs-download":
      return [say.needsDownload(translation.source ? languageNames.of(translation.source) : "읽은 언어"), true];
    case "unsupported":
      return [say.unsupported, true];
    case "unknown-language":
      return [say.unknownLanguage, true];
    case "timeout":
      return [say.timeout, true];
    default:
      return [say.translateError, true];
  }
}

/** 다른 번역기 — [이름(main의 TRANSLATORS), 보여 줄 이름, 아이콘] */
const TRANSLATORS = [
  ["papago", "파파고", "../assets/translators/papago.png"],
  ["deepl", "DeepL", "../assets/translators/deepl.svg"],
  ["google", "구글 번역", "../assets/translators/google.png"],
];

/** 번역 아래 오른쪽 줄 — "다른 번역기"와 아이콘들. 누르면 원문을 넣은 채로 그 사이트가 열린다. */
function translatorRow(entry) {
  const row = document.createElement("div");
  row.className = "translators";
  const label = document.createElement("span");
  label.className = "translators-label";
  label.textContent = "다른 번역기";
  row.append(label);
  for (const [service, name, icon] of TRANSLATORS) {
    const element = document.createElement("button");
    element.type = "button";
    element.title = `${name}에서 보기`;
    element.setAttribute("aria-label", `${name}에서 보기`);
    const image = document.createElement("img");
    image.src = icon;
    image.alt = "";
    image.draggable = false;
    element.append(image);
    element.addEventListener("click", () =>
      window.nyaki.openTranslator(service, entry.text, entry.source ?? entry.translation?.source ?? null),
    );
    row.append(element);
  }
  return row;
}

/** 내가 보낸 사진 — 오른쪽. 사진이 없으면 짧은 안내. */
function photoRow(entry) {
  const row = document.createElement("li");
  row.className = "row me";
  if (entry.photo) {
    const image = document.createElement("img");
    image.className = "photo";
    image.src = entry.photo;
    image.alt = "고른 화면";
    image.draggable = false;
    // 사진이 늦게 뜨면 높이가 바뀐다 — 맨 아래를 보고 있었으면 계속 맨 아래로.
    image.addEventListener("load", () => {
      if (stickToBottom) chatList.scrollTop = chatList.scrollHeight;
    });
    row.append(image);
  } else {
    const note = document.createElement("p");
    note.className = "photo-gone";
    note.textContent = entry.photoRemoved
      ? `사진은 최근 ${chatState.photoLimit || FREE_PHOTOS}장만 남아요`
      : "사진 없음";
    row.append(note);
  }
  return row;
}

/** 냐키가 하는 말 한 줄(왼쪽, 얼굴과 함께). body는 말풍선 안에 넣을 것들. */
function nyakiRow(body, { typing = false } = {}) {
  const row = document.createElement("li");
  row.className = "row bot";
  const message = document.createElement("div");
  message.className = `msg${typing ? " typing" : ""}`;
  message.append(...body);
  row.append(face("msg-face"), message);
  return row;
}

function textBlock(text, className) {
  const element = document.createElement("div");
  element.className = className;
  element.textContent = text;
  return element;
}

function actionsRow(actions) {
  const row = document.createElement("div");
  row.className = "msg-actions";
  row.append(...actions.map(([label, onClick, primary]) => button(label, onClick, primary)));
  return row;
}

async function deleteEntry(entry, element) {
  element.disabled = true;
  const ok = entry.local || entry.saved ? await window.nyaki.deleteRead(entry.id) : true;
  if (ok) {
    entries = entries.filter((item) => item !== entry);
    renderChat();
  } else {
    element.disabled = false;
    entry.note = "지우지 못했어요. 잠시 뒤에 다시 해 주세요.";
    renderChat();
  }
}

/** 읽은 것 한 줄 → 내 사진 + 냐키 답 */
function readRows(entry) {
  const say = lines();
  const rows = [photoRow(entry)];

  if (entry.status === "reading") {
    const label = document.createElement("span");
    label.textContent = say.reading;
    const dots = document.createElement("span");
    dots.className = "dots";
    dots.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
    rows.push(nyakiRow([label, dots], { typing: true }));
    return rows;
  }

  if (entry.status === "failed") {
    const { kind, message } = entry.fail ?? {};
    const text = kind === "empty" ? say.empty : kind === "permission" ? say.permission : say.error(message ?? "");
    const body = [textBlock(text, "msg-text")];
    if (kind === "permission") {
      body.push(actionsRow([["설정 열기", () => window.nyaki.openPermissionSettings(), true]]));
    }
    rows.push(nyakiRow(body));
    return rows;
  }

  const body = [textBlock(say.read, "msg-say"), textBlock(entry.text, "original reading")];
  const line = translationLine(entry.translation);
  if (line) {
    const [text, muted] = line;
    const part = document.createElement("div");
    part.className = `translation${muted ? " muted" : ""}`;
    part.append(textBlock(text, "translation-text"), translatorRow(entry));
    body.push(part);
  } else {
    body.push(translatorRow(entry));
  }
  const status = entry.translation?.status;
  body.push(
    actionsRow([
      [line ? "원문 복사" : "복사", copyAction(entry.text), true],
      ...(status === "ok" ? [["번역 복사", copyAction(entry.translation.text ?? "")]] : []),
      ...(status === "needs-download" ? [["번역 언어 받기", () => window.nyaki.openTranslationSettings()]] : []),
      ...(entry.local && !entry.saved ? [["저장", () => openSaveSheet(entry)]] : []),
      ["지우기", (element) => void deleteEntry(entry, element)],
    ]),
  );
  if (entry.saved) {
    body.push(textBlock(entry.savedPhoto ? "클라우드에 저장함 · 사진 포함" : "클라우드에 저장함", "msg-saved"));
  }
  if (entry.note) body.push(textBlock(entry.note, "msg-note"));
  rows.push(nyakiRow(body));
  return rows;
}

function dayRow(date) {
  const row = document.createElement("li");
  row.className = "day";
  row.textContent = dayFormat.format(date);
  return row;
}

/** 맨 아래를 보고 있는지 — 새 말이 오면 따라 내려간다. */
let stickToBottom = true;
chatList.addEventListener("scroll", () => {
  stickToBottom = chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight < 24;
});

function renderNotice() {
  let text = null;
  let actions = [];
  if (chatState.error) {
    text = `기록을 불러오지 못했어요.\n${chatState.error}`;
    actions = [["다시 불러오기", () => void loadHistory(), true]];
  } else if (chatState.cloudError) {
    text = `클라우드에 저장한 기록을 불러오지 못했어요.\n${chatState.cloudError}`;
    actions = [["다시 불러오기", () => void loadHistory(), true]];
  }
  chatNotice.hidden = text === null;
  if (text === null) return;
  const body = textBlock(text, "chat-notice-text");
  chatNotice.replaceChildren(body, ...(actions.length ? [actionsRow(actions)] : []));
}

function renderHead() {
  chatName.textContent = character === "cat" ? "냐키" : "냥키";
  chatFace.src = FACES[character];
  if (Date.now() < clearArmedUntil) {
    chatSub.textContent = chatState.loggedIn ? "한 번 더 누르면 저장한 기록까지 지워요" : "한 번 더 누르면 기록을 모두 지워요";
  } else if (chatState.loading) {
    chatSub.textContent = "기록을 불러오는 중…";
  } else if (chatState.loggedIn) {
    chatSub.textContent = "이 맥에 남아요 · 저장한 것만 클라우드에";
  } else {
    chatSub.textContent = "이 맥에만 남아요";
  }
  chatClear.classList.toggle("armed", Date.now() < clearArmedUntil);
}

/** 채팅 전체를 다시 그린다(많아야 백몇십 줄). */
function renderChat({ toBottom = false } = {}) {
  renderHead();
  renderNotice();
  const rows = [];
  if (!chatState.loading && entries.length === 0) {
    rows.push(nyakiRow([textBlock(lines().greeting, "msg-text")]));
  }
  let lastDay = null;
  for (const entry of entries) {
    const date = new Date(entry.createdAt);
    const day = Number.isNaN(date.getTime()) ? null : date.toDateString();
    if (day && day !== lastDay) {
      rows.push(dayRow(date));
      lastDay = day;
    }
    if (entry.type === "read") rows.push(...readRows(entry));
    else rows.push(nyakiRow([textBlock(entry.text, "msg-text")]));
  }
  const keepBottom = toBottom || stickToBottom;
  const scrollTop = chatList.scrollTop;
  chatList.replaceChildren(...rows);
  if (keepBottom) {
    chatList.scrollTop = chatList.scrollHeight;
    stickToBottom = true;
  } else {
    chatList.scrollTop = scrollTop;
  }
}

document.getElementById("chat-close").addEventListener("click", closeChat);
document.getElementById("chat-read").addEventListener("click", () => window.nyaki.readScreen());
chatClear.addEventListener("click", async () => {
  if (Date.now() >= clearArmedUntil) {
    clearArmedUntil = Date.now() + 3000;
    renderHead();
    setTimeout(renderHead, 3100);
    return;
  }
  clearArmedUntil = 0;
  closeSaveSheet();
  chatClear.disabled = true;
  const ok = await window.nyaki.clearHistory();
  chatClear.disabled = false;
  if (ok) entries = entries.filter((entry) => entry.type === "read" && entry.status === "reading");
  else entries.push({ type: "say", text: "기록을 지우지 못했어요. 잠시 뒤에 다시 해 주세요.", createdAt: new Date().toISOString() });
  renderChat({ toBottom: true });
});

// ── 저장 화면 ────────────────────────────────────────────
// 냐키 답의 "저장" → 채팅을 덮는 화면. 무엇이 저장되는지 보여 주고, 사진을 넣을지 고르고,
// 무료 계정이면 사진은 최근 FREE_PHOTOS장까지라는 것과 요금제를 알려 준다.
// 로그인 전이면 로그인부터(로그인하면 기록을 다시 불러오면서 이 화면도 다시 그린다).

function openSaveSheet(entry) {
  const hasPhoto = Boolean(entry.photo) && entry.local;
  saveState = { id: entry.id, withPhoto: hasPhoto && chatState.photoLimit !== 0, saving: false, error: null };
  renderSaveSheet();
  saveSheet.querySelector("button.primary")?.focus();
}

function closeSaveSheet() {
  saveState = null;
  saveSheet.hidden = true;
  saveSheet.replaceChildren();
}

function sheetText(text, className) {
  const element = document.createElement("p");
  element.className = className;
  element.textContent = text;
  return element;
}

function renderSaveSheet() {
  if (!saveState) return;
  const entry = findRead(saveState.id);
  if (!entry || entry.saved || !entry.local) {
    closeSaveSheet();
    return;
  }

  const head = document.createElement("header");
  head.className = "sheet-head";
  const back = document.createElement("button");
  back.type = "button";
  back.className = "chat-icon";
  back.title = "돌아가기";
  back.setAttribute("aria-label", "돌아가기");
  back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>';
  back.addEventListener("click", closeSaveSheet);
  const title = sheetText("클라우드에 저장", "sheet-title");
  title.id = "save-title";
  head.append(back, title);

  // 무엇이 저장되는지 — 사진 · 원문 · 번역
  const preview = document.createElement("div");
  preview.className = "sheet-preview";
  const hasPhoto = Boolean(entry.photo);
  if (hasPhoto) {
    const image = document.createElement("img");
    image.className = "sheet-photo";
    image.src = entry.photo;
    image.alt = "고른 화면";
    image.draggable = false;
    image.classList.toggle("off", !saveState.withPhoto);
    preview.append(image);
  }
  preview.append(sheetText(entry.text, "sheet-original"));
  const translation = entry.translation?.status === "ok" ? entry.translation.text : null;
  if (translation) preview.append(sheetText(translation, "sheet-translation"));
  else if (entry.translation?.status === "pending") {
    preview.append(sheetText("번역이 끝나면 같이 저장돼요.", "sheet-translation muted"));
  }

  const body = document.createElement("div");
  body.className = "sheet-body";
  const foot = document.createElement("footer");
  foot.className = "sheet-foot";
  const cancel = button("취소", closeSaveSheet);

  if (!chatState.loggedIn) {
    body.append(
      preview,
      sheetText("클라우드에 저장하려면 웹 냐키 계정으로 로그인해 주세요.\n저장한 기록은 로그인한 다른 맥에서도 볼 수 있어요.", "sheet-text"),
    );
    foot.append(cancel, button("로그인", () => window.nyaki.login(), true));
  } else {
    body.append(preview);
    if (hasPhoto && chatState.photoLimit !== 0) {
      const check = document.createElement("label");
      check.className = "sheet-check";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = saveState.withPhoto;
      box.disabled = saveState.saving;
      box.addEventListener("change", () => {
        saveState.withPhoto = box.checked;
        renderSaveSheet();
      });
      check.append(box, document.createTextNode("고른 화면 사진도 저장"));
      body.append(check);
    }
    if (chatState.photoLimit === 0) {
      body.append(sheetText("지금은 사진을 저장할 수 없어서 글자와 번역만 저장돼요.", "sheet-text"));
    } else if (chatState.photoLimit !== null && chatState.photoLimit <= FREE_PHOTOS) {
      const notice = document.createElement("div");
      notice.className = "sheet-notice";
      notice.append(
        sheetText(
          `무료 계정은 사진을 최근 ${chatState.photoLimit}장까지 클라우드에 남겨요. 그보다 오래된 사진은 지워지고, 읽은 글자와 번역은 그대로 남아요.`,
          "sheet-notice-text",
        ),
        actionsRow([["요금제 보기", () => window.nyaki.openPricing(), true]]),
      );
      body.append(notice);
    } else if (chatState.photoLimit !== null) {
      body.append(sheetText(`사진은 최근 ${chatState.photoLimit}장까지 클라우드에 남아요.`, "sheet-text"));
    }
    const save = button(saveState.saving ? "저장하는 중…" : "저장", () => void submitSave(), true);
    save.disabled = saveState.saving;
    foot.append(cancel, save);
  }

  // 오류는 버튼 바로 위 — 고를 것이 길어 스크롤돼도 보이게.
  const error = saveState.error ? [sheetText(saveState.error, "sheet-error")] : [];
  saveSheet.replaceChildren(head, body, ...error, foot);
  saveSheet.hidden = false;
}

async function submitSave() {
  if (!saveState || saveState.saving) return;
  const state = saveState;
  state.saving = true;
  state.error = null;
  renderSaveSheet();
  const result = await window.nyaki
    .saveRead(state.id, state.withPhoto)
    .catch((error) => ({ ok: false, error: String(error) }));
  // 그동안 닫았거나 다른 줄을 열었으면 화면은 건드리지 않는다.
  const entry = findRead(state.id);
  if (result.ok && entry) {
    entry.saved = true;
    entry.savedPhoto = Boolean(result.item?.savedPhoto);
    entry.photoRemoved = false;
    entry.note = result.note ?? null;
  }
  if (saveState !== state) {
    if (result.ok) renderChat();
    return;
  }
  if (result.ok) {
    closeSaveSheet();
    setMood("happy");
    renderChat();
    return;
  }
  state.saving = false;
  state.error = result.error || "저장하지 못했어요. 잠시 뒤에 다시 해 주세요.";
  renderSaveSheet();
}

// ── main이 보내는 상태 ─────────────────────────────────────

function render(state) {
  // 캐릭터 · 자리만 바뀔 때는 말풍선 · 채팅 · 안내 타이머를 건드리지 않는다.
  if (state.kind === "character") {
    applyCharacter(state.character);
    return;
  }
  if (state.kind === "shift") {
    applyShift(state);
    return;
  }
  const say_ = lines();
  switch (state.kind) {
    case "hint":
      shortcut = state.shortcut ?? shortcut;
      document.getElementById("chat-shortcut").textContent = shortcut;
      setMood("normal");
      say(say_.hint(shortcut), { actions: [["닫기", hideBubble]], autoHide: true });
      break;
    case "capturing":
      // 고르는 동안 치운다(골라 놓은 영역에 찍히지 않게). 끝나면 다시 연다.
      setMood("fighting");
      hideBubble();
      closeSaveSheet();
      reopenChat = reopenChat || !chat.hidden;
      chat.hidden = true;
      break;
    case "idle":
      // 고르다 그만둠
      setMood("normal");
      if (reopenChat) openChat();
      reopenChat = false;
      break;
    case "capture":
      reopenChat = false;
      setMood("fighting");
      entries.push({
        type: "read",
        id: state.id,
        createdAt: state.createdAt,
        photo: state.photo,
        photoRemoved: false,
        status: "reading",
        local: false,
        saved: false,
        savedPhoto: false,
      });
      if (chat.hidden) openChat();
      else renderChat({ toBottom: true });
      break;
    case "result": {
      const entry = findRead(state.id);
      if (!entry) break;
      Object.assign(entry, { status: "done", text: state.text, translation: state.translation ?? null });
      setMood("happy");
      renderChat({ toBottom: true });
      break;
    }
    case "translation": {
      const entry = findRead(state.id);
      if (!entry) break;
      entry.translation = state.translation;
      entry.source = state.translation?.source ?? entry.source ?? null;
      if (!chat.hidden) renderChat();
      break;
    }
    case "saved": {
      const entry = findRead(state.id);
      if (!entry) break;
      // 이 맥에 남겼다(note가 있으면 못 남김).
      entry.local = !state.note;
      // 방금 찍은 사진(data:)은 그대로 둔다 — 주소가 바뀌면 다시 그리느라 깜빡인다.
      if (!entry.photo && state.photo) entry.photo = state.photo;
      entry.note = state.note ?? null;
      if (!chat.hidden) renderChat();
      break;
    }
    case "empty":
    case "permission":
    case "error": {
      setMood("angry");
      const entry = state.id ? findRead(state.id) : null;
      if (entry) {
        // 남기지 않는다 — 이번 실행에서만 보인다(기록을 다시 불러오면 사라진다).
        entry.status = "failed";
        entry.fail = { kind: state.kind, message: state.message };
        if (chat.hidden) openChat();
        else renderChat({ toBottom: true });
      } else {
        if (chat.hidden) openChat();
        const text =
          state.kind === "empty" ? say_.empty : state.kind === "permission" ? say_.permission : say_.error(state.message ?? "");
        addEntry({ type: "say", text, createdAt: new Date().toISOString() });
      }
      break;
    }
    case "history-changed":
      // 로그인 · 로그아웃 — 저장 화면이 열려 있으면 다시 불러온 뒤 다시 그린다.
      chatState.loaded = false;
      chatState.loggedIn = false;
      chatState.photoLimit = null;
      chatState.error = null;
      chatState.cloudError = null;
      entries = inFlight();
      if (!chat.hidden) void loadHistory();
      else closeSaveSheet();
      break;
    // ── 웹 냐키 계정 로그인(main.js startLogin) ──
    case "login-waiting":
      setMood("normal");
      say(say_.loginWaiting, { style: "muted", actions: [["닫기", hideBubble]] });
      break;
    case "login-done":
      setMood("happy");
      say(say_.loginDone(state.email), { actions: [["닫기", hideBubble]], autoHide: true });
      break;
    case "login-cancelled":
      setMood("normal");
      say(say_.loginCancelled, { style: "muted", actions: [["닫기", hideBubble]], autoHide: true });
      break;
    case "login-error":
      setMood("angry");
      say(say_.loginError(state.message), { style: "muted", actions: [["닫기", hideBubble]] });
      break;
    case "logged-out":
      setMood("normal");
      say(say_.loggedOut, { style: "muted", actions: [["닫기", hideBubble]], autoHide: true });
      break;
    default:
      hideBubble();
  }
}

window.nyaki.onState(render);

// ── 클릭 통과 ────────────────────────────────────────────
// 창 전체가 처음에는 통과 상태다. 커서가 캐릭터 · 말풍선 · 채팅(.hit) 위에 오면 클릭을 받고,
// 벗어나면 다시 통과시킨다. 통과 중에도 mousemove는 들어온다(forward: true).

let clickThrough = true;
/** 끄는 중 — 커서가 캐릭터 밖으로 나가도 클릭 통과를 바꾸지 않는다(놓는 순간까지 우리가 받게). */
let dragging = false;

function updateClickThrough(target) {
  if (dragging) return;
  const next = !(target instanceof Element && target.closest(".hit"));
  if (next === clickThrough) return;
  clickThrough = next;
  window.nyaki.setClickThrough(next);
}

window.addEventListener("mousemove", (event) => updateClickThrough(event.target));
document.documentElement.addEventListener("mouseleave", () => updateClickThrough(null));

// ── 고양이 자세 ───────────────────────────────────────────
// 말풍선 · 채팅 없이 가만히 두면 웅크렸다가(loaf) 잠든다(sleep). 마우스를 올리거나 누르거나,
// 말풍선 · 채팅이 뜨고 닫히거나, 기분 · 캐릭터가 바뀌면 일어서서(stand) 다시 센다.

/** 일어선 때부터 웅크리기 · 잠들기까지 */
const LOAF_AFTER_MS = 15_000;
const SLEEP_AFTER_MS = 45_000;

let poseTimers = [];

function standUp() {
  for (const timer of poseTimers) clearTimeout(timer);
  poseTimers = [];
  cat.dataset.pose = "stand";
  if (cat.hidden || !bubble.hidden || !chat.hidden || currentMood !== "normal") return;
  poseTimers = [
    setTimeout(() => {
      cat.dataset.pose = "loaf";
    }, LOAF_AFTER_MS),
    setTimeout(() => {
      cat.dataset.pose = "sleep";
    }, SLEEP_AFTER_MS),
  ];
}

// 말풍선 · 채팅 · 기분 · 캐릭터를 바꾸는 곳이 여러 군데라, 바뀐 것을 지켜보고 일으킨다.
new MutationObserver(standUp).observe(bubble, { attributes: true, attributeFilter: ["hidden"] });
new MutationObserver(standUp).observe(chat, { attributes: true, attributeFilter: ["hidden"] });
new MutationObserver(standUp).observe(cat, { attributes: true, attributeFilter: ["data-mood", "hidden"] });
cat.addEventListener("pointerenter", standUp);

// ── 누르기 · 끌기 ─────────────────────────────────────────
// 누르는 순간 main이 커서를 따라 창을 옮기기 시작한다. 4px 넘게 움직였으면 끌기,
// 아니면 클릭으로 보고 채팅을 열거나 닫는다.

// 냐키와 고양이 모두 똑같이 — 보이는 쪽 하나만 눌린다.
for (const character_ of [figure, cat]) {
  character_.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    character_.setPointerCapture(event.pointerId);
    dragging = true;
    window.nyaki.dragStart();
  });

  character_.addEventListener("pointerup", async (event) => {
    if (event.button !== 0) return;
    dragging = false;
    const moved = await window.nyaki.dragEnd();
    if (!moved) toggleChat();
  });

  // 포인터를 놓치면(창이 가려지는 등) 끌기만 멈춘다.
  character_.addEventListener("lostpointercapture", () => {
    dragging = false;
    void window.nyaki.dragEnd();
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (saveState) closeSaveSheet();
  else if (!chat.hidden) closeChat();
  else hideBubble();
});
