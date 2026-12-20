"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { useNyakiImage, useNyakiSkin } from "@/lib/nyaki-skin";
import { useSiteSkin } from "@/lib/site-skin";
import { cn } from "@/lib/utils";

/**
 * 냐키에게 물어보기 — 오른쪽 아래에 떠 있는 대화 버튼.
 *
 * 진짜 AI가 아니다. 미리 적어 둔 질문 버튼을 보여 주고, 누르면 적어 둔 답을 한다
 * (서비스 소개 · 사용 방법 · 기록 보는 법 · 요금제와 계정). 글 입력칸이 없어서
 * 못 알아듣는 일이 없다. 답의 내용은 소개 · 요금제 · 로그인 · 설정 화면의 문구와 같다 —
 * 화면 문구가 바뀌면 여기도 같이 고친다.
 *
 * 모양은 사이트 스킨을 따르지 않고 흔한 메신저처럼 그린다(둥근 창 · 그림자 · 고딕).
 * 미니멀 스킨이 그림자 클래스와 이름 붙은 모서리(rounded-2xl 등)를 지우므로,
 * 그림자는 style로 주고 모서리는 rounded-[24px]처럼 숫자로 적는다.
 *
 * 웹에서만 뜬다(앱 모드는 web-only로 숨김). 단어 카드를 넘기는 화면(테스트 문제 ·
 * 연습 모드)은 data-nyaki-chat-off를 달아 두고, globals.css가 그때 버튼을 숨긴다.
 */

interface Reply {
  id: string;
  question: string;
  answer: string[];
  link?: { href: string; label: string };
}

interface Topic {
  id: string;
  label: string;
  /** 주제를 골랐을 때 냐키가 하는 말 */
  prompt: string;
  replies: Reply[];
}

export const TOPICS: Topic[] = [
  {
    id: "about",
    label: "서비스 소개",
    prompt: "냐키가 어떤 서비스인지 알려 드릴게요. 무엇이 궁금하세요?",
    replies: [
      {
        id: "what",
        question: "냐키는 어떤 서비스예요?",
        answer: [
          "이미지 연상과 간격 반복으로 일본어 단어를 외우는 단어장이에요.",
          "기본 단어 말고도 애니 대사, J-POP 가사, 자주 틀리는 단어까지 직접 넣어서 나만의 단어장으로 외울 수 있어요.",
        ],
      },
      {
        id: "srs",
        question: "간격 반복이 뭐예요?",
        answer: [
          "잊어버리기 직전에 다시 보여 주는 방법이에요.",
          "카드마다 '모름 / 외움'만 누르면 SM-2 알고리즘이 다음 복습일을 정해요. 잘 기억하는 카드일수록 다음 복습까지 간격이 길어져요.",
        ],
      },
      {
        id: "image",
        question: "이미지 연상은 뭐예요?",
        answer: [
          "글자 뜻만 외우면 금방 잊어버리기 쉬워요. 그림과 단어를 같이 보면 뜻보다 장면이 먼저 떠올라요.",
          "JLPT N5 · N4 그림 단어장은 유튜브 쇼츠에서 하루 한 장씩 먼저 공개하고, 모아서 단어장으로 올릴 예정이에요.",
        ],
      },
    ],
  },
  {
    id: "howto",
    label: "사용 방법",
    prompt: "어떤 것부터 알려 드릴까요?",
    replies: [
      {
        id: "book",
        question: "단어장은 어떻게 만들어요?",
        answer: [
          "단어장 화면에서 '새 단어장'을 누르세요.",
          "만든 단어장에 들어가 '단어 추가'로 단어를 넣으면 돼요. 단어장이 많아지면 폴더로 묶어 둘 수도 있어요.",
        ],
        link: { href: "/word-books", label: "단어장 가기" },
      },
      {
        id: "download",
        question: "단어를 받아 올 수도 있어요?",
        answer: [
          "다운로드 화면에 미리 만들어 둔 단어 모음이 있어요.",
          "골라서 '내 단어장에 담기'를 누르면 내 단어장으로 들어오고, 바로 복습할 수 있어요.",
        ],
        link: { href: "/downloads", label: "다운로드 가기" },
      },
      {
        id: "test",
        question: "테스트와 연습 모드는 뭐가 달라요?",
        answer: [
          "테스트는 복습할 때가 된 카드를 보여 주고, 누른 '모름 / 외움'으로 다음 복습일을 정해요.",
          "연습 모드는 넘겨 보기만 해요. 복습 기록과 다음 복습일에는 남지 않아요.",
        ],
        link: { href: "/review", label: "테스트 가기" },
      },
      {
        id: "grade",
        question: "모름 · 외움을 누르면 어떻게 돼요?",
        answer: [
          "'모름'을 누른 카드는 같은 테스트 안에서 곧 다시 나와요.",
          "'외움'을 누를수록 다음 복습까지 간격이 하루, 며칠, 몇 주처럼 길어져요. 하루에 새로 배울 단어 수는 설정에서 바꿀 수 있어요.",
        ],
        link: { href: "/my", label: "설정 가기" },
      },
    ],
  },
  {
    id: "records",
    label: "기록 보는 법",
    prompt: "기록 보는 법이에요. 무엇이 궁금하세요?",
    replies: [
      {
        id: "long",
        question: "장기 기억이 뭐예요?",
        answer: [
          "다음 복습까지 한 달 이상 남은 카드예요.",
          "여러 번 '외움'을 눌러 오래 기억하게 된 단어들이에요. 장기 기억이 늘수록 잘 잊지 않는 단어가 많아졌다는 뜻이에요.",
        ],
      },
      {
        id: "ok",
        question: "외운 카드는 뭐예요?",
        answer: [
          "다음 복습까지 하루 이상 남은 카드예요.",
          "아직 익히는 중인 카드나 복습을 너무 오래 미룬 카드는 빠져요.",
        ],
      },
      {
        id: "stats",
        question: "통계는 어디서 봐요?",
        answer: [
          "위 메뉴의 '통계'에서 볼 수 있어요.",
          "날마다 복습한 카드, 새로 넣은 단어, 단어장별 암기율을 모든 단어장을 합쳐서 보여 줘요.",
        ],
        link: { href: "/word-books/overview", label: "통계 가기" },
      },
    ],
  },
  {
    id: "account",
    label: "요금제 · 계정",
    prompt: "요금제와 계정에 대해 알려 드릴게요.",
    replies: [
      {
        id: "price",
        question: "요금제는 어떻게 돼요?",
        answer: [
          "지금은 무료 플랜으로 기본 기능을 모두 쓸 수 있어요. 단어장 · 빈칸 노트, 간격 반복 복습과 통계, 단어 다운로드까지요.",
          "카드에 사진을 넣는 Pro 플랜은 준비 중이에요. 지금은 결제할 수 없고, 가격과 구성은 정식으로 열기 전에 바뀔 수 있어요.",
        ],
        link: { href: "/pricing", label: "요금제 보기" },
      },
      {
        id: "login",
        question: "로그인은 어떻게 해요?",
        answer: [
          "Google 계정으로 로그인해요.",
          "비밀번호는 받지 않아요. Google 계정으로 본인 확인만 하고, 단어장과 복습 기록 외의 정보는 저장하지 않아요.",
        ],
      },
      {
        id: "leave",
        question: "탈퇴하면 기록은 어떻게 돼요?",
        answer: [
          "설정 화면의 '회원 탈퇴'에서 언제든 탈퇴할 수 있어요.",
          "탈퇴하면 단어장과 복습 기록이 모두 지워져요.",
        ],
        link: { href: "/my", label: "설정 가기" },
      },
    ],
  },
];

const GREETING = [
  "안녕하세요, 냐키예요.",
  "서비스 소개부터 사용 방법까지, 궁금한 걸 골라 주세요.",
];
/** 다른 주제로 돌아갈 때 하는 말 */
const AGAIN = "또 궁금한 게 있으면 골라 주세요.";
/** 답을 쓰는 척하는 시간 — 답이 한꺼번에 튀어나오지 않게. */
const TYPING_MS = 600;

/** 미니멀 스킨이 그림자 클래스를 지우므로 그림자는 style로 준다. */
const PANEL_SHADOW = { boxShadow: "0 16px 48px rgb(0 0 0 / 0.18)" };
const LAUNCHER_SHADOW = { boxShadow: "0 8px 24px rgb(0 0 0 / 0.2)" };

type Message =
  | {
      id: number;
      from: "nyaki";
      lines: string[];
      link?: { href: string; label: string };
    }
  | { id: number; from: "me"; text: string };

/** 냐키가 하는 말 한 번 — 문단 몇 개와 (있으면) 가 볼 화면 링크. */
type NyakiReply = Omit<Extract<Message, { from: "nyaki" }>, "id" | "from">;

/** 지금 보여 줄 질문 버튼 — 처음(주제 목록) 또는 한 주제 안의 질문들. */
type Menu = { topic: null } | { topic: Topic; asked?: string };

/** 동그란 냐키 얼굴 — 전신 그림에서 얼굴만 오려 보인다. */
function NyakiFace({ className }: { className?: string }) {
  // 얼굴만 오려 보이므로 고양이가 웅크려 고개가 내려가면 안 된다.
  const nyaki = useNyakiImage({ idle: false });
  // 고양이는 얼굴이 그림 왼쪽 가운데쯤이라, 냐키(위 가운데)와 자르는 자리가 다르다.
  const cat = useNyakiSkin() === "cat";
  return (
    <span
      aria-hidden
      className={cn(
        "relative block shrink-0 overflow-hidden rounded-full bg-neutral-100",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={nyaki("normal")}
        alt=""
        width={900}
        height={1206}
        draggable={false}
        className={cn(
          "absolute left-1/2 max-w-none select-none",
          cat
            ? "top-1/2 w-[230%] -translate-x-[22%] -translate-y-[47.5%]"
            : "top-0 w-[220%] -translate-x-1/2 -translate-y-[9%]",
        )}
      />
    </span>
  );
}

export function NyakiChat() {
  const skin = useSiteSkin();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [menu, setMenu] = useState<Menu>({ topic: null });
  const [typing, setTyping] = useState(false);
  const nextId = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const titleId = useId();

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // 새 말이 붙으면 맨 아래로.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, typing, open]);

  // 열면 대화창으로 초점을 옮긴다 — 키보드로 바로 질문을 고를 수 있게.
  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  function id() {
    nextId.current += 1;
    return nextId.current;
  }

  function openChat() {
    if (messages.length === 0) {
      setMessages([{ id: id(), from: "nyaki", lines: GREETING }]);
    }
    setOpen(true);
  }

  function closeChat() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  /** 내 말을 붙이고, 잠깐 "…" 한 뒤 냐키의 답과 다음 질문 버튼을 보인다. */
  function ask(text: string, reply: NyakiReply, nextMenu: Menu) {
    if (typing) return;
    setMessages((prev) => [...prev, { id: id(), from: "me", text }]);
    setTyping(true);
    timer.current = setTimeout(() => {
      setMessages((prev) => [...prev, { id: id(), from: "nyaki", ...reply }]);
      setMenu(nextMenu);
      setTyping(false);
    }, TYPING_MS);
  }

  // 지금 보일 질문 버튼 — 무엇을 말하고(label) 냐키가 무엇으로 답하고(reply)
  // 다음에 어떤 버튼을 보일지(next). 누르면 ask가 처리한다.
  const current = menu.topic;
  const asked = menu.topic === null ? undefined : menu.asked;
  const choices: { label: string; reply: NyakiReply; next: Menu }[] =
    current === null
      ? TOPICS.map((topic) => ({
          label: topic.label,
          reply: { lines: [topic.prompt] },
          next: { topic },
        }))
      : [
          ...current.replies
            .filter((reply) => reply.id !== asked)
            .map((reply) => ({
              label: reply.question,
              reply: { lines: reply.answer, link: reply.link },
              next: { topic: current, asked: reply.id },
            })),
          {
            label: "다른 주제",
            reply: { lines: [AGAIN] },
            next: { topic: null },
          },
        ];

  // 폰 크기의 냐키 스킨은 아래 탭 바가 있다 — 그 위로 띄운다.
  const lift = skin === "nyaki" ? "bottom-20 md:bottom-6" : "bottom-6";

  return (
    <div className="nyaki-chat web-only font-sans">
      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeChat();
          }}
          style={PANEL_SHADOW}
          className={cn(
            "fixed right-4 z-40 flex h-[min(34rem,calc(100vh-9rem))] w-[min(23rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-[24px] bg-white text-[14px] leading-relaxed text-neutral-900 outline-none sm:right-6 dark:bg-neutral-900 dark:text-neutral-100",
            skin === "nyaki" ? "bottom-36 md:bottom-24" : "bottom-24",
          )}
        >
          <div className="flex items-center gap-3 bg-neutral-900 px-5 py-4 text-white dark:bg-neutral-800">
            <NyakiFace className="size-10 ring-2 ring-white/20" />
            <div className="min-w-0 flex-1">
              <p id={titleId} className="font-semibold">
                냐키
              </p>
              <p className="text-xs text-white/60">궁금한 걸 골라 주세요</p>
            </div>
            <button
              type="button"
              onClick={closeChat}
              aria-label="대화 닫기"
              className="flex size-8 items-center justify-center rounded-full text-xl leading-none text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              ×
            </button>
          </div>

          <div
            ref={logRef}
            role="log"
            aria-live="polite"
            className="flex-1 space-y-3 overflow-y-auto bg-neutral-50 px-4 py-5 dark:bg-neutral-950"
          >
            {messages.map((message) =>
              message.from === "nyaki" ? (
                <div key={message.id} className="flex items-start gap-2">
                  <NyakiFace className="mt-0.5 size-7" />
                  <div className="min-w-0 max-w-[85%] space-y-1.5 rounded-[18px] rounded-tl-[6px] bg-white px-3.5 py-2.5 ring-1 ring-black/5 dark:bg-neutral-800 dark:ring-white/5">
                    {message.lines.map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                    {message.link ? (
                      <Link
                        href={message.link.href}
                        onClick={() => setOpen(false)}
                        className="mt-1 inline-flex items-center gap-1 rounded-full bg-neutral-900 px-3 py-1 text-[13px] font-medium text-white transition-colors hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                      >
                        {message.link.label}
                        <span aria-hidden>→</span>
                      </Link>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p
                  key={message.id}
                  className="ml-auto w-fit max-w-[80%] rounded-[18px] rounded-tr-[6px] bg-neutral-900 px-3.5 py-2.5 text-white dark:bg-white dark:text-neutral-900"
                >
                  {message.text}
                </p>
              ),
            )}
            {typing ? (
              <div className="flex items-start gap-2">
                <NyakiFace className="mt-0.5 size-7" />
                <p
                  aria-label="답변을 쓰는 중"
                  className="rounded-[18px] rounded-tl-[6px] bg-white px-3.5 py-2.5 tracking-[0.2em] text-neutral-400 ring-1 ring-black/5 dark:bg-neutral-800 dark:ring-white/5"
                >
                  …
                </p>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2 border-t border-black/5 bg-white px-4 py-3 dark:border-white/10 dark:bg-neutral-900">
            {choices.map((choice) => (
              <button
                key={choice.label}
                type="button"
                disabled={typing}
                onClick={() => ask(choice.label, choice.reply, choice.next)}
                className="rounded-full border border-neutral-300 bg-white px-3.5 py-1.5 text-[13px] text-neutral-800 transition-colors hover:border-neutral-900 hover:bg-neutral-900 hover:text-white disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:border-white dark:hover:bg-white dark:hover:text-neutral-900"
              >
                {choice.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <button
        ref={buttonRef}
        type="button"
        onClick={open ? closeChat : openChat}
        aria-label={open ? "냐키와 대화 닫기" : "냐키에게 물어보기"}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        style={LAUNCHER_SHADOW}
        className={cn(
          "fixed right-4 z-40 flex size-14 items-center justify-center rounded-full bg-neutral-900 text-white transition-transform hover:scale-105 sm:right-6 dark:bg-white dark:text-neutral-900",
          lift,
        )}
      >
        {/* 말풍선(닫힘) · ×(열림) — 얼굴 대신 단순한 아이콘 */}
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-6"
        >
          {open ? (
            <path d="M18 6 6 18M6 6l12 12" />
          ) : (
            <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
          )}
        </svg>
      </button>
    </div>
  );
}
