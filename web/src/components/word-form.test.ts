import { describe, expect, it } from "vitest";

import type { WordInput } from "@/lib/types";

import { aiChanges, aiRefill } from "./word-form";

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

describe("aiRefill", () => {
  const BUTABAKO = {
    reading: "ぶたばこ",
    meaning: "유치장",
    explanation: "명사 · 속된 말",
    example: "一生豚箱にぶち込んでやる。",
    exampleMeaning: "평생 감방에 처넣어 주마.",
  };

  it("처음 채울 때는 aiChanges와 같고, 쓴 칸을 기억한다", () => {
    const { changes, wrote } = aiRefill(form({}), FILL, {});
    expect(changes).toEqual(aiChanges(form({}), FILL));
    expect(wrote.meaning).toEqual({ value: "탈출", base: "" });
  });

  it("단어를 바꾸고 다시 채우면 지난 AI 값은 새 값으로 바뀐다", () => {
    const first = aiRefill(form({}), FILL, {});
    const filled = form({ ...first.changes, term: "豚箱" });
    const { changes } = aiRefill(filled, BUTABAKO, first.wrote);
    expect(changes).toMatchObject({
      pronunciation: "ぶたばこ",
      meaning: "유치장",
      description: "명사 · 속된 말",
      example: "一生豚箱にぶち込んでやる。",
      exampleMeaning: "평생 감방에 처넣어 주마.",
    });
  });

  it("AI가 쓴 뒤 내가 고친 칸은 다시 채워도 그대로 둔다", () => {
    const first = aiRefill(form({}), FILL, {});
    const edited = form({ ...first.changes, term: "豚箱", meaning: "감방" });
    const { changes } = aiRefill(edited, BUTABAKO, first.wrote);
    expect(changes.meaning).toBeUndefined();
  });

  it("이번에 AI가 비워 준 칸은 지난 AI 값 대신 내 값(빈 칸)으로 돌아간다", () => {
    const first = aiRefill(form({}), FILL, {});
    const filled = form({ ...first.changes, term: "豚箱" });
    const { changes, wrote } = aiRefill(
      filled,
      { ...BUTABAKO, reading: "" },
      first.wrote,
    );
    expect(changes.pronunciation).toBe("");
    expect(wrote.pronunciation).toBeUndefined();
  });
});
