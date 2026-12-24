"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import { Marked } from "@/components/marked";
import { ProgressBand } from "@/components/progress-band";
import { GhostButton, PrimaryButton } from "@/components/ui";
import { useAppMode } from "@/lib/app-mode";
import { shuffled } from "@/lib/review";
import { useSiteSkin } from "@/lib/site-skin";
import type { Word } from "@/lib/types";
import { cn } from "@/lib/utils";
import { activeWords, useVocab } from "@/lib/vocab-store";

/**
 * 연습 모드 — 단어를 계속 넘겨 본다. **채점하지 않는다.**
 *
 * 서버에는 아무것도 보내지 않는다(이미 받아 둔 단어만 쓴다). 그래서 복습 주기 ·
 * 복습 기록 · 통계 어디에도 남지 않는다. 테스트 시작 화면에서 고른 단어장을
 * ?books=a,b 로 받는다. 없으면 모든 단어장이다. 빈칸 노트는 아직 빠진다.
 */

const SCREEN = "review-screen min-h-[calc(100vh-4rem)]";

const noop = () => () => {};
/** 브라우저에서 그리는 중인가. 섞기(Math.random)를 서버 렌더와 맞추려고 쓴다. */
function useMounted() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

function PracticeScreen() {
  const params = useSearchParams();
  const { wordBooks, loading: vocabLoading } = useVocab();
  const appMode = useAppMode();
  // 미니멀 스킨은 단추를 각진 먹 테두리로, 앱의 진행 띠도 가는 선으로(냐키 스킨은 옅은 알약 · 둥근 띠).
  const minimal = useSiteSkin() === "minimal";
  // 서버 렌더에서는 섞지 않는다 — 섞은 순서가 브라우저와 달라 화면이 어긋난다.
  const mounted = useMounted();
  const loading = vocabLoading || !mounted;

  const bookIds = useMemo(() => {
    const raw = params.get("books");
    return raw ? raw.split(",").filter(Boolean) : null;
  }, [params]);

  const words = useMemo(
    () =>
      wordBooks
        .filter((book) => !bookIds || bookIds.includes(book.id))
        .flatMap((book) => activeWords(book)),
    [wordBooks, bookIds],
  );

  // 처음 받았을 때 한 번 섞는다. "다시 섞기"를 누르면 round가 올라 새로 섞는다.
  const [round, setRound] = useState(0);
  const deck = useMemo<Word[]>(
    () => (mounted ? shuffled(words) : []),
    // round는 다시 섞으라는 신호로만 쓴다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [words.length, round, mounted],
  );
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const total = deck.length;
  const done = total > 0 && index >= total;
  const card = done ? undefined : deck[index];
  // PC에서 사진이 있으면 사진을 왼쪽에 크게, 글을 오른쪽에 둔다(테스트 카드와 같다).
  const sideBySide = !appMode && !!card?.photoUrl;

  const go = useCallback(
    (step: 1 | -1) => {
      setFlipped(false);
      setIndex((prev) => Math.min(Math.max(prev + step, 0), total));
    },
    [total],
  );

  function restart() {
    setRound((prev) => prev + 1);
    setIndex(0);
    setFlipped(false);
  }

  // 키보드 — ←/→ 넘기기, 스페이스 · 엔터 뒤집기.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        event.target instanceof HTMLElement &&
        event.target.closest("input, textarea")
      )
        return;
      if (event.key === "ArrowRight") go(1);
      else if (event.key === "ArrowLeft") go(-1);
      else if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        setFlipped((prev) => !prev);
      } else return;
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const head = (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h1
          className={cn(
            appMode
              ? "font-display text-[24px] leading-snug text-ink"
              : "font-serif text-4xl text-ink",
          )}
        >
          연습 모드
        </h1>
        <p
          className={cn(
            "mt-1 text-xs text-ink/45",
            !appMode && "mt-3 text-base text-ink/75",
          )}
        >
          넘겨 보기만 해요. 복습 기록과 다음 복습일에는 남지 않아요.
        </p>
      </div>
      <Link
        href="/review"
        className="web-only shrink-0 text-sm text-ink/60 underline decoration-ink/30 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
      >
        테스트로
      </Link>
    </div>
  );

  if (loading) {
    return (
      <main className={cn(SCREEN, "mx-auto w-full max-w-xl px-6 py-10")}>
        {head}
        <p className="mt-10 text-sm text-ink/40">불러오는 중…</p>
      </main>
    );
  }

  if (total === 0) {
    return (
      <main className={cn(SCREEN, "mx-auto w-full max-w-xl px-6 py-10")}>
        {head}
        <div className="mt-10 rounded-2xl border border-dashed border-taupe/60 p-6 text-center">
          <p className="text-sm text-ink/60">연습할 단어가 없어요.</p>
          <Link
            href="/word-books"
            className="mt-3 inline-block text-sm font-medium text-ink underline-offset-4 hover:underline"
          >
            단어장으로 가기
          </Link>
        </div>
      </main>
    );
  }

  // 브라우저 — 테스트 화면과 같은 모양(명조 단어 · 큰 카드 · 단축키 표시).
  // 앱 모양은 아래 그대로다.
  if (!appMode) {
    const keycap =
      "hidden min-w-6 items-center justify-center rounded-md border border-current/25 px-1.5 py-0.5 font-sans text-xs font-normal leading-none opacity-70 pointer-fine:inline-flex";
    return (
      <main
        data-nyaki-chat-off
        className={cn(
          SCREEN,
          "mx-auto flex w-full max-w-4xl flex-col px-6 py-10",
        )}
      >
        {head}

        {/* 진행 — 테스트 화면과 같은 굵은 띠와 명조 숫자. */}
        <div className="mt-8 flex flex-col gap-3">
          <span className="font-serif text-2xl tabular-nums text-ink">
            {Math.min(index + 1, total)} / {total}
          </span>
          <ProgressBand
            value={Math.min(index + 1, total)}
            total={total}
            label="연습 진행"
          />
        </div>

        {card ? (
          <button
            type="button"
            onClick={() => setFlipped((prev) => !prev)}
            className={cn(
              "my-8 flex min-h-[26rem] flex-1 cursor-pointer flex-col items-center justify-center gap-8 px-10 py-12 text-center",
              "rounded-[28px] border border-ink/10 bg-card card-lift",
              sideBySide && "md:flex-row md:gap-12",
            )}
          >
            {card.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={card.photoUrl}
                alt=""
                className={cn(
                  "max-h-56 w-auto max-w-full rounded-2xl object-contain",
                  sideBySide &&
                    "md:max-h-[26rem] md:w-[46%] md:max-w-none md:shrink-0",
                )}
              />
            ) : null}
            <div
              className={cn(
                "flex flex-col items-center gap-8",
                sideBySide && "md:min-w-0 md:flex-1",
              )}
            >
              <div className="whitespace-pre-wrap font-serif text-6xl font-bold leading-tight tracking-[-0.02em] text-ink">
                <Marked text={card.term} />
              </div>
              {flipped ? (
                <div className="flex flex-col gap-2">
                  {card.pronunciation ? (
                    <p className="text-xl text-ink/60">
                      <Marked text={card.pronunciation} />
                    </p>
                  ) : null}
                  <p className="whitespace-pre-wrap text-3xl font-medium text-ink">
                    <Marked text={card.meaning} />
                  </p>
                  {card.example || card.exampleMeaning ? (
                    <div className="mt-8 flex flex-col gap-1.5">
                      {card.example ? (
                        <p className="font-serif text-xl text-ink/75">
                          <Marked text={card.example} />
                        </p>
                      ) : null}
                      {card.exampleMeaning ? (
                        <p className="text-base text-ink/60">
                          <Marked text={card.exampleMeaning} />
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="flex items-center gap-2 text-sm text-ink/60">
                  <span>눌러서 뜻 보기</span>
                  <kbd aria-hidden className={keycap}>
                    Space
                  </kbd>
                </p>
              )}
            </div>
          </button>
        ) : (
          <div className="my-10 flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <p className="font-serif text-3xl text-ink">다 넘겨 봤어요</p>
            <p className="text-base text-ink/60">단어 {total}개</p>
          </div>
        )}

        {done ? (
          <div className="grid grid-cols-2 gap-3">
            <PrimaryButton onClick={restart} className="h-14 text-base">
              다시 섞어서 보기
            </PrimaryButton>
            <Link
              href="/review"
              className={cn(
                "inline-flex h-14 items-center justify-center rounded-full border border-ink/15 text-base font-medium text-ink transition-colors hover:border-ink/40",
                minimal &&
                  "rounded-none border-ink/80 hover:border-ink/80 hover:bg-subtle",
              )}
            >
              테스트로
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <GhostButton
              onClick={() => go(-1)}
              disabled={index === 0}
              className={cn(
                "inline-flex h-14 items-center justify-center gap-3 border border-ink/15 text-base font-medium text-ink",
                minimal && "border-ink/80",
              )}
            >
              이전
              <kbd aria-hidden className={keycap}>
                ←
              </kbd>
            </GhostButton>
            <PrimaryButton
              onClick={() => go(1)}
              className="h-14 gap-3 text-base"
            >
              다음
              <kbd aria-hidden className={keycap}>
                →
              </kbd>
            </PrimaryButton>
          </div>
        )}
      </main>
    );
  }

  return (
    <main
      className={cn(
        SCREEN,
        "mx-auto flex w-full max-w-xl flex-col px-6 py-10",
        !appMode && "md:max-w-2xl",
        appMode && "py-5",
      )}
    >
      {head}

      <div className="mt-6 flex items-center gap-3">
        <div
          className={cn(
            "h-px flex-1 bg-ink/10",
            // 미니멀은 앱에서도 가는 선 하나.
            appMode && !minimal && "h-1.5 rounded-full",
          )}
        >
          <div
            className={cn(
              "h-px bg-ink transition-[width] duration-200",
              appMode && !minimal && "h-full rounded-full",
            )}
            style={{ width: `${(Math.min(index + 1, total) / total) * 100}%` }}
          />
        </div>
        <span className="text-xs tabular-nums text-ink/60">
          {Math.min(index + 1, total)} / {total}
        </span>
      </div>

      {card ? (
        <button
          type="button"
          onClick={() => setFlipped((prev) => !prev)}
          className={cn(
            "flex flex-1 cursor-pointer flex-col items-center justify-center gap-6 text-center",
            // 테스트 카드와 같은 모양 — 앱은 여백만 조금 좁다.
            "my-6 px-8 py-10",
            "rounded-[28px] border border-ink/10 bg-card card-lift",
            appMode && "my-5 px-5 py-8",
            sideBySide && "md:flex-row md:gap-10",
          )}
        >
          {card.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={card.photoUrl}
              alt=""
              className={cn(
                "max-h-52 w-auto max-w-full rounded-2xl object-contain",
                sideBySide &&
                  "md:max-h-[26rem] md:w-[46%] md:max-w-none md:shrink-0",
              )}
            />
          ) : null}
          <div
            className={cn(
              "flex flex-col items-center gap-6",
              sideBySide && "md:min-w-0 md:flex-1",
            )}
          >
            <div className="whitespace-pre-wrap text-4xl font-semibold tracking-tight text-ink">
              <Marked text={card.term} />
            </div>
            {flipped ? (
              <div className="flex flex-col gap-2">
                {card.pronunciation ? (
                  <p className="text-lg text-ink/60">
                    <Marked text={card.pronunciation} />
                  </p>
                ) : null}
                <p className="whitespace-pre-wrap text-2xl text-ink">
                  <Marked text={card.meaning} />
                </p>
                {/* 예문은 답과 다른 묶음 — 테스트 카드와 같다. */}
                {card.example || card.exampleMeaning ? (
                  <div className="mt-6 flex flex-col gap-1">
                    {card.example ? (
                      <p className="text-lg text-ink/75">
                        <Marked text={card.example} />
                      </p>
                    ) : null}
                    {card.exampleMeaning ? (
                      <p className="text-base text-ink/60">
                        <Marked text={card.exampleMeaning} />
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-ink/60">눌러서 뜻 보기</p>
            )}
          </div>
        </button>
      ) : (
        <div className="my-10 flex flex-1 flex-col items-center justify-center gap-2 text-center">
          <p className="text-lg font-semibold text-ink">다 넘겨 봤어요</p>
          <p className="text-sm text-ink/60">단어 {total}개</p>
        </div>
      )}

      {done ? (
        <div className="grid grid-cols-2 gap-2.5">
          <PrimaryButton
            onClick={restart}
            className={cn("py-3", appMode && "py-3.5")}
          >
            다시 섞어서 보기
          </PrimaryButton>
          <Link
            href="/review"
            className={cn(
              "inline-flex items-center justify-center rounded-full border border-ink/15 py-3 text-sm font-medium text-ink transition hover:border-ink/40",
              appMode && "py-3.5",
              minimal && "rounded-none",
            )}
          >
            테스트로
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          <GhostButton
            onClick={() => go(-1)}
            disabled={index === 0}
            className={cn(
              "border border-taupe/60 py-3 text-ink",
              appMode && "rounded-full py-3.5",
            )}
          >
            ← 이전
          </GhostButton>
          <PrimaryButton
            onClick={() => go(1)}
            className={cn("py-3", appMode && "py-3.5")}
          >
            다음 →
          </PrimaryButton>
        </div>
      )}
    </main>
  );
}

export default function PracticePage() {
  // useSearchParams는 정적 프리렌더 중에 값을 알 수 없어 Suspense가 필요하다.
  return (
    <Suspense fallback={<main className={SCREEN} />}>
      <PracticeScreen />
    </Suspense>
  );
}
