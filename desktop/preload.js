// 화면(renderer)과 main.js 사이 통로 — 화면에는 이 함수들만 열어 준다.

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("nyaki", {
  /** true면 클릭이 뒤 창으로 통과한다. */
  setClickThrough: (on) => ipcRenderer.send("nyaki:click-through", on),
  dragStart: () => ipcRenderer.send("nyaki:drag-start"),
  /** 끌기를 끝낸다. 실제로 움직였으면 true(그때는 클릭으로 보지 않는다). */
  dragEnd: () => ipcRenderer.invoke("nyaki:drag-end"),
  readScreen: () => ipcRenderer.send("nyaki:read-screen"),
  copy: (text) => ipcRenderer.send("nyaki:copy", text),
  openPermissionSettings: () => ipcRenderer.send("nyaki:open-permission"),
  /** 냐키를 껐다 다시 켠다 — 화면 녹화를 허용한 뒤 맥이 알아채게. */
  relaunch: () => ipcRenderer.send("nyaki:relaunch"),
  /** 시스템 설정 → 언어 및 지역 — 맨 아래 "번역 언어…"에서 언어 데이터를 받는다. */
  openTranslationSettings: () => ipcRenderer.send("nyaki:open-translation-settings"),
  /** 다른 번역기(papago · deepl · google)에 원문을 넣어 브라우저로 연다. source는 원문 언어(모르면 비움). */
  openTranslator: (service, text, source) =>
    ipcRenderer.send("nyaki:open-translator", service, text, source),
  /** 냐키를 숨긴다 — 메뉴 막대의 고양이 아이콘이나 단축키로 다시 나온다. */
  hide: () => ipcRenderer.send("nyaki:hide"),
  /** 채팅 기록 — { loggedIn, items, error? }. 오래된 것부터. 로그인하면 서버 기록(AI 문답 kind ask 포함), 아니면 이 맥. */
  loadHistory: () => ipcRenderer.invoke("nyaki:history"),
  /** 단어장에 추가 화면 — { loggedIn, books: [{ id, title }], cardPhotos, photoLimit, photosUsed, lastBookId, limits, error? }. */
  loadWordForm: () => ipcRenderer.invoke("nyaki:word-form"),
  /** 카드 사진 고르기(맥의 파일 고르기 창) — { token, preview } · { canceled } · { error }. */
  pickPhoto: () => ipcRenderer.invoke("nyaki:pick-photo"),
  /** 카드 사진을 화면에서 찍기(글자 읽기와 같은 선택 화면) — { token, preview } · { canceled } · { error }. */
  capturePhoto: () => ipcRenderer.invoke("nyaki:capture-photo"),
  /** 단어장에 단어 넣기 — 채팅 한 줄(readId)에서, 또는 캡처 없이 직접(readId null). input: { bookId, bookTitle,
   *  fields, photo: { kind: "capture" } | { kind: "picked", token } | null }. 돌려주는 것 — { ok, added?, word?, note?, error? }. */
  addWord: (readId, input) => ipcRenderer.invoke("nyaki:add-word", readId, input),
  /** 웹 냐키 계정으로 로그인(브라우저가 열린다). */
  login: () => ipcRenderer.send("nyaki:login"),
  /** 설정 화면의 계정 — { status: "in" | "waiting" | "out", email? }. */
  getAccount: () => ipcRenderer.invoke("nyaki:account"),
  logout: () => ipcRenderer.send("nyaki:logout"),
  /** 브라우저 로그인 기다리기를 그만둔다. */
  cancelLogin: () => ipcRenderer.send("nyaki:cancel-login"),
  /** 설정의 단어장에 추가 토글 — { capturePhoto, captureAsExample }. */
  getPrefs: () => ipcRenderer.invoke("nyaki:prefs"),
  /** 토글 하나를 바꾼다. 돌려주는 것 — 바뀐 뒤의 전체. */
  setPref: (key, value) => ipcRenderer.invoke("nyaki:set-pref", key, value),
  /** nyaki.kr 첫 화면을 브라우저로 연다(설정의 바로가기). */
  openWeb: (page, id) => ipcRenderer.send("nyaki:open-web", page, id),
  /** 기록 화면 — { reviewed, added, due, today(오늘의 티켓 — { attendance, quests, tickets } | null) } · { error } */
  stats: () => ipcRenderer.invoke("nyaki:stats"),
  /** 복습 — 오늘 낼 카드 limit장(이번에 본 카드 id exclude는 빼고, { cards } · { error: "login" | 말 }), 한 장 채점, 끝냄(알림 간격을 다시 센다). */
  reviewCards: (limit, exclude) => ipcRenderer.invoke("nyaki:review-cards", limit, exclude),
  reviewGrade: (input) => ipcRenderer.invoke("nyaki:review-grade", input),
  /** 복습 중 즐겨찾기 — { bookId, wordId, cloze, term, meaning, createdAt, on } → { ok } · { error }. */
  reviewBookmark: (input) => ipcRenderer.invoke("nyaki:review-bookmark", input),
  reviewFinished: () => ipcRenderer.send("nyaki:review-finished"),
  /** 단어장 시트 · 복습 단어장 고르기 — { books: [{ id, title, folderId, createdAt, itemCount, masteryRate, due }], folders: [{ id, title, createdAt }] } · { error } */
  books: () => ipcRenderer.invoke("nyaki:books"),
  /** 단어장 · 폴더 만들기 · 이름 바꾸기 · 옮기기 · 지우기 — { action, id?, title?, folderId?, createdAt? } → { ok, id } · { error } */
  editLibrary: (change) => ipcRenderer.invoke("nyaki:edit-library", change),
  /** 단어장 하나의 단어 — { words: [{ id, term, pronunciation, meaning }] } · { error } */
  bookWords: (bookId) => ipcRenderer.invoke("nyaki:book-words", bookId),
  /** 오늘 할 일 보상 효과를 이 맥이 보여 줘도 되나(계정에 한 번만) — { show, amount, tickets } · { error } */
  rewardSeen: () => ipcRenderer.invoke("nyaki:reward-seen"),
  /** 출석 — { first, granted, attendance, tickets } · { error }. */
  checkIn: () => ipcRenderer.invoke("nyaki:check-in"),
  /** 냐키 쓰다듬기(오늘 할 일) — { granted, quests, tickets } · { error }. */
  pet: () => ipcRenderer.invoke("nyaki:pet"),
  /** 기록 한 줄 지우기 · 전부 지우기 — 됐으면 true. */
  deleteRead: (id) => ipcRenderer.invoke("nyaki:delete-read", id),
  clearHistory: () => ipcRenderer.invoke("nyaki:clear-history"),
  /** nyaki.kr 단어장 목록을 브라우저로 연다(단어장이 하나도 없을 때). */
  openWordBooks: () => ipcRenderer.send("nyaki:open-word-books"),
  /** nyaki.kr 요금제를 브라우저로 연다(단어장에 추가 화면의 카드 사진 안내에서). */
  openPricing: () => ipcRenderer.send("nyaki:open-pricing"),
  /** 냐키 AI 채팅을 쓸 수 있는지 · 요금제 · 남은 티켓 — { aiChat, plan, tickets: { limit, left, monthly, resetsAt } | null }. */
  aiStatus: () => ipcRenderer.invoke("nyaki:ai-status"),
  /** 냐키에게 묻기(티켓 한 장). messages: [{ role: "user" | "assistant", content }] — 마지막이 지금 질문.
   *  돌려주는 것 — { type: "done", tickets } · { type: "refusal" | "error", message } · { type: "aborted" }. */
  askNyaki: (requestId, messages) => ipcRenderer.invoke("nyaki:ai-ask", requestId, messages),
  /** 묻는 중인 질문을 그만둔다. */
  cancelAsk: (requestId) => ipcRenderer.send("nyaki:ai-cancel", requestId),
  /** 다 받은 문답을 기록에 남긴다(로그인했을 때만 — 서버). ask: { id, createdAt, question, quote, prompt, text }.
   *  돌려주는 것 — { ok } · { ok: false, skipped }(로그인 전). */
  saveAsk: (ask) => ipcRenderer.invoke("nyaki:save-ask", ask),
  /** 단어장에 추가 폼의 'AI로 채우기'(티켓 한 장). input: { word, meaning, example, exampleMeaning }.
   *  돌려주는 것 — { type: "done", fields: { reading, meaning, explanation, example, exampleMeaning }, tickets }
   *  · { type: "error", message }. */
  fillWord: (input) => ipcRenderer.invoke("nyaki:ai-fill", input),
  /** 답 글자 조각 — callback(requestId, text). */
  onAiText: (callback) => {
    ipcRenderer.on("nyaki:ai-text", (_event, requestId, text) => callback(requestId, text));
  },
  /** main이 보내는 상태(hint · capturing · capture · result · translation · saved · empty · permission ·
   *  error · history-changed · add-word · open-settings · review-due · open-review · open-stats · login-waiting · login-done · login-cancelled · login-error · logged-out · idle). */
  onState: (callback) => {
    ipcRenderer.on("nyaki:state", (_event, state) => callback(state));
  },
});
