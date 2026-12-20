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
  /** 시스템 설정 → 언어 및 지역 — 맨 아래 "번역 언어…"에서 언어 데이터를 받는다. */
  openTranslationSettings: () => ipcRenderer.send("nyaki:open-translation-settings"),
  /** 다른 번역기(papago · deepl · google)에 원문을 넣어 브라우저로 연다. source는 원문 언어(모르면 비움). */
  openTranslator: (service, text, source) =>
    ipcRenderer.send("nyaki:open-translator", service, text, source),
  /** 냐키를 숨긴다 — 메뉴 막대의 고양이 아이콘이나 단축키로 다시 나온다. */
  hide: () => ipcRenderer.send("nyaki:hide"),
  /** main이 보내는 상태(hint · capturing · reading · result · translation · empty · permission · error ·
   *  login-waiting · login-done · login-cancelled · login-error · logged-out · idle). */
  onState: (callback) => {
    ipcRenderer.on("nyaki:state", (_event, state) => callback(state));
  },
});
