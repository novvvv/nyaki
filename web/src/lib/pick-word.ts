/**
 * 말풍선에서 끌어 고른 글자 → 단어 추가 초안.
 * 맥 앱(desktop/renderer/renderer.js의 sentenceAround)도 같은 규칙이다.
 */

/** 단어로 받을 만큼 짧은 글자만 메뉴를 띄운다(문단을 통째로 고른 건 단어가 아니다). */
export const PICK_MAX = 40;

const BOUND = /[。．！？!?\n]/;

/**
 * text의 [start, end) 자리를 품은 한 문장. 앞뒤 문장부호(。！？)나 줄바꿈에서 자르고,
 * 끝 문장부호는 문장에 넣는다.
 */
export function sentenceAround(text: string, start: number, end: number) {
  let from = Math.max(0, Math.min(start, text.length));
  let to = Math.max(from, Math.min(end, text.length));
  while (from > 0 && !BOUND.test(text[from - 1])) from -= 1;
  while (to < text.length && !BOUND.test(text[to])) to += 1;
  if (to < text.length && text[to] !== "\n") to += 1;
  return text.slice(from, to).trim();
}

/** 초안에 넣을 예문 — 고른 글자가 곧 문장 전체면 예문은 비운다. */
export function exampleFor(term: string, sentence: string) {
  return sentence === term ? "" : sentence;
}
