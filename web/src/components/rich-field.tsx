"use client";

import { Node, type Editor } from "@tiptap/core";
import { Highlight } from "@tiptap/extension-highlight";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { useEffect, useRef } from "react";

import { FieldLabel, SubtleButton } from "@/components/ui";
import { docToMarkup, inlineMarkupToDoc } from "@/lib/cloze-doc";
import { cn } from "@/lib/utils";

/** 한 줄 칸의 문서 — 문단 하나만 담는다. 줄을 나눌 자리가 없다. */
const OneLine = Node.create({
  name: "doc",
  topNode: true,
  content: "paragraph",
});

const TOOLS = [
  {
    kind: "bold",
    run: (editor: Editor) => editor.chain().focus().toggleBold().run(),
    label: "굵게",
    shortcut: "⌘B",
    className: "font-semibold",
    content: "굵게",
  },
  {
    kind: "highlight",
    run: (editor: Editor) => editor.chain().focus().toggleHighlight().run(),
    label: "형광",
    shortcut: "⌘⇧H",
    className: "",
    content: <span className="bg-highlight px-0.5">형광</span>,
  },
  {
    kind: "underline",
    run: (editor: Editor) => editor.chain().focus().toggleUnderline().run(),
    label: "밑줄",
    shortcut: "⌘U",
    className: "",
    content: (
      <span className="underline decoration-1 underline-offset-[3px]">
        밑줄
      </span>
    ),
  },
] as const;

/**
 * 서식을 넣을 수 있는 단어 칸 — 굵게 · 형광 · 밑줄이 칸 안에서 보이는 그대로 걸린다.
 *
 * 저장 값은 빈칸 노트와 같은 원문 문자열(`**굵게**` · `==형광==` · `++밑줄++`)이다.
 * 서버는 글자로만 저장하고, 테스트 · 연습 화면이 같은 파서(parseInline)로 그린다.
 *
 * - 한 줄 칸(단어 · 의미 · 발음)은 예전 입력칸처럼 Enter가 저장이다. 일본어 ·
 *   한글을 변환하는 중의 Enter는 저장하지 않는다. 붙여 넣은 줄바꿈은 공백이 된다.
 * - 서식 버튼은 칸에 초점이 있을 때만 보인다 — 칸 여섯 개에 버튼이 늘 떠 있으면
 *   어지럽다. 버튼은 Tab 순서에서 뺐다(키보드는 단축키로).
 * - 글자 수 한도는 입력 중에 막지 않는다. 저장할 때 폼이 원문 길이(기호 포함)로 본다.
 */
export function RichField({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
  autoFocus = false,
  error,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  /** 여러 줄 칸(설명 · 예문). 아니면 한 줄 칸이다. */
  multiline?: boolean;
  autoFocus?: boolean;
  error?: string;
}) {
  const emitted = useRef(value);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        blockquote: false,
        bulletList: false,
        code: false,
        codeBlock: false,
        heading: false,
        horizontalRule: false,
        italic: false,
        link: false,
        listItem: false,
        listKeymap: false,
        orderedList: false,
        strike: false,
        trailingNode: false,
        ...(multiline ? {} : { document: false, hardBreak: false }),
      }),
      ...(multiline ? [] : [OneLine]),
      Highlight,
      Placeholder.configure({ placeholder: placeholder ?? "" }),
    ],
    content: inlineMarkupToDoc(value),
    // 서버에서 그리지 않는다 — 그리면 하이드레이션이 어긋난다.
    immediatelyRender: false,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: {
        class: "rich-field",
        role: "textbox",
        "aria-label": label,
        "aria-multiline": multiline ? "true" : "false",
      },
      handleKeyDown: (view, event) => {
        if (multiline || event.key !== "Enter") return false;
        // 변환 중의 Enter — Safari는 조합이 끝난 뒤에 keyCode 229로 한 번 더 보낸다.
        if (event.isComposing || event.keyCode === 229 || view.composing) {
          return false;
        }
        event.preventDefault();
        view.dom.closest("form")?.requestSubmit();
        return true;
      },
      transformPastedText: (text) =>
        multiline ? text : text.replace(/\s*\n\s*/g, " "),
    },
    onUpdate: ({ editor: current }) => {
      const next = docToMarkup(current.getJSON());
      if (next === emitted.current) return;
      emitted.current = next;
      onChange(next);
    },
  });

  // 바깥에서 값이 바뀌면 다시 그린다. 자기가 올린 값은 다시 그리지 않는다 — 커서가 튄다.
  useEffect(() => {
    if (!editor || value === emitted.current) return;
    emitted.current = value;
    editor.commands.setContent(inlineMarkupToDoc(value), { emitUpdate: false });
  }, [editor, value]);

  return (
    <div className="group/rich relative">
      <FieldLabel>{label}</FieldLabel>
      <div className="absolute -top-1 right-0 flex gap-1 opacity-0 transition-opacity group-focus-within/rich:opacity-100">
        {TOOLS.map((tool) => (
          <SubtleButton
            key={tool.kind}
            tabIndex={-1}
            aria-label={`${tool.label} (${tool.shortcut})`}
            title={`${tool.label} (${tool.shortcut})`}
            className={cn("px-2 py-0.5 text-[11px]", tool.className)}
            // 누르는 순간 칸에서 초점이 빠지지 않게 — 고른 글자가 그대로 남는다.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (editor) tool.run(editor);
            }}
          >
            {tool.content}
          </SubtleButton>
        ))}
      </div>
      <div
        className={cn(
          "ui-input w-full cursor-text rounded-lg border border-taupe/45 bg-cream px-3 py-2 text-sm text-ink transition focus-within:border-ink/25 focus-within:ring-2 focus-within:ring-taupe/35",
          multiline && "min-h-[4.875rem]",
        )}
        // 칸의 빈 곳(여백)을 눌러도 글 끝에 커서가 오게.
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            event.preventDefault();
            editor?.commands.focus("end");
          }
        }}
      >
        <EditorContent editor={editor} />
      </div>
      {error ? <p className="mt-1 text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
