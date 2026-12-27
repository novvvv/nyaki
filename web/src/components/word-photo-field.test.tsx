import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Features } from "@/lib/api-client";

/**
 * 단어 입력 화면의 사진 칸 — 무료 100장 · Pro 무제한.
 *
 * 기능을 아직 모르는 동안 · 사진 저장소가 꺼진 서버에서는 아무것도 안 보인다.
 * 무료는 남은 장수를 보고, 다 쓰면 사진이 없는 카드에는 못 넣는다(사진이 있는
 * 카드는 바꿀 수 있다). 허용 안 된 파일을 고르면 올리기 전에 막는다.
 */

const NO_AI = {
  plan: "free",
  aiChat: false,
  aiTickets: { limit: 0, left: 0, monthly: 0, resetsAt: null },
} satisfies Partial<Features>;

let features: Features | null = null;
vi.mock("@/lib/features", () => ({ useFeatures: () => features }));

import { WordPhotoField } from "./word-photo-field";

describe("WordPhotoField", () => {
  beforeEach(() => {
    features = null;
  });

  it("기능을 모르는 동안에는 아무것도 안 보인다", () => {
    const { container } = render(
      <WordPhotoField change={null} onChange={() => {}} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("사진 저장소가 꺼진 서버면 칸을 숨긴다", () => {
    features = { cardPhotos: false, photoLimit: 0, photosUsed: 0, ...NO_AI };
    const { container } = render(
      <WordPhotoField change={null} onChange={() => {}} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("무료 계정은 사진 넣기 버튼과 남은 장수를 본다", () => {
    features = { cardPhotos: true, photoLimit: 100, photosUsed: 37, ...NO_AI };
    render(<WordPhotoField change={null} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "사진 넣기" })).toBeEnabled();
    expect(screen.getByText(/무료 사진 37 \/ 100장/)).toBeInTheDocument();
  });

  it("Pro는 장수를 보지 않는다", () => {
    features = {
      cardPhotos: true,
      photoLimit: null,
      photosUsed: 3000,
      ...NO_AI,
    };
    render(<WordPhotoField change={null} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "사진 넣기" })).toBeEnabled();
    expect(screen.queryByText(/무료 사진/)).toBeNull();
  });

  it("무료 한도를 다 쓰면 사진이 없는 카드에는 못 넣고 요금제를 안내한다", () => {
    features = { cardPhotos: true, photoLimit: 100, photosUsed: 100, ...NO_AI };
    render(<WordPhotoField change={null} onChange={() => {}} />);
    expect(
      screen.getByText("무료로 넣을 수 있는 사진 100장을 다 썼어요"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "사진 넣기" })).toBeNull();
    expect(screen.getByRole("link", { name: "요금제 보기" })).toHaveAttribute(
      "href",
      "/pricing",
    );
  });

  it("다 썼어도 사진이 있는 카드는 바꿀 수 있다", () => {
    features = { cardPhotos: true, photoLimit: 100, photosUsed: 100, ...NO_AI };
    render(
      <WordPhotoField
        savedUrl="https://r2.test/get/a.webp"
        change={null}
        onChange={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: "사진 바꾸기" })).toBeEnabled();
  });

  it("붙은 사진이 있으면 바꾸기 · 빼기를 본다", () => {
    features = { cardPhotos: true, photoLimit: null, photosUsed: 0, ...NO_AI };
    render(
      <WordPhotoField
        savedUrl="https://r2.test/get/a.webp"
        change={null}
        onChange={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: "사진 바꾸기" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "사진 빼기" })).toBeEnabled();
  });

  it("뺀다고 하면 저장할 때 뺄 것으로 표시한다", async () => {
    features = { cardPhotos: true, photoLimit: null, photosUsed: 0, ...NO_AI };
    const onChange = vi.fn();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(
      <WordPhotoField
        savedUrl="https://r2.test/get/a.webp"
        change={null}
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "사진 빼기" }));
    expect(onChange).toHaveBeenCalledWith({ kind: "remove" });
  });

  it("허용 안 된 파일은 올리기 전에 막는다", async () => {
    features = { cardPhotos: true, photoLimit: null, photosUsed: 0, ...NO_AI };
    const onChange = vi.fn();
    const { container } = render(
      <WordPhotoField change={null} onChange={onChange} />,
    );
    const input = container.querySelector(
      "input[type=file]",
    ) as HTMLInputElement;
    await userEvent.upload(
      input,
      new File(["gif"], "cat.gif", { type: "image/gif" }),
      { applyAccept: false },
    );
    expect(
      await screen.findByText("JPG, PNG, WebP 사진만 넣을 수 있어요."),
    ).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});
