// 냐키 화면 — main.js가 보내는 상태에 맞춰 표정과 말풍선을 바꾼다.
// 냐키를 누르면 말풍선 메뉴(글자 읽기 · 마지막 글자 다시 보기 · 숨기기), 한 번 더 누르면 닫힌다.
// 읽은 글자는 원문을 위에, 그 아래 가는 선 밑에 한국어 번역을 채운다(번역은 조금 늦게 온다).
// 번역 아래 오른쪽의 파파고 · DeepL · 구글 아이콘은 원문을 넣은 채로 그 사이트를 연다.
// 끌면 옮기기. 단축키(⌘⇧2)는 메뉴 없이 바로 글자 읽기. 투명한 자리는 클릭이 뒤 창으로 통과한다.
// 캐릭터는 냐키(그림) 또는 하얀 고양이(코드로 그림) — 메뉴 막대에서 고르면 main이 알려 준다.
// 고양이는 말풍선 없이 가만히 두면 웅크렸다가 잠들고, 마우스를 올리면 일어선다.

const bubble = document.getElementById("bubble");
const bubbleBody = document.getElementById("bubble-body");
const bubbleActions = document.getElementById("bubble-actions");
const figure = document.getElementById("nyaki");
const cat = document.getElementById("cat");

/** 표정 — 기다릴 때 normal, 읽는 동안 fighting, 다 읽으면 happy, 안 되면 angry. */
const MOODS = {
  normal: "../assets/nyaki/normal.webp",
  fighting: "../assets/nyaki/fighting.webp",
  happy: "../assets/nyaki/happy.webp",
  angry: "../assets/nyaki/angry.webp",
};

/** 처음 안내 말풍선이 저절로 닫히기까지 */
const HINT_MS = 7000;

let hintTimer = null;
/** 메뉴에 적는 단축키 — main이 처음 안내(hint)와 함께 보낸다. */
let shortcut = "⌘⇧2";
/** 마지막으로 읽은 결과 {id, text, translation} — 메뉴의 "마지막 글자 다시 보기" */
let lastResult = null;
/** 지금 말풍선에 떠 있는 결과의 id — 번역이 끝나면 이 결과에만 채운다. */
let shownResultId = null;
/** 지금 기분 — 캐릭터를 바꿔도 같은 기분으로 보이게. */
let currentMood = "normal";

const languageNames = new Intl.DisplayNames(["ko"], { type: "language" });

function setMood(mood) {
  currentMood = MOODS[mood] ? mood : "normal";
  const src = MOODS[currentMood];
  if (!figure.src.endsWith(src.slice(2))) figure.src = src;
  // 고양이는 그림을 바꾸지 않고 data-mood로 눈 · 귀 · 꼬리 움직임을 바꾼다(style.css).
  cat.dataset.mood = currentMood;
}

/** 캐릭터 바꾸기 — "nyaki" · "cat". 말풍선 높이 · 꼬리 자리는 body 클래스로(style.css). */
function applyCharacter(name) {
  const isCat = name === "cat";
  figure.hidden = isCat;
  cat.hidden = !isCat;
  document.body.classList.toggle("character-cat", isCat);
  setMood(currentMood);
  placeBubble();
}

// ── 말풍선 자리 ───────────────────────────────────────────
// 창이 화면 끝에 닿으면 main이 캐릭터를 창 안에서 민다(shift). 말풍선도 캐릭터를 따라가서
// 꼬리가 머리를 가리키고, 위에 자리가 모자라면 캐릭터 아래로 내린다. 그래도 모자라면
// 글 칸을 줄여 스크롤하게 한다.

/** 캐릭터 칸 오른쪽 끝에서 머리까지 · 말풍선 오른쪽 끝에서 꼬리까지(기본 자리) · 위아래 틈 */
const BUBBLE_FIT = {
  nyaki: { head: 76, tail: 62, above: 18, below: 12 },
  cat: { head: 91, tail: 77, above: 10, below: 12 },
};
/** 창 가장자리 여백 — 위 · 아래(분홍 그림자 자리 포함), 옆 */
const EDGE_Y = 10;
const EDGE_X = 16;

function clampNumber(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function applyShift({ right, up }) {
  document.body.style.setProperty("--shift-right", `${right}px`);
  document.body.style.setProperty("--shift-up", `${up}px`);
  placeBubble();
}

function placeBubble() {
  if (bubble.hidden) return;
  const isCat = document.body.classList.contains("character-cat");
  const fit = BUBBLE_FIT[isCat ? "cat" : "nyaki"];
  const box = (isCat ? cat : figure).getBoundingClientRect();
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

// 말풍선을 띄우는 곳이 여러 군데라, 뜨거나 내용이 바뀌는 것을 지켜보고 자리를 잡는다.
new MutationObserver(placeBubble).observe(bubble, { attributes: true, attributeFilter: ["hidden"] });
for (const part of [bubbleBody, bubbleActions]) {
  new MutationObserver(placeBubble).observe(part, { childList: true, subtree: true, characterData: true });
}

/**
 * 말풍선을 띄운다.
 * @param {string} text
 * @param {{ style?: "reading" | "muted", actions?: [string, () => void, boolean?][] }} options
 *   actions — [이름, 누르면 할 일, 주요 버튼인지]
 */
function say(text, { style, actions = [] } = {}) {
  shownResultId = null;
  bubble.dataset.mode = "message";
  bubbleBody.textContent = text;
  bubbleBody.className = `bubble-body${style ? ` ${style}` : ""}`;
  bubbleBody.scrollTop = 0;
  setActions(actions);
  bubble.hidden = false;
}

/** 말풍선 아래 버튼 줄 — [이름, 누르면 할 일, 주요 버튼인지] */
function setActions(actions) {
  bubbleActions.replaceChildren(
    ...actions.map(([label, onClick, primary]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      if (primary) button.className = "primary";
      button.addEventListener("click", () => onClick(button));
      return button;
    }),
  );
}

function hideBubble() {
  clearTimeout(hintTimer);
  shownResultId = null;
  bubble.hidden = true;
  bubble.dataset.mode = "";
  setMood("normal");
}

/** 누르면 복사하고 잠깐 "복사했어요"로 바뀌는 버튼의 할 일 */
function copyAction(text) {
  return (button) => {
    window.nyaki.copy(text);
    const label = button.textContent;
    button.textContent = "복사했어요";
    setTimeout(() => {
      button.textContent = label;
    }, 1500);
  };
}

/**
 * 번역 칸에 적을 말 — [글, 흐리게인지]. 번역 칸을 띄우지 않으면 null
 * (번역 도우미가 없거나, 이미 한국어인 글).
 */
function translationLine(translation) {
  if (!translation) return null;
  switch (translation.status) {
    case "ok":
      return [translation.text ?? "", false];
    case "pending":
      return ["번역하는 중이에요…", true];
    case "same-language":
      return null;
    case "needs-download": {
      const source = translation.source ? languageNames.of(translation.source) : "읽은 언어";
      return [
        `번역하려면 언어 데이터를 받아야 해요.\n시스템 설정 → 일반 → 언어 및 지역 →\n번역 언어에서 ${source} · 한국어를 받아 주세요.`,
        true,
      ];
    }
    case "unsupported":
      return ["이 언어는 번역할 수 없어요.", true];
    case "unknown-language":
      return ["어떤 언어인지 알 수 없어요.", true];
    case "timeout":
      return ["번역이 너무 오래 걸려서 멈췄어요.", true];
    default:
      return ["번역하다가 문제가 생겼어요.", true];
  }
}

/** 다른 번역기 — [이름(main의 TRANSLATORS), 보여 줄 이름, 아이콘] */
const TRANSLATORS = [
  ["papago", "파파고", "../assets/translators/papago.png"],
  ["deepl", "DeepL", "../assets/translators/deepl.svg"],
  ["google", "구글 번역", "../assets/translators/google.png"],
];

/** 번역 아래 오른쪽 줄 — "다른 번역기"와 아이콘들. 누르면 원문을 넣은 채로 그 사이트가 열린다. */
function translatorRow(result) {
  const row = document.createElement("div");
  row.className = "translators";
  const label = document.createElement("span");
  label.className = "translators-label";
  label.textContent = "다른 번역기";
  row.append(label);
  for (const [service, name, icon] of TRANSLATORS) {
    const button = document.createElement("button");
    button.type = "button";
    button.title = `${name}에서 보기`;
    button.setAttribute("aria-label", `${name}에서 보기`);
    const image = document.createElement("img");
    image.src = icon;
    image.alt = "";
    image.draggable = false;
    button.append(image);
    button.addEventListener("click", () =>
      window.nyaki.openTranslator(service, result.text, result.translation?.source ?? null),
    );
    row.append(button);
  }
  return row;
}

/** 읽은 글자 말풍선 — 원문 위, 가는 선 아래 번역. 번역이 오면 다시 그린다. */
function showResult(result) {
  clearTimeout(hintTimer);
  lastResult = result;
  shownResultId = result.id;
  setMood("happy");

  const original = document.createElement("div");
  original.className = "original reading";
  original.textContent = result.text;
  const parts = [original];

  const line = translationLine(result.translation);
  if (line) {
    const [text, muted] = line;
    const part = document.createElement("div");
    part.className = `translation${muted ? " muted" : ""}`;
    const body = document.createElement("div");
    body.className = "translation-text";
    body.textContent = text;
    part.append(body, translatorRow(result));
    parts.push(part);
  }

  bubble.dataset.mode = "message";
  bubbleBody.className = "bubble-body";
  bubbleBody.replaceChildren(...parts);
  bubbleBody.scrollTop = 0;

  const status = result.translation?.status;
  setActions([
    [line ? "원문 복사" : "복사", copyAction(result.text), true],
    ...(status === "ok" ? [["번역 복사", copyAction(result.translation.text ?? "")]] : []),
    ...(status === "needs-download"
      ? [["번역 언어 받기", () => window.nyaki.openTranslationSettings()]]
      : []),
    ["다시 고르기", () => window.nyaki.readScreen()],
    close,
  ]);
  bubble.hidden = false;
}

/**
 * 말풍선 메뉴 — 한 줄에 하나씩. 읽은 글자가 아직 없으면 "다시 보기"는 흐리게(못 누름).
 * [이름, 오른쪽 작은 글씨, 누르면 할 일, 못 누르는지, 주요 줄인지]
 */
function showMenu() {
  clearTimeout(hintTimer);
  shownResultId = null;
  setMood("normal");
  const items = [
    ["화면 글자 읽기", shortcut, () => window.nyaki.readScreen(), false, true],
    ["마지막 글자 다시 보기", "", () => showResult(lastResult), lastResult === null],
    [
      "냐키 숨기기",
      "",
      () => {
        hideBubble();
        window.nyaki.hide();
      },
    ],
  ];

  const title = document.createElement("p");
  title.className = "menu-title";
  title.textContent = "무엇을 할까요?";

  const list = document.createElement("ul");
  list.className = "menu";
  for (const [label, hint, onClick, disabled, primary] of items) {
    const button = document.createElement("button");
    button.type = "button";
    button.disabled = Boolean(disabled);
    if (primary) button.classList.add("primary");
    const name = document.createElement("span");
    name.textContent = label;
    button.append(name);
    if (hint) {
      const key = document.createElement("kbd");
      key.textContent = hint;
      button.append(key);
    }
    button.addEventListener("click", onClick);
    const item = document.createElement("li");
    item.append(button);
    list.append(item);
  }

  bubble.dataset.mode = "menu";
  bubbleBody.className = "bubble-body";
  bubbleBody.replaceChildren(title, list);
  bubbleActions.replaceChildren();
  bubble.hidden = false;
}

/** 냐키를 누를 때 — 메뉴가 열려 있으면 닫고, 아니면(다른 말풍선이 있어도) 메뉴를 연다. */
function toggleMenu() {
  if (!bubble.hidden && bubble.dataset.mode === "menu") hideBubble();
  else showMenu();
}

const close = ["닫기", hideBubble];
const again = ["다시 고르기", () => window.nyaki.readScreen(), true];

function render(state) {
  // 캐릭터만 바꿀 때는 말풍선 · 안내 타이머를 건드리지 않는다.
  if (state.kind === "character") {
    applyCharacter(state.character);
    return;
  }
  // 자리만 바뀔 때도 말풍선 · 안내 타이머는 그대로.
  if (state.kind === "shift") {
    applyShift(state);
    return;
  }
  clearTimeout(hintTimer);
  switch (state.kind) {
    case "hint":
      shortcut = state.shortcut ?? shortcut;
      setMood("normal");
      say(`저를 누르거나 ${state.shortcut}를 누르면\n고른 곳의 글자를 읽어 드릴게요.`, {
        actions: [close],
      });
      hintTimer = setTimeout(hideBubble, HINT_MS);
      break;
    case "capturing":
      setMood("fighting");
      bubble.hidden = true;
      break;
    case "reading":
      setMood("fighting");
      say("읽는 중이에요…", { style: "muted" });
      break;
    case "result":
      showResult({ id: state.id, text: state.text, translation: state.translation ?? null });
      break;
    case "translation":
      // 늦게 끝난 번역 — 그 결과가 아직 말풍선에 떠 있을 때만 채운다(다시 보기용으로는 늘 저장).
      if (lastResult?.id === state.id) {
        lastResult = { ...lastResult, translation: state.translation };
        if (shownResultId === state.id && !bubble.hidden) showResult(lastResult);
      }
      break;
    case "empty":
      setMood("angry");
      say("글자를 찾지 못했어요.\n글자가 있는 곳을 조금 넓게 골라 주세요.", {
        actions: [again, close],
      });
      break;
    case "permission":
      setMood("angry");
      say(
        "화면을 볼 수 없어요.\n시스템 설정 → 개인정보 보호 및 보안 →\n화면 및 시스템 오디오 녹화에서 허용하고\n냐키를 다시 켜 주세요.\n(개발 중에는 냐키를 실행한 터미널 앱을 허용)",
        { actions: [["설정 열기", () => window.nyaki.openPermissionSettings(), true], close] },
      );
      break;
    case "error":
      setMood("angry");
      say(`읽다가 문제가 생겼어요.\n${state.message}`, { style: "muted", actions: [again, close] });
      break;
    // ── 웹 냐키 계정 로그인(main.js startLogin) ──
    case "login-waiting":
      setMood("normal");
      say("브라우저에서 로그인을 마쳐 주세요.\n웹 냐키에 로그인돼 있으면\n'냐키 앱에서 계속하기'만 누르면 돼요.", {
        style: "muted",
        actions: [close],
      });
      break;
    case "login-done":
      setMood("happy");
      say(`${state.email}\n계정으로 로그인했어요.`, { actions: [close] });
      hintTimer = setTimeout(hideBubble, HINT_MS);
      break;
    case "login-cancelled":
      setMood("normal");
      say("로그인을 취소했어요.", { style: "muted", actions: [close] });
      hintTimer = setTimeout(hideBubble, HINT_MS);
      break;
    case "login-error":
      setMood("angry");
      say(`로그인하지 못했어요.\n${state.message}`, { style: "muted", actions: [close] });
      break;
    case "logged-out":
      setMood("normal");
      say("로그아웃했어요.", { style: "muted", actions: [close] });
      hintTimer = setTimeout(hideBubble, HINT_MS);
      break;
    default:
      hideBubble();
  }
}

window.nyaki.onState(render);

// ── 클릭 통과 ────────────────────────────────────────────
// 창 전체가 처음에는 통과 상태다. 커서가 냐키 · 말풍선(.hit) 위에 오면 클릭을 받고,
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
// 말풍선 없이 가만히 두면 웅크렸다가(loaf) 잠든다(sleep). 마우스를 올리거나 누르거나,
// 말풍선이 뜨고 닫히거나, 기분 · 캐릭터가 바뀌면 일어서서(stand) 다시 센다.

/** 일어선 때부터 웅크리기 · 잠들기까지 */
const LOAF_AFTER_MS = 15_000;
const SLEEP_AFTER_MS = 45_000;

let poseTimers = [];

function standUp() {
  for (const timer of poseTimers) clearTimeout(timer);
  poseTimers = [];
  cat.dataset.pose = "stand";
  if (cat.hidden || !bubble.hidden || currentMood !== "normal") return;
  poseTimers = [
    setTimeout(() => {
      cat.dataset.pose = "loaf";
    }, LOAF_AFTER_MS),
    setTimeout(() => {
      cat.dataset.pose = "sleep";
    }, SLEEP_AFTER_MS),
  ];
}

// 말풍선 · 기분 · 캐릭터를 바꾸는 곳이 여러 군데라, 바뀐 것을 지켜보고 일으킨다.
new MutationObserver(standUp).observe(bubble, { attributes: true, attributeFilter: ["hidden"] });
new MutationObserver(standUp).observe(cat, { attributes: true, attributeFilter: ["data-mood", "hidden"] });
cat.addEventListener("pointerenter", standUp);

// ── 누르기 · 끌기 ─────────────────────────────────────────
// 누르는 순간 main이 커서를 따라 창을 옮기기 시작한다. 4px 넘게 움직였으면 끌기,
// 아니면 클릭으로 보고 메뉴를 열거나 닫는다.

// 냐키와 고양이 모두 똑같이 — 보이는 쪽 하나만 눌린다.
for (const character of [figure, cat]) {
  character.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    character.setPointerCapture(event.pointerId);
    dragging = true;
    window.nyaki.dragStart();
  });

  character.addEventListener("pointerup", async (event) => {
    if (event.button !== 0) return;
    dragging = false;
    const moved = await window.nyaki.dragEnd();
    if (!moved) toggleMenu();
  });

  // 포인터를 놓치면(창이 가려지는 등) 끌기만 멈춘다.
  character.addEventListener("lostpointercapture", () => {
    dragging = false;
    void window.nyaki.dragEnd();
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") hideBubble();
});

// 메뉴를 연 채 다른 앱을 누르면 메뉴만 닫는다(읽은 글자 말풍선은 남겨 둔다).
window.addEventListener("blur", () => {
  if (!bubble.hidden && bubble.dataset.mode === "menu") hideBubble();
});
