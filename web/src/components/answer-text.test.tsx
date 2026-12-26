import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AnswerText } from "./answer-text";

/** 냐키 AI 답 — 마크다운 기호(** · - · #)가 글자로 보이지 않는다. */
describe("AnswerText", () => {
  const show = (text: string) =>
    render(<p>{<AnswerText text={text} />}</p>).container.querySelector("p")!;

  it("**굵게**는 굵은 글씨로, 기호는 빼고", () => {
    const p = show("실제 발음은 **와카라세테**다냥.");
    expect(p.textContent).toBe("실제 발음은 와카라세테다냥.");
    expect(p.querySelector("b")?.textContent).toBe("와카라세테");
  });

  it("줄 맨 앞 - 목록은 · 점, 줄바꿈은 그대로", () => {
    const p = show("뜻은 이렇다냥.\n- **わかる**의 사역형\n- て형");
    expect(p.textContent).toBe("뜻은 이렇다냥.\n· わかる의 사역형\n· て형");
    expect(p.querySelector("b")?.textContent).toBe("わかる");
  });

  it("# 제목은 굵은 줄로", () => {
    const p = show("## 정리\n끝이다냥.");
    expect(p.textContent).toBe("정리\n끝이다냥.");
    expect(p.querySelector("b")?.textContent).toBe("정리");
  });

  it("아직 닫히지 않은 **는 글자로 둔다(받는 중)", () => {
    expect(show("발음은 **와카").textContent).toBe("발음은 **와카");
  });
});
