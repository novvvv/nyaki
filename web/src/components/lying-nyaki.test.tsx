import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  HAPPY_REACTIONS,
  LyingNyaki,
  pickReaction,
  type Reaction,
  REACTION_MS,
  SHEEPISH_REACTIONS,
  useNyakiReaction,
} from "@/components/lying-nyaki";

/**
 * 테스트 화면의 엎드린 냐키.
 * 지키는 것: 외움이면 기쁜 반응, 모름이면 머쓱한 반응을 고르고, 같은 반응이 연달아
 * 나오지 않으며, 1.4초 뒤에는 다시 엎드린다(반응 이름이 빠진다).
 */

describe("pickReaction", () => {
  it("외움은 기쁜 반응, 모름은 머쓱한 반응 중에서 고른다", () => {
    for (const r of [0, 0.3, 0.6, 0.99]) {
      expect(HAPPY_REACTIONS).toContain(pickReaction("good", null, () => r));
      expect(SHEEPISH_REACTIONS).toContain(
        pickReaction("again", null, () => r),
      );
    }
  });

  it("방금 나온 반응은 다시 고르지 않는다", () => {
    for (const last of [...HAPPY_REACTIONS, ...SHEEPISH_REACTIONS]) {
      for (const r of [0, 0.25, 0.5, 0.75, 0.999]) {
        expect(pickReaction("good", last, () => r)).not.toBe(last);
        expect(pickReaction("again", last, () => r)).not.toBe(last);
      }
    }
    // 모름은 두 가지뿐이라 번갈아 나온다.
    expect(pickReaction("again", "sweat")).toBe("puzzled");
    expect(pickReaction("again", "puzzled")).toBe("sweat");
  });
});

function Harness() {
  const { play, react } = useNyakiReaction();
  return (
    <>
      <button type="button" onClick={() => react("good")}>
        외움
      </button>
      <button type="button" onClick={() => react("again")}>
        모름
      </button>
      <LyingNyaki play={play} />
    </>
  );
}

describe("LyingNyaki", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("채점하면 반응하고, 1.4초 뒤 다시 엎드린다", () => {
    vi.useFakeTimers();
    const { container, getByText } = render(<Harness />);
    const cat = () => container.querySelector("svg.ln");
    expect(cat()).toHaveAttribute("aria-hidden", "true");
    expect(cat()).not.toHaveAttribute("data-react");

    fireEvent.click(getByText("외움"));
    const first = cat()?.getAttribute("data-react") as Reaction;
    expect(HAPPY_REACTIONS).toContain(first);

    fireEvent.click(getByText("외움"));
    const second = cat()?.getAttribute("data-react");
    expect(HAPPY_REACTIONS).toContain(second);
    expect(second).not.toBe(first);

    act(() => {
      vi.advanceTimersByTime(REACTION_MS);
    });
    expect(cat()).not.toHaveAttribute("data-react");

    fireEvent.click(getByText("모름"));
    expect(SHEEPISH_REACTIONS).toContain(cat()?.getAttribute("data-react"));
  });
});
