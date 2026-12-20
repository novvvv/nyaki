// 읽을 곳 고르기 창(renderer/select.html)과 main.js 사이 통로.

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("select", {
  /** 고른 사각형 — 이 창(모니터) 기준 좌표, 단위는 포인트(CSS px). */
  done: (rect) => ipcRenderer.send("select:done", rect),
  cancel: () => ipcRenderer.send("select:cancel"),
});
