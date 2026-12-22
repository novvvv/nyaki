// 읽을 곳 고르기 — 드래그한 사각형(이 창 기준 좌표)을 main에 보낸다. 단어장에 추가 폼의
// "화면 캡처"(카드 사진으로 찍기)도 같은 화면이고, 안내 문구만 다르다(주소의 purpose=photo).
// 너무 작게(한 번 클릭) 고르면 무시하고 다시 기다린다 — 클릭 한 번에 조용히 끝나지 않게.
// Esc · 오른쪽 클릭 · "그만두기"로 그만둔다.

const selection = document.getElementById("selection");
const sizeLabel = document.getElementById("size");
const cancelButton = document.getElementById("cancel");

// 냐키(하얀 고양이)일 때는 냥체로(main이 고른 캐릭터와 고르는 까닭을 주소에 실어 준다).
const query = new URLSearchParams(location.search);
const cat = query.get("character") === "cat";
const what = query.get("purpose") === "photo" ? "사진으로 넣을 곳을" : "읽을 곳을";
document.getElementById("guide-text").textContent = `${what} 드래그해 ${cat ? "달라냥" : "주세요"}`;

/** 이보다 작으면 고른 것으로 보지 않는다(px) */
const MIN_SIZE = 6;

let start = null;
let rect = null;

function rectFrom(event) {
  const x = Math.min(start.x, event.clientX);
  const y = Math.min(start.y, event.clientY);
  return {
    x,
    y,
    width: Math.abs(event.clientX - start.x),
    height: Math.abs(event.clientY - start.y),
  };
}

function draw() {
  selection.hidden = false;
  selection.style.left = `${rect.x}px`;
  selection.style.top = `${rect.y}px`;
  selection.style.width = `${rect.width}px`;
  selection.style.height = `${rect.height}px`;
  sizeLabel.textContent = `${Math.round(rect.width)} × ${Math.round(rect.height)}`;
}

function reset() {
  start = null;
  rect = null;
  selection.hidden = true;
  document.body.classList.remove("dragging");
}

document.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  if (event.target instanceof Element && event.target.closest(".guide")) return;
  document.documentElement.setPointerCapture(event.pointerId);
  start = { x: event.clientX, y: event.clientY };
  rect = rectFrom(event);
  document.body.classList.add("dragging");
  draw();
});

document.addEventListener("pointermove", (event) => {
  if (!start) return;
  rect = rectFrom(event);
  draw();
});

document.addEventListener("pointerup", (event) => {
  if (!start || event.button !== 0) return;
  const picked = rectFrom(event);
  reset();
  if (picked.width < MIN_SIZE || picked.height < MIN_SIZE) return;
  window.select.done(picked);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") window.select.cancel();
});

document.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  window.select.cancel();
});

cancelButton.addEventListener("click", () => window.select.cancel());
