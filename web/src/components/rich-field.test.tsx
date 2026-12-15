import type { Editor } from "@tiptap/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { RichField } from "./rich-field";

/**
 * 서식 넣는 단어 칸 — 칸 안에서는 서식이 보이고, 올리는 값은 원문(`++밑줄++`)이다.
 *
 * 한글 · 일본어 조합 입력은 jsdom이 흉내 내지 못한다. 변환 중의 Enter는
 * isComposing · keyCode 229로만 확인한다. 변환 규칙 자체는 lib/cloze-doc.test.ts가 본다.
 */

async function setup(
  value: string,
  options: { multiline?: boolean; onSubmit?: () => void } = {},
) {
  const onChange = vi.fn();
  const view = render(
    <form
      onSubmit={(event) => {
        event.preventDefault();
        options.onSubmit?.();
      }}
    >
      <RichField
        label="단어"
        value={value}
        onChange={onChange}
        multiline={options.multiline}
      />
    </form>,
  );
  const root = await waitFor(() => {
    const found = view.container.querySelector<HTMLElement>(".rich-field");
    expect(found).not.toBeNull();
    return found!;
  });
  // TipTap은 편집기를 화면 요소에 달아 둔다.
  const editor = (root as unknown as { editor: Editor }).editor;
  return { onChange, root, editor, view };
}

function select(editor: Editor, text: string) {
  let from = -1;
  editor.state.doc.descendants((node, pos) => {
    if (from >= 0 || !node.isText) return;
    const index = node.text!.indexOf(text);
    if (index >= 0) from = pos + index;
  });
  if (from < 0) throw new Error(`${text}를 찾지 못했다`);
  act(() => {
    editor.commands.setTextSelection({ from, to: from + text.length });
  });
}

describe("서식 넣는 단어 칸", () => {
  it("원문을 서식으로 그린다 — 기호는 보이지 않는다", async () => {
    const { root, onChange } = await setup("生成の++負荷++が**かかり**ません");

    expect(root.textContent).toBe("生成の負荷がかかりません");
    expect(root.querySelector("u")?.textContent).toBe("負荷");
    expect(root.querySelector("strong")?.textContent).toBe("かかり");
    // 열기만 해서는 값을 바꾸지 않는다 — 저장 버튼 상태가 흔들리지 않게.
    expect(onChange).not.toHaveBeenCalled();
  });

  it("빈칸 · 표 기호는 글자 그대로 보인다", async () => {
    const { root } = await setup("{{c1::답}} | 가 |");
    expect(root.textContent).toBe("{{c1::답}} | 가 |");
  });

  it("글자를 고르고 밑줄 버튼을 누르면 원문이 ++ ++로 감싸진다", async () => {
    const { editor, onChange } = await setup("生成の負荷が");

    select(editor, "負荷");
    fireEvent.click(screen.getByRole("button", { name: "밑줄 (⌘U)" }));

    expect(onChange).toHaveBeenLastCalledWith("生成の++負荷++が");
  });

  it("굵게 · 형광도 같은 식으로 걸린다", async () => {
    const { editor, onChange } = await setup("가 나");

    select(editor, "가");
    fireEvent.click(screen.getByRole("button", { name: "굵게 (⌘B)" }));
    select(editor, "나");
    fireEvent.click(screen.getByRole("button", { name: "형광 (⌘⇧H)" }));

    expect(onChange).toHaveBeenLastCalledWith("**가** ==나==");
  });

  it("한 줄 칸은 Enter로 저장한다 — 변환 중의 Enter는 빼고", async () => {
    const onSubmit = vi.fn();
    const { root } = await setup("cat", { onSubmit });

    fireEvent.keyDown(root, { key: "Enter", isComposing: true });
    fireEvent.keyDown(root, { key: "Enter", keyCode: 229 });
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.keyDown(root, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("여러 줄 칸은 Enter로 저장하지 않는다", async () => {
    const onSubmit = vi.fn();
    const { root } = await setup("예문", { multiline: true, onSubmit });

    fireEvent.keyDown(root, { key: "Enter" });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("바깥에서 값이 바뀌면 다시 그리고, 그걸 다시 올리지는 않는다", async () => {
    const { view, onChange, root } = await setup("처음");

    view.rerender(
      <form>
        <RichField label="단어" value="**고침**" onChange={onChange} />
      </form>,
    );

    await waitFor(() => expect(root.textContent).toBe("고침"));
    expect(onChange).not.toHaveBeenCalled();
  });
});
