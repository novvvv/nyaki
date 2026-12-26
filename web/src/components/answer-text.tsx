import { Fragment, type ReactNode } from "react";

/**
 * 냐키 AI 답 — 마크다운 기호를 글자로 두지 않는다. **굵게** → 굵은 글씨, 줄 맨 앞 "- " · "* " · "• " →
 * "·" 점, "#" 제목 → 굵은 줄. 줄바꿈은 글자 그대로 둬서(부모가 whitespace-pre-wrap) 끌어 고른
 * 문장 찾기가 그대로 된다. 아직 닫히지 않은 **(받는 중)는 닫힐 때까지 글자로 보인다.
 * 맥 앱(desktop/renderer/renderer.js answerNodes)과 같은 규칙이다.
 */
export function AnswerText({ text }: { text: string }) {
  return text.split("\n").map((line, index) => (
    <Fragment key={index}>
      {index > 0 ? "\n" : null}
      {answerLine(line)}
    </Fragment>
  ));
}

function answerLine(line: string): ReactNode {
  const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
  if (heading)
    return <b className="font-bold">{heading[1].replace(/\*\*/g, "")}</b>;
  const bullet = /^(\s*)[-*•]\s+(.*)$/.exec(line);
  const parts = boldParts(bullet ? bullet[2] : line);
  if (!bullet) return parts;
  return (
    <>
      {bullet[1]}
      <span className="font-bold text-ink/45">·</span> {parts}
    </>
  );
}

function boldParts(text: string): ReactNode[] {
  return text.split(/\*\*(.+?)\*\*/g).map((part, index) =>
    index % 2 === 1 ? (
      <b key={index} className="font-bold">
        {part}
      </b>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}
