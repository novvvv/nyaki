"use client";

import { Node, type Editor } from "@tiptap/core";
import { Highlight } from "@tiptap/extension-highlight";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";

import { FieldLabel } from "@/components/ui";
import { docToMarkup, inlineMarkupToDoc } from "@/lib/cloze-doc";
import { cn } from "@/lib/utils";

/** 한 줄 칸의 문서 — 문단 하나만 담는다. 줄을 나눌 자리가 없다. */
const OneLine = Node.create({
  name: "doc",
  topNode: true,
  content: "paragraph",
});

/** 형광펜 아이콘(선 두께 2, 24 칸 기준). */
function HighlighterIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-3.5"
    >
      <path d="m9 11-6 6v3h9l3-3" />
      <path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
    </svg>
  );
}

const TOOLS = [
  {
    kind: "bold",
    label: "굵게",
    shortcut: "⌘B",
    run: (editor: Editor) => editor.chain().focus().toggleBold().run(),
    content: <span className="font-bold">B</span>,
  },
  {
    kind: "underline",
    label: "밑줄",
    shortcut: "⌘U",
    run: (editor: Editor) => editor.chain().focus().toggleUnderline().run(),
    content: (
      <span className="underline decoration-1 underline-offset-[3px]">U</span>
    ),
  },
  {
    kind: "highlight",
    label: "형광",
    shortcut: "⌘⇧H",
    run: (editor: Editor) => editor.chain().focus().toggleHighlight().run(),
    content: <HighlighterIcon />,
  },
] as const;

type ToolKind = (typeof TOOLS)[number]["kind"];

/** 서식 말풍선 — 어디에 띄우고, 고른 글자에 무엇이 걸려 있는지. */
interface Bubble {
  left: number;
  top: number;
  active: Record<ToolKind, boolean>;
}

/**
 * 고른 글자 바로 위, 칸 상자(box) 기준 좌표. 한 줄 안이면 고른 글자의 가운데,
 * 여러 줄에 걸치면 고른 곳의 시작점 위다. 상자 밖으로 삐져나가지 않게 양끝을 막는다.
 */
function bubbleAt(editor: Editor, box: HTMLElement) {
  const rect = box.getBoundingClientRect();
  try {
    const { from, to } = editor.state.selection;
    const start = editor.view.coordsAtPos(from);
    const end = editor.view.coordsAtPos(to);
    const center =
      Math.abs(start.top - end.top) < 4
        ? (start.left + end.left) / 2
        : start.left;
    const half = 56;
    return {
      left: Math.min(
        Math.max(center - rect.left, half),
        Math.max(rect.width - half, half),
      ),
      top: start.top - rect.top - 6,
    };
  } catch {
    // 화면 배치를 못 재는 환경(테스트의 jsdom) — 칸 위 가운데.
    return { left: rect.width / 2, top: 0 };
  }
}

/**
 * 서식을 넣을 수 있는 단어 칸 — 굵게 · 형광 · 밑줄이 칸 안에서 보이는 그대로 걸린다.
 *
 * 저장 값은 빈칸 노트와 같은 원문 문자열(`**굵게**` · `==형광==` · `++밑줄++`)이다.
 * 서버는 글자로만 저장하고, 테스트 · 연습 화면이 같은 파서(parseInline)로 그린다.
 *
 * - 한 줄 칸(단어 · 의미 · 발음)은 예전 입력칸처럼 Enter가 저장이다. 일본어 ·
 *   한글을 변환하는 중의 Enter는 저장하지 않는다. 붙여 넣은 줄바꿈은 공백이 된다.
 * - 서식 버튼은 평소에 없다. 글자를 끌어 고르면 그 위에 작은 말풍선(B · U · 형광)이
 *   뜬다 — 칸 여섯 개에 버튼이 늘 떠 있으면 어지럽다. 키보드는 단축키
 *   (⌘B · ⌘U · ⌘⇧H)로 쓰고, 말풍선 버튼은 Tab 순서에서 뺐다.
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
  const boxRef = useRef<HTMLDivElement>(null);
  const [bubble, setBubble] = useState<Bubble | null>(null);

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

  // 글자를 고르면 말풍선을 띄우고, 고른 곳이 없거나 칸을 떠나면 내린다.
  // 서식을 걸 때도 다시 재서 지금 걸린 서식을 표시한다(transaction).
  useEffect(() => {
    if (!editor) return;
    let focused = editor.isFocused;
    const place = () => {
      const box = boxRef.current;
      if (!focused || editor.state.selection.empty || !box) {
        setBubble(null);
        return;
      }
      setBubble({
        ...bubbleAt(editor, box),
        active: {
          bold: editor.isActive("bold"),
          underline: editor.isActive("underline"),
          highlight: editor.isActive("highlight"),
        },
      });
    };
    const onFocus = () => {
      focused = true;
      place();
    };
    const onBlur = () => {
      focused = false;
      setBubble(null);
    };
    editor.on("transaction", place);
    editor.on("focus", onFocus);
    editor.on("blur", onBlur);
    return () => {
      editor.off("transaction", place);
      editor.off("focus", onFocus);
      editor.off("blur", onBlur);
    };
  }, [editor]);

  return (
    <div ref={boxRef} className="relative">
      <FieldLabel>{label}</FieldLabel>
      {bubble ? (
        <div
          role="toolbar"
          aria-label={`${label} 서식`}
          style={{ left: bubble.left, top: bubble.top }}
          className="absolute z-20 flex -translate-x-1/2 -translate-y-full items-center gap-0.5 rounded-full bg-ink p-1 font-sans text-[13px] leading-none text-cream"
        >
          {TOOLS.map((tool) => (
            <button
              key={tool.kind}
              type="button"
              tabIndex={-1}
              aria-label={`${tool.label} (${tool.shortcut})`}
              aria-pressed={bubble.active[tool.kind]}
              title={`${tool.label} (${tool.shortcut})`}
              className={cn(
                "flex h-7 min-w-7 items-center justify-center rounded-full px-2 transition-colors hover:bg-cream/15",
                bubble.active[tool.kind] && "bg-cream/25",
              )}
              // 누르는 순간 칸에서 초점이 빠지지 않게 — 고른 글자가 그대로 남는다.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (editor) tool.run(editor);
              }}
            >
              {tool.content}
            </button>
          ))}
        </div>
      ) : null}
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
