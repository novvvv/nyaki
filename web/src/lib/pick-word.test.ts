import { describe, expect, it } from "vitest";

import { exampleFor, sentenceAround } from "./pick-word";

describe("sentenceAround", () => {
  const text = "そうだね。どうにかして脱出しないと…・\n次の質問は？";

  it("고른 단어가 들어 있는 문장만 자른다", () => {
    const start = text.indexOf("脱出");
    expect(sentenceAround(text, start, start + 2)).toBe(
      "どうにかして脱出しないと…・",
    );
  });

  it("끝 문장부호는 문장에 넣는다", () => {
    expect(sentenceAround(text, 0, 2)).toBe("そうだね。");
    const start = text.indexOf("質問");
    expect(sentenceAround(text, start, start + 2)).toBe("次の質問は？");
  });

  it("문장을 통째로 고르면 예문은 비운다", () => {
    expect(exampleFor("そうだね。", "そうだね。")).toBe("");
    expect(exampleFor("脱出", "どうにかして脱出しないと")).toBe(
      "どうにかして脱出しないと",
    );
  });
});
