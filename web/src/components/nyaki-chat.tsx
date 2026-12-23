"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { CatHead, NyakiFace } from "@/components/nyaki-face";
import { useNyakiSkin } from "@/lib/nyaki-skin";
import { useSiteSkin } from "@/lib/site-skin";
import { cn } from "@/lib/utils";

/**
 * 냐키에게 물어보기 — 오른쪽 아래에 떠 있는 냐키 버튼과 채팅 창.
 *
 * 아직 진짜 AI가 아니다. 미리 적어 둔 질문을 말풍선 칩으로 보여 주고, 누르면 적어 둔 답을
 * 한다(서비스 소개 · 사용 방법 · 기록 보는 법 · 요금제와 계정). 아래 입력칸은 나중에 붙일
 * 냐키와 채팅 자리라 지금은 잠겨 있다(Pro 플랜부터). 답의 내용은 소개 · 요금제 · 로그인 ·
 * 설정 화면의 문구와 같다 — 화면 문구가 바뀌면 여기도 같이 고친다.
 *
 * 모양은 데스크탑 냐키 채팅과 같다 — 연회색 바탕, 동그란 닫기(∨) · 가운데 이름과 플랜,
 * 내 말은 검은 말풍선, 냐키 말은 흰 말풍선. 사이트 스킨을 따르지 않고 흔한 메신저처럼
 * 그린다. 미니멀 스킨이 그림자 클래스와 이름 붙은 모서리(rounded-2xl 등)를 지우므로,
 * 그림자는 style로 주고 모서리는 rounded-[20px]처럼 숫자로 적는다.
 *
 * 말투는 고른 캐릭터를 따른다(데스크탑과 같은 규칙) — 하얀 고양이 냐키는 냥체(한다체 끝에
 * 냥: 알려 주겠다냥 · 골라 달라냥), 사람 냥키는 존댓말. 문장마다 냥을 붙이지는 않는다.
 *
 * 웹에서만 뜬다(앱 모드는 web-only로 숨김). 단어 카드를 넘기는 화면(테스트 문제 ·
 * 연습 모드)은 data-nyaki-chat-off를 달아 두고, globals.css가 그때 버튼을 숨긴다.
 */

type Voice = "cat" | "person";
/** 캐릭터마다 하는 말 — 말풍선 하나에 한 줄. */
type Said = Record<Voice, string[]>;

interface Reply {
  id: string;
  /** 내가 묻는 말(칩) — 캐릭터와 상관없이 같다. */
  question: string;
  answer: Said;
  link?: { href: string; label: string };
}

interface Topic {
  id: string;
  label: string;
  /** 주제를 골랐을 때 냐키가 하는 말 */
  prompt: Said;
  replies: Reply[];
}

export const TOPICS: Topic[] = [
  {
    id: "about",
    label: "서비스 소개",
    prompt: {
      cat: ["냐키가 어떤 서비스인지 알려 주겠다냥. 뭐가 궁금하냥?"],
      person: ["냐키가 어떤 서비스인지 알려 드릴게요. 무엇이 궁금하세요?"],
    },
    replies: [
      {
        id: "what",
        question: "냐키는 어떤 서비스예요?",
        answer: {
          cat: [
            "그림을 떠올리고, 잊을 때쯤 다시 보면서 일본어 단어를 외우는 단어장이다냥.",
            "애니 대사도, J-POP 가사도, 자꾸 틀리는 단어도 직접 넣어서 나만의 단어장으로 외울 수 있다냥.",
          ],
          person: [
            "이미지 연상과 간격 반복으로 일본어 단어를 외우는 단어장이에요.",
            "애니 대사, J-POP 가사, 자주 틀리는 단어까지 직접 넣어서 나만의 단어장으로 외울 수 있어요.",
          ],
        },
      },
      {
        id: "srs",
        question: "간격 반복이 뭐예요?",
        answer: {
          cat: [
            "잊어버리기 직전에 다시 꺼내 보여 주는 방법이다냥.",
            "카드마다 '모름' · '외움'만 눌러 달라냥. 다음 복습일은 냐키가 정한다. 잘 외운 카드일수록 다음 복습까지 오래 쉰다냥.",
          ],
          person: [
            "잊어버리기 직전에 다시 보여 주는 방법이에요.",
            "카드마다 '모름' · '외움'만 누르면 다음 복습일이 정해져요. 잘 기억하는 카드일수록 다음 복습까지 간격이 길어져요.",
          ],
        },
      },
      {
        id: "image",
        question: "이미지 연상은 뭐예요?",
        answer: {
          cat: [
            "뜻만 외우면 금방 까먹는다냥. 그림이랑 같이 보면 뜻보다 장면이 먼저 떠오른다.",
            "카드마다 사진을 넣는 기능은 Pro 플랜으로 준비하고 있다냥.",
          ],
          person: [
            "뜻만 외우면 금방 잊기 쉬워요. 그림과 단어를 같이 보면 뜻보다 장면이 먼저 떠올라요.",
            "카드마다 사진을 넣는 기능은 Pro 플랜으로 준비하고 있어요.",
          ],
        },
      },
    ],
  },
  {
    id: "howto",
    label: "사용 방법",
    prompt: {
      cat: ["어떤 것부터 알려 줄까냥?"],
      person: ["어떤 것부터 알려 드릴까요?"],
    },
    replies: [
      {
        id: "book",
        question: "단어장은 어떻게 만들어요?",
        answer: {
          cat: [
            "단어장 화면에서 '새 단어장'을 눌러 달라냥.",
            "만든 단어장에 들어가서 '단어 추가'로 단어를 넣으면 끝이다냥. 단어장이 많아지면 폴더로 묶어 둘 수도 있다.",
          ],
          person: [
            "단어장 화면에서 '새 단어장'을 누르세요.",
            "만든 단어장에 들어가 '단어 추가'로 단어를 넣으면 돼요. 단어장이 많아지면 폴더로 묶어 둘 수도 있어요.",
          ],
        },
        link: { href: "/word-books", label: "단어장 가기" },
      },
      {
        id: "test",
        question: "테스트와 연습 모드는 뭐가 달라요?",
        answer: {
          cat: [
            "테스트는 복습할 때가 된 카드를 꺼내 준다냥. 누른 '모름' · '외움'으로 다음 복습일이 정해진다.",
            "연습 모드는 넘겨 보기만 하는 거다냥. 복습 기록에도, 다음 복습일에도 남지 않는다냥.",
          ],
          person: [
            "테스트는 복습할 때가 된 카드를 보여 주고, 누른 '모름' · '외움'으로 다음 복습일을 정해요.",
            "연습 모드는 넘겨 보기만 해요. 복습 기록과 다음 복습일에는 남지 않아요.",
          ],
        },
        link: { href: "/review", label: "테스트 가기" },
      },
      {
        id: "grade",
        question: "모름 · 외움을 누르면 어떻게 돼요?",
        answer: {
          cat: [
            "'모름'을 누른 카드는 같은 테스트 안에서 금방 다시 나온다냥.",
            "'외움'을 누를수록 다음 복습까지 하루, 며칠, 몇 주로 길어진다. 하루에 새로 배울 단어 수는 설정에서 바꿀 수 있다냥.",
          ],
          person: [
            "'모름'을 누른 카드는 같은 테스트 안에서 곧 다시 나와요.",
            "'외움'을 누를수록 다음 복습까지 간격이 하루, 며칠, 몇 주처럼 길어져요. 하루에 새로 배울 단어 수는 설정에서 바꿀 수 있어요.",
          ],
        },
        link: { href: "/my", label: "설정 가기" },
      },
    ],
  },
  {
    id: "records",
    label: "기록 보는 법",
    prompt: {
      cat: ["기록은 이렇게 보면 된다냥. 뭐부터 볼까냥?"],
      person: ["기록 보는 법이에요. 무엇이 궁금하세요?"],
    },
    replies: [
      {
        id: "long",
        question: "장기 기억이 뭐예요?",
        answer: {
          cat: [
            "다음 복습까지 한참 남은 카드다냥. 메인 곡선에서 5일 · 14일 · 30일 중에 기준을 고를 수 있고, 처음엔 5일이다.",
            "통계의 암기 단계 '1달+'는 30일 기준이다냥. 장기 기억이 늘수록 잘 안 까먹는 단어가 많아졌다는 뜻이다냥.",
          ],
          person: [
            "다음 복습까지 오래 남은 카드예요. 메인 곡선에서 5일 · 14일 · 30일 중 기준을 고를 수 있고, 처음은 5일이에요.",
            "통계의 암기 단계 '1달+'는 30일 기준이에요. 장기 기억이 늘수록 잘 잊지 않는 단어가 많아졌다는 뜻이에요.",
          ],
        },
      },
      {
        id: "ok",
        question: "외운 카드는 뭐예요?",
        answer: {
          cat: [
            "다음 복습까지 하루 이상 남은 카드다냥.",
            "아직 익히는 중이거나 복습을 너무 오래 미룬 카드는 빠진다냥.",
          ],
          person: [
            "다음 복습까지 하루 이상 남은 카드예요.",
            "아직 익히는 중인 카드나 복습을 너무 오래 미룬 카드는 빠져요.",
          ],
        },
      },
      {
        id: "stats",
        question: "통계는 어디서 봐요?",
        answer: {
          cat: [
            "위 메뉴의 '통계'에 있다냥.",
            "날마다 복습한 카드, 새로 넣은 단어, 단어장별 암기율을 모든 단어장을 합쳐서 보여 준다냥.",
          ],
          person: [
            "위 메뉴의 '통계'에서 볼 수 있어요.",
            "날마다 복습한 카드, 새로 넣은 단어, 단어장별 암기율을 모든 단어장을 합쳐서 보여 줘요.",
          ],
        },
        link: { href: "/word-books/overview", label: "통계 가기" },
      },
    ],
  },
  {
    id: "account",
    label: "요금제 · 계정",
    prompt: {
      cat: ["요금제랑 계정 얘기다냥. 궁금한 걸 골라 달라냥."],
      person: ["요금제와 계정에 대해 알려 드릴게요."],
    },
    replies: [
      {
        id: "price",
        question: "요금제는 어떻게 돼요?",
        answer: {
          cat: [
            "지금은 무료 플랜으로 기본 기능을 다 쓸 수 있다냥. 단어장 · 빈칸 노트, 간격 반복 복습, 통계까지 전부다.",
            "카드에 사진을 넣는 Pro 플랜은 준비 중이다냥. 아직 결제는 안 되고, 가격이랑 구성은 정식으로 열기 전에 바뀔 수도 있다냥.",
          ],
          person: [
            "지금은 무료 플랜으로 기본 기능을 모두 쓸 수 있어요. 단어장 · 빈칸 노트, 간격 반복 복습과 통계까지요.",
            "카드에 사진을 넣는 Pro 플랜은 준비 중이에요. 지금은 결제할 수 없고, 가격과 구성은 정식으로 열기 전에 바뀔 수 있어요.",
          ],
        },
        link: { href: "/pricing", label: "요금제 보기" },
      },
      {
        id: "login",
        question: "로그인은 어떻게 해요?",
        answer: {
          cat: [
            "Google 계정으로 로그인한다냥.",
            "비밀번호는 받지 않는다. Google로 본인 확인만 하고, 단어장이랑 복습 기록 말고는 저장하지 않는다냥.",
          ],
          person: [
            "Google 계정으로 로그인해요.",
            "비밀번호는 받지 않아요. Google 계정으로 본인 확인만 하고, 단어장과 복습 기록 외의 정보는 저장하지 않아요.",
          ],
        },
      },
      {
        id: "leave",
        question: "탈퇴하면 기록은 어떻게 돼요?",
        answer: {
          cat: [
            "설정 화면의 '회원 탈퇴'에서 언제든 탈퇴할 수 있다냥.",
            "탈퇴하면 단어장이랑 복습 기록이 전부 지워진다냥.",
          ],
          person: [
            "설정 화면의 '회원 탈퇴'에서 언제든 탈퇴할 수 있어요.",
            "탈퇴하면 단어장과 복습 기록이 모두 지워져요.",
          ],
        },
        link: { href: "/my", label: "설정 가기" },
      },
    ],
  },
];

/** 캐릭터마다 다른 이름 · 인사 · 안내. */
const VOICES: Record<
  Voice,
  {
    name: string;
    greeting: string[];
    again: string;
    locked: string;
    typing: string;
  }
> = {
  cat: {
    name: "냐키",
    greeting: [
      "안녕, 냐키다냥.",
      "서비스 소개부터 쓰는 법까지, 궁금한 걸 아래에서 골라 달라냥.",
    ],
    again: "또 궁금한 게 있으면 골라 달라냥.",
    locked: "냐키랑 채팅은 Pro 플랜부터 된다냥",
    typing: "냐키가 답을 쓰는 중",
  },
  person: {
    name: "냥키",
    greeting: [
      "안녕하세요, 냥키예요.",
      "서비스 소개부터 사용 방법까지, 궁금한 걸 아래에서 골라 주세요.",
    ],
    again: "또 궁금한 게 있으면 골라 주세요.",
    locked: "냥키와 채팅은 Pro 플랜부터 할 수 있어요",
    typing: "냥키가 답을 쓰는 중",
  },
};

const GREETING: Said = {
  cat: VOICES.cat.greeting,
  person: VOICES.person.greeting,
};
const AGAIN: Said = { cat: [VOICES.cat.again], person: [VOICES.person.again] };

/** 답을 쓰는 척하는 시간 — 답이 한꺼번에 튀어나오지 않게. */
const TYPING_MS = 650;
/** 닫히는 움직임(globals.css nyaki-chat-out)이 끝나는 시간 */
const CLOSE_MS = 170;

/** 미니멀 스킨이 그림자 클래스를 지우므로 그림자는 style로 준다. */
const PANEL_SHADOW = {
  boxShadow: "0 24px 64px rgb(0 0 0 / 0.18), 0 2px 8px rgb(0 0 0 / 0.06)",
};
const LAUNCHER_SHADOW = { boxShadow: "0 10px 28px rgb(0 0 0 / 0.22)" };
const ROUND_SHADOW = { boxShadow: "0 1px 3px rgb(0 0 0 / 0.08)" };

type ChatLink = { href: string; label: string };
type Message =
  | { id: number; from: "nyaki"; say: Said; link?: ChatLink }
  | { id: number; from: "me"; text: string };

/** 냐키가 하는 말 한 번 — 말풍선 몇 개와 (있으면) 가 볼 화면 링크. */
type NyakiReply = { say: Said; link?: ChatLink };

/** 지금 보여 줄 질문 칩 — 처음(주제 목록) 또는 한 주제 안의 질문들. */
type Menu = { topic: null } | { topic: Topic; asked?: string };

type Phase = "closed" | "open" | "closing";

function prefersLessMotion(): boolean {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

/** "오늘 오후 3:12" — 채팅 맨 위, 처음 연 시각. */
function openedLabel(at: Date): string {
  const time = new Intl.DateTimeFormat("ko-KR", {
    hour: "numeric",
    minute: "2-digit",
  }).format(at);
  return `오늘 ${time}`;
}

function ChevronDown() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[18px]"
    >
      <path d="M7 10l5 5 5-5" />
    </svg>
  );
}

function RestartIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[17px]"
    >
      <path d="M4 12a8 8 0 1 0 2.4-5.7" />
      <path d="M4 4v4.5h4.5" />
    </svg>
  );
}

/** 오른쪽 아래 버튼 안의 얼굴 — 고양이는 파비콘과 같은 머리, 사람은 얼굴 사진. */
function LauncherFace({ voice, pink }: { voice: Voice; pink: boolean }) {
  if (voice === "person") return <NyakiFace className="size-full" />;
  return (
    <CatHead
      className={cn(
        "size-9 translate-x-[1px] translate-y-[1px] text-white",
        pink && "[filter:drop-shadow(0_0_0.6px_rgb(120_70_80/0.9))]",
      )}
      eyeClass={
        pink
          ? "fill-[#2b2d3a] stroke-[#2b2d3a]"
          : "fill-neutral-900 stroke-neutral-900 dark:fill-neutral-800 dark:stroke-neutral-800"
      }
    />
  );
}

export function NyakiChat() {
  const skin = useSiteSkin();
  const voice: Voice = useNyakiSkin() === "cat" ? "cat" : "person";
  const { name, locked, typing: typingLabel } = VOICES[voice];

  const [phase, setPhase] = useState<Phase>("closed");
  const [messages, setMessages] = useState<Message[]>([]);
  const [menu, setMenu] = useState<Menu>({ topic: null });
  const [typing, setTyping] = useState(false);
  const [openedAt, setOpenedAt] = useState<Date | null>(null);
  const nextId = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const titleId = useId();
  const open = phase === "open";

  useEffect(
    () => () => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  // 새 말이 붙으면 맨 아래로.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, typing, phase]);

  // 열면 대화창으로 초점을 옮긴다 — 키보드로 바로 질문을 고를 수 있게.
  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  function id() {
    nextId.current += 1;
    return nextId.current;
  }

  function greet() {
    setMessages([{ id: id(), from: "nyaki", say: GREETING }]);
    setMenu({ topic: null });
  }

  function openChat() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (messages.length === 0) greet();
    if (!openedAt) setOpenedAt(new Date());
    setPhase("open");
  }

  /** 닫기 — 버튼 쪽으로 접히는 움직임이 끝난 뒤 창을 뺀다. 그동안은 화면 읽기에서도 뺀다. */
  function closeChat() {
    if (phase !== "open") return;
    buttonRef.current?.focus();
    if (prefersLessMotion()) {
      setPhase("closed");
      return;
    }
    setPhase("closing");
    closeTimer.current = setTimeout(() => setPhase("closed"), CLOSE_MS);
  }

  function restart() {
    if (typingTimer.current) clearTimeout(typingTimer.current);
    setTyping(false);
    greet();
  }

  /** 내 말을 붙이고, 잠깐 "…" 한 뒤 냐키의 답과 다음 질문 칩을 보인다. */
  function ask(text: string, reply: NyakiReply, nextMenu: Menu) {
    if (typing) return;
    setMessages((prev) => [...prev, { id: id(), from: "me", text }]);
    setTyping(true);
    typingTimer.current = setTimeout(() => {
      setMessages((prev) => [...prev, { id: id(), from: "nyaki", ...reply }]);
      setMenu(nextMenu);
      setTyping(false);
    }, TYPING_MS);
  }

  // 지금 보일 질문 칩 — 무엇을 말하고(label) 냐키가 무엇으로 답하고(reply)
  // 다음에 어떤 칩을 보일지(next). 누르면 ask가 처리한다.
  const current = menu.topic;
  const asked = menu.topic === null ? undefined : menu.asked;
  const choices: { label: string; reply: NyakiReply; next: Menu }[] =
    current === null
      ? TOPICS.map((topic) => ({
          label: topic.label,
          reply: { say: topic.prompt },
          next: { topic },
        }))
      : [
          ...current.replies
            .filter((reply) => reply.id !== asked)
            .map((reply) => ({
              label: reply.question,
              reply: { say: reply.answer, link: reply.link },
              next: { topic: current, asked: reply.id },
            })),
          {
            label: "다른 주제",
            reply: { say: AGAIN },
            next: { topic: null },
          },
        ];

  // 폰 크기의 냐키 스킨은 아래 탭 바가 있다 — 그 위로 띄운다.
  const lift = skin === "nyaki" ? "bottom-20 md:bottom-6" : "bottom-6";
  const pink = skin === "nyaki" && voice === "cat";

  return (
    <div className="nyaki-chat web-only font-sans">
      {phase !== "closed" ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          aria-hidden={phase === "closing" ? true : undefined}
          inert={phase === "closing"}
          data-state={phase}
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeChat();
          }}
          style={PANEL_SHADOW}
          className={cn(
            "nyaki-chat-panel fixed right-4 z-40 flex h-[min(38rem,calc(100dvh-9rem))] w-[min(23.5rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-[28px] bg-[#f2f2f3] text-[14px] leading-relaxed text-neutral-900 outline-none sm:right-6 dark:bg-neutral-900 dark:text-neutral-100",
            skin === "nyaki" ? "bottom-36 md:bottom-24" : "bottom-24",
          )}
        >
          {/* 머리말 — 왼쪽 동그란 닫기, 가운데 이름과 플랜, 오른쪽 처음부터. */}
          <div className="grid grid-cols-[2.25rem_1fr_2.25rem] items-center gap-2 px-3.5 pb-2 pt-3.5">
            <button
              type="button"
              onClick={closeChat}
              aria-label="대화 닫기"
              style={ROUND_SHADOW}
              className="flex size-9 items-center justify-center rounded-full bg-white text-neutral-600 transition-colors hover:text-neutral-900 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:text-white"
            >
              <ChevronDown />
            </button>
            <div className="min-w-0 text-center leading-tight">
              <p id={titleId} className="text-[15px] font-semibold">
                {name}
              </p>
              <Link
                href="/pricing"
                onClick={() => setPhase("closed")}
                className="mt-0.5 inline-block text-[11px] text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
              >
                무료 플랜 ·{" "}
                <span className="underline decoration-neutral-300 underline-offset-2 dark:decoration-neutral-600">
                  업그레이드
                </span>
              </Link>
            </div>
            <button
              type="button"
              onClick={restart}
              aria-label="처음부터 다시"
              title="처음부터 다시"
              style={ROUND_SHADOW}
              className="flex size-9 items-center justify-center rounded-full bg-white text-neutral-600 transition-colors hover:text-neutral-900 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:text-white"
            >
              <RestartIcon />
            </button>
          </div>

          <div
            ref={logRef}
            role="log"
            aria-live="polite"
            className="flex-1 overflow-y-auto px-4 pb-4"
          >
            {/* 맨 위 — 처음 연 시각과 큰 얼굴 */}
            <div className="flex flex-col items-center pb-5 pt-3 text-center">
              <NyakiFace className="size-16 ring-4 ring-white dark:ring-neutral-800" />
              {openedAt ? (
                <p className="mt-2.5 text-[11px] text-neutral-400">
                  {openedLabel(openedAt)}
                </p>
              ) : null}
            </div>

            <div className="space-y-4">
              {messages.map((message) =>
                message.from === "nyaki" ? (
                  <div
                    key={message.id}
                    className="nyaki-chat-pop flex items-start gap-2"
                  >
                    <NyakiFace className="size-8 ring-2 ring-white dark:ring-neutral-800" />
                    <div className="flex min-w-0 max-w-[82%] flex-col items-start gap-1.5">
                      {message.say[voice].map((line, index) => (
                        <p
                          key={line}
                          className={cn(
                            "rounded-[20px] bg-white px-3.5 py-2 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100",
                            index === 0 && "rounded-tl-[6px]",
                          )}
                        >
                          {line}
                        </p>
                      ))}
                      {message.link ? (
                        <Link
                          href={message.link.href}
                          onClick={() => setPhase("closed")}
                          className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-neutral-900 px-3.5 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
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
                    className="nyaki-chat-pop ml-auto w-fit max-w-[78%] rounded-[20px] rounded-br-[6px] bg-neutral-900 px-3.5 py-2 text-white dark:bg-white dark:text-neutral-900"
                  >
                    {message.text}
                  </p>
                ),
              )}
              {typing ? (
                <div className="nyaki-chat-pop flex items-start gap-2">
                  <NyakiFace className="size-8 ring-2 ring-white dark:ring-neutral-800" />
                  <p
                    role="status"
                    aria-label={typingLabel}
                    className="nyaki-chat-dots flex h-9 items-center gap-1 rounded-[20px] rounded-tl-[6px] bg-white px-3.5 text-neutral-400 dark:bg-neutral-800"
                  >
                    <i />
                    <i />
                    <i />
                  </p>
                </div>
              ) : null}
            </div>
          </div>

          {/* 내가 할 수 있는 말 — 오른쪽(내 말풍선 쪽)으로 모은 칩 */}
          <div className="flex flex-wrap justify-end gap-1.5 px-3.5 pb-2.5">
            {choices.map((choice) => (
              <button
                key={choice.label}
                type="button"
                disabled={typing}
                onClick={() => ask(choice.label, choice.reply, choice.next)}
                className="rounded-full bg-white px-3.5 py-1.5 text-[13px] text-neutral-800 ring-1 ring-black/[0.08] transition-colors hover:bg-neutral-900 hover:text-white hover:ring-neutral-900 disabled:opacity-40 dark:bg-neutral-800 dark:text-neutral-100 dark:ring-white/10 dark:hover:bg-white dark:hover:text-neutral-900"
              >
                {choice.label}
              </button>
            ))}
          </div>

          {/* 아래 입력칸 — 나중에 붙일 채팅 자리. 지금은 잠겨 있다. */}
          <div className="px-3.5 pb-3.5">
            <div
              style={ROUND_SHADOW}
              className="flex items-center gap-2 rounded-full bg-white py-1.5 pl-4 pr-1.5 dark:bg-neutral-800"
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-4 shrink-0 text-neutral-400"
              >
                <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
                <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
              </svg>
              <p className="min-w-0 flex-1 truncate text-[13px] text-neutral-400">
                {locked}
              </p>
              <button
                type="button"
                disabled
                aria-label="보내기 — Pro 플랜부터"
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-neutral-400 dark:bg-neutral-700 dark:text-neutral-500"
              >
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4"
                >
                  <path d="M12 19V5M6 11l6-6 6 6" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <button
        ref={buttonRef}
        type="button"
        onClick={open ? closeChat : openChat}
        aria-label={open ? `${name}와 대화 닫기` : `${name}에게 물어보기`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        style={{
          ...LAUNCHER_SHADOW,
          ...(pink
            ? { backgroundImage: "linear-gradient(#f4dade, #e3aab3)" }
            : null),
        }}
        className={cn(
          "fixed right-4 z-40 flex size-14 items-center justify-center overflow-hidden rounded-full transition-transform duration-200 hover:-translate-y-0.5 active:scale-95 sm:right-6",
          voice === "person"
            ? "bg-white ring-1 ring-black/10 dark:ring-white/15"
            : pink
              ? "ring-1 ring-black/5"
              : "bg-neutral-900 ring-1 ring-black/5 dark:bg-neutral-800 dark:ring-white/15",
          lift,
        )}
      >
        <LauncherFace voice={voice} pink={pink} />
      </button>
    </div>
  );
}
