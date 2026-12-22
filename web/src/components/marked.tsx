import { parseInline } from "@/lib/cloze";
import { cn } from "@/lib/utils";

/**
 * 굵게 · 형광 · 밑줄 기호(`**` · `==` · `++`)를 풀어 그린다.
 *
 * 빈칸 노트의 조각과 단어 칸(단어 · 의미 · 발음 · 예문 · 예문 뜻)이 같이 쓴다.
 * 기호가 없으면 글자 그대로다. 안 풀면 화면에 기호가 그대로 보인다.
 */
export function Marked({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((token, index) => (
        <span
          key={index}
          className={cn(
            token.bold && "font-semibold",
            token.highlight && "marked-highlight",
            token.underline && "underline decoration-1 underline-offset-[3px]",
          )}
        >
          {token.text}
        </span>
      ))}
    </>
  );
}
