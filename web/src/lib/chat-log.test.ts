import { describe, expect, it } from "vitest";

import {
  askHistory,
  HISTORY_EXCHANGES,
  MAX_QUESTION,
  mergeEntries,
  newAskId,
  plainAnswer,
  shorten,
  withContext,
  type LogEntry,
} from "@/lib/chat-log";

/**
 * 휴대폰 냐키 채팅 기록 규칙 — 맥(desktop/renderer/renderer.js)과 같아야 맥 · 휴대폰 기록이
 * 한 대화로 이어진다.
 * 지키는 것: 붙인 읽은 글을 질문 위에 맥과 같은 꼴로 적고 글자 수를 넘기지 않는다,
 * 앞 대화는 끝까지 받은 문답 최근 넷만, 서버에서 새로 받아도 아직 안 남은 줄은 그대로,
 * 새 줄 id는 서버가 받는 꼴이다.
 */

function entry(id: string, overrides: Partial<LogEntry> = {}): LogEntry {
  return {
    id,
    kind: "ask",
    createdAt: "2026-12-28T01:00:00.000Z",
    text: `답 ${id}`,
    translation: null,
    sourceLang: null,
    photoUrl: null,
    photoRemoved: false,
    question: `질문 ${id}`,
    quote: null,
    prompt: `보낸 질문 ${id}`,
    added: [],
    status: "done",
    saved: true,
    ...overrides,
  };
}

describe("withContext", () => {
  it("붙인 글이 없으면 질문 그대로", () => {
    expect(withContext("이게 뭐야?", null)).toBe("이게 뭐야?");
  });

  it("읽은 글과 번역을 질문 위에 맥과 같은 꼴로 적는다", () => {
    expect(
      withContext("이게 무슨 뜻이야?", {
        text: "生意気な\n妹を",
        translation: "건방진 여동생을",
      }),
    ).toBe(
      "화면에서 읽은 글:\n生意気な 妹を\n번역:\n건방진 여동생을\n\n이게 무슨 뜻이야?",
    );
  });

  it("아무리 길어도 질문 한 번 글자 수를 넘지 않는다", () => {
    const long = "あ".repeat(5000);
    const prompt = withContext("뜻?", {
      text: long,
      translation: "가".repeat(5000),
    });
    expect(prompt.length).toBeLessThanOrEqual(MAX_QUESTION);
    expect(prompt.endsWith("\n\n뜻?")).toBe(true);
  });

  it("질문만으로 거의 다 차면 붙인 글은 뺀다", () => {
    const question = "질".repeat(MAX_QUESTION - 50);
    expect(withContext(question, { text: "日本語", translation: "" })).toBe(
      question,
    );
  });
});

describe("askHistory", () => {
  it("끝까지 받은 문답만, 최근 넷을, 보낸 질문 전체와 답으로", () => {
    const entries = [
      entry("a1"),
      entry("r1", { kind: "read", prompt: null }),
      entry("a2", { status: "failed" }),
      entry("a3"),
      entry("a4"),
      entry("a5"),
      entry("a6"),
    ];
    const history = askHistory(entries);
    expect(history).toHaveLength(HISTORY_EXCHANGES * 2);
    expect(history[0]).toEqual({ role: "user", content: "보낸 질문 a3" });
    expect(history[1]).toEqual({ role: "assistant", content: "답 a3" });
    expect(history.at(-1)).toEqual({ role: "assistant", content: "답 a6" });
  });
});

describe("mergeEntries", () => {
  it("서버 기록에 아직 안 남은 이 화면의 줄을 시간 순서대로 끼운다", () => {
    const server = [
      entry("s1", { createdAt: "2026-12-28T01:00:00.000Z" }),
      entry("s2", { createdAt: "2026-12-28T03:00:00.000Z" }),
    ];
    const local = [
      entry("s1", { createdAt: "2026-12-28T01:00:00.000Z", text: "옛 답" }),
      entry("p1", {
        createdAt: "2026-12-28T02:00:00.000Z",
        status: "failed",
        saved: false,
      }),
    ];
    const merged = mergeEntries(server, local);
    expect(merged.map((item) => item.id)).toEqual(["s1", "p1", "s2"]);
    // 같은 id는 서버 것
    expect(merged[0].text).toBe("답 s1");
  });

  it("남긴 뒤 서버에 들어온 줄은 겹치지 않는다", () => {
    const server = [entry("a1")];
    const local = [entry("a1", { saved: false })];
    expect(mergeEntries(server, local)).toHaveLength(1);
  });

  it("서버에서 지워진(저장했던) 줄은 다시 살리지 않는다", () => {
    expect(mergeEntries([], [entry("gone")])).toEqual([]);
  });
});

describe("작은 도우미", () => {
  it("shorten — 줄을 펴고 넘치면 …", () => {
    expect(shorten("가나\n다라", 10)).toBe("가나 다라");
    expect(shorten("가나다라마", 3)).toBe("가나다…");
  });

  it("plainAnswer — 서식 기호를 뺀다", () => {
    expect(plainAnswer("## 뜻\n- **わかる**는 알다\n* 둘째")).toBe(
      "뜻\n· わかる는 알다\n· 둘째",
    );
  });

  it("newAskId — 서버가 받는 꼴(영문 · 숫자 · -_ 8~80자)", () => {
    const id = newAskId();
    expect(id).toMatch(/^[A-Za-z0-9_-]{8,80}$/);
    expect(id.startsWith("ask-")).toBe(true);
    expect(newAskId()).not.toBe(id);
  });
});
