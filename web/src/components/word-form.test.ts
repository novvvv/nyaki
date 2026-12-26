import { describe, expect, it } from "vitest";

import type { WordInput } from "@/lib/types";

import { aiChanges } from "./word-form";

/**
 * AI로 채우기 — 발음 · 의미 · 설명은 빈 칸만, 예문은 다듬은 것으로(없으면 새로),
 * 예문 뜻은 예문이 바뀌었거나 비어 있을 때만 바꾼다.
 */

const FILL = {
  reading: "だっしゅつ",
  meaning: "탈출",
  explanation: "명사 · する를 붙여 동사로 쓴다",
  example: "どうにかして脱出しないと。",
  exampleMeaning: "어떻게든 탈출해야 해.",
};

function form(input: Partial<WordInput>): WordInput {
  return { term: "脱出", meaning: "", tags: [], ...input };
}

describe("aiChanges", () => {
  it("빈 칸은 채우고 예문은 다듬은 것으로 바꾼다", () => {
    expect(
      aiChanges(form({ example: "どうにかして脱出しないと…・" }), FILL),
    ).toEqual({
      pronunciation: "だっしゅつ",
      meaning: "탈출",
      description: "명사 · する를 붙여 동사로 쓴다",
      example: "どうにかして脱出しないと。",
      exampleMeaning: "어떻게든 탈출해야 해.",
    });
  });

  it("적어 둔 칸(서식 기호만 있는 칸은 빈 것)은 건드리지 않는다", () => {
    expect(
      aiChanges(
        form({
          meaning: "빠져나옴",
          pronunciation: "**だっしゅつ**",
          description: "++ ++",
          example: "どうにかして脱出しないと。",
          exampleMeaning: "어떻게든 빠져나가야 해.",
        }),
        FILL,
      ),
    ).toEqual({ description: "명사 · する를 붙여 동사로 쓴다" });
  });

  it("AI가 비워 준 칸은 그대로 두고, 예문이 없으면 예문 뜻도 두지 않는다", () => {
    expect(
      aiChanges(form({}), { ...FILL, reading: "", meaning: "", example: "" }),
    ).toEqual({ description: "명사 · する를 붙여 동사로 쓴다" });
  });
});
