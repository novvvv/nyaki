/**
 * 다른 화면(냐키 채팅에서 글자를 끌어 고른 것)에서 단어 추가 폼으로 넘기는 초안.
 *
 * 주소에 싣지 않고 sessionStorage에 둔다 — 문장이 길 수 있고, 뒤로 가기로
 * 돌아왔을 때 같은 초안이 다시 채워지면 안 된다. 폼이 열리며 읽고 바로 지운다.
 * 마지막으로 단어를 넣은 단어장은 localStorage에 남겨 다음 초안의 행선지로 쓴다.
 * 모두 브라우저 편의값이라 저장이 막혀도(사생활 보호 모드) 조용히 넘어간다.
 */

export interface WordDraft {
  term: string;
  example: string;
  exampleMeaning: string;
  /** 폼이 열리면 바로 'AI로 채우기'를 한 번 누른다(티켓 한 장). */
  ai: boolean;
}

const DRAFT_KEY = "nyaki.word.draft";
const LAST_BOOK_KEY = "nyaki.word.lastBook";

export function saveWordDraft(draft: WordDraft) {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // 못 남기면 빈 폼이 열린다.
  }
}

/** 남은 초안. 지우지 않는다 — 지우는 건 clearWordDraft(폼이 열린 뒤). */
export function peekWordDraft(): WordDraft | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<WordDraft>;
    return {
      term: typeof value.term === "string" ? value.term : "",
      example: typeof value.example === "string" ? value.example : "",
      exampleMeaning:
        typeof value.exampleMeaning === "string" ? value.exampleMeaning : "",
      ai: value.ai === true,
    };
  } catch {
    return null;
  }
}

export function clearWordDraft() {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // 지우지 못해도 다음 초안이 덮어쓴다.
  }
}

export function loadLastBook(): string | null {
  try {
    return window.localStorage.getItem(LAST_BOOK_KEY);
  } catch {
    return null;
  }
}

export function saveLastBook(bookId: string) {
  try {
    window.localStorage.setItem(LAST_BOOK_KEY, bookId);
  } catch {
    // 기억 못 하면 다음엔 첫 단어장으로 간다.
  }
}
