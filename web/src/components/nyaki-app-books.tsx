"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { Marked } from "@/components/marked";
import { AppSheet } from "@/components/nyaki-app-sheets";
import { fetchDueCounts } from "@/lib/api-client";
import { parseInline } from "@/lib/cloze";
import { useVocab } from "@/lib/vocab-store";

/**
 * 휴대폰 냐키(/app)의 단어장 시트 — 입력칸 단추 줄의 [단어장]으로 연다(맥 냐키와 같다).
 *
 * 목록: 단어장마다 이름 · 단어 수 · 오늘 복습할 수 · 외운 비율(서버가 센 값). 누르면 그 단어장의 단어
 * (단어 · 읽기 · 뜻, 찾기)와 '이 단어장 복습하기' · '단어 추가'. 고치기 · 지우기는 웹 단어장 화면에서.
 */

function plain(text: string | undefined): string {
  return parseInline(text ?? "")
    .map((token) => token.text)
    .join("");
}

export function BooksSheet({
  onClose,
  onReview,
  onAddWord,
}: {
  onClose: () => void;
  /** 이 단어장만 복습한다 */
  onReview: (bookId: string) => void;
  /** 이 단어장에 단어를 넣는다 */
  onAddWord: (bookId: string) => void;
}) {
  const { getToken } = useAuth();
  const { wordBooks, summaries, loading } = useVocab();
  const [due, setDue] = useState<Record<string, number> | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  // 단어장마다 지금 복습할 수 — 서버가 센다(하루 한도까지 같은 기준).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const counts = await fetchDueCounts(token);
        if (!cancelled) setDue(counts.byBook);
      } catch {
        // 숫자 하나가 빠질 뿐이다.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken]);

  const book = openId
    ? wordBooks.find((item) => item.id === openId)
    : undefined;

  const words = useMemo(() => {
    if (!book) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return book.words;
    return book.words.filter((word) =>
      [word.term, word.pronunciation, word.meaning].some((text) =>
        plain(text).toLowerCase().includes(needle),
      ),
    );
  }, [book, query]);

  if (book) {
    const summary = summaries[book.id];
    return (
      <AppSheet
        title={book.title}
        onClose={() => {
          setOpenId(null);
          setQuery("");
        }}
      >
        <div className="nyk-books">
          <div className="nyk-book-actions">
            <button
              type="button"
              className="primary"
              disabled={(due?.[book.id] ?? 0) === 0 && due !== null}
              onClick={() => onReview(book.id)}
            >
              이 단어장 복습하기
              {due ? ` · ${due[book.id] ?? 0}` : ""}
            </button>
            <button type="button" onClick={() => onAddWord(book.id)}>
              단어 추가
            </button>
          </div>
          <p className="nyk-book-meta">
            {summary?.itemCount ?? book.words.length}개 · 외운 비율{" "}
            {summary?.masteryRate ?? 0}%
          </p>
          <input
            type="search"
            className="nyk-book-search"
            placeholder="단어 · 읽기 · 뜻으로 찾기"
            aria-label="단어 찾기"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {words.length === 0 ? (
            <p className="nyk-review-note">
              {book.words.length === 0
                ? "아직 단어가 없다냥. 단어 추가로 넣어 달라냥."
                : "찾는 단어가 없다냥."}
            </p>
          ) : (
            <ul className="nyk-book-words">
              {words.map((word) => (
                <li key={word.id}>
                  <span className="nyk-book-term">
                    <Marked text={word.term} />
                    {word.pronunciation ? (
                      <small>
                        <Marked text={word.pronunciation} />
                      </small>
                    ) : null}
                  </span>
                  <span className="nyk-book-meaning">
                    <Marked text={word.meaning} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link className="nyk-book-web" href={`/word-books/${book.id}`}>
            웹 단어장에서 고치기 →
          </Link>
        </div>
      </AppSheet>
    );
  }

  return (
    <AppSheet title="단어장" onClose={onClose}>
      <div className="nyk-books">
        {loading && wordBooks.length === 0 ? (
          <p className="nyk-review-note">단어장을 가져오는 중이다냥…</p>
        ) : wordBooks.length === 0 ? (
          <>
            <p className="nyk-review-note">단어장이 아직 없다냥.</p>
            <Link className="nyk-book-web" href="/word-books">
              웹에서 단어장 만들기 →
            </Link>
          </>
        ) : (
          <ul className="nyk-book-list">
            {wordBooks.map((item) => {
              const summary = summaries[item.id];
              const count = due?.[item.id] ?? 0;
              return (
                <li key={item.id}>
                  <button type="button" onClick={() => setOpenId(item.id)}>
                    <span className="nyk-book-title">{item.title}</span>
                    <span className="nyk-book-count">
                      {summary?.itemCount ?? item.words.length}단어
                    </span>
                    <span className="nyk-book-line">
                      <span className={count > 0 ? "due on" : "due"}>
                        복습 {due ? count : "–"}
                      </span>
                      <span>외움 {summary?.masteryRate ?? 0}%</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AppSheet>
  );
}
