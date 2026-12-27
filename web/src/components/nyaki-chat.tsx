"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { AnswerText } from "@/components/answer-text";
import { useAuth } from "@/components/auth-provider";
import { CatHead, NyakiFace } from "@/components/nyaki-face";
import { burstTicket, RollingNumber } from "@/components/ticket-burst";
import { TicketIcon } from "@/components/ticket-icon";
import {
  ApiError,
  streamChat,
  type AiTickets,
  type ChatTurn,
} from "@/lib/api-client";
import { useFeatures } from "@/lib/features";
import { isMarketingPath } from "@/lib/marketing-paths";
import { useNyakiSkin } from "@/lib/nyaki-skin";
import { exampleFor, PICK_MAX, sentenceAround } from "@/lib/pick-word";
import { useSiteSkin } from "@/lib/site-skin";
import { cn } from "@/lib/utils";
import { useVocab } from "@/lib/vocab-store";
import { loadLastBook, saveWordDraft } from "@/lib/word-draft";

/**
 * 냐키에게 물어보기 — 오른쪽 아래에 떠 있는 냐키 버튼과 채팅 창.
 *
 * 칩은 미리 적어 둔 질문이다 — 누르면 적어 둔 답을 한다(서비스 소개 · 사용 방법 · 기록 보는 법
 * · 요금제와 계정). 답의 내용은 소개 · 요금제 · 로그인 · 설정 화면의 문구와 같다 — 화면 문구가
 * 바뀌면 여기도 같이 고친다.
 *
 * 아래 입력칸은 냐키 AI 채팅(서버 /v1/ai/chat, Claude Haiku)이다. 누구나 티켓이 있으면 묻고,
 * 서버에 AI가 꺼져 있을 때만 자물쇠다. 질문 한 번(끝까지 받은 답)에 티켓 한 장 — 머리말에
 * 남은 장수를 보이고(받는 법은 그 위에 마우스를 올리면), 보내는 순간 티켓이 찢긴다.
 *
 * 말풍선(AI 답 · 내 질문)에서 글자를 끌어 고르면 위에 작은 메뉴가 뜬다 — '단어 추가'는 그
 * 단어와 문장을 단어 추가 폼으로 넘기고, 'AI로 채우기'는 폼이 열리자마자 AI가 채운다. 답은 글자가 오는 대로 그린다. 대화는 서버에 남지 않고, 이 창에서 받은
 * 답만 최근 몇 개를 다음 질문에 같이 보낸다. AI는 늘 냐키(하얀 고양이) 말투로 답한다.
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
            "내가 고른 일본어 단어를 담아 두면, 잊을 때쯤 다시 꺼내 보여 주는 단어장이다냥.",
            "애니 대사도, J-POP 가사도, 자꾸 틀리는 단어도 직접 넣어서 나만의 단어장으로 외울 수 있다냥.",
          ],
          person: [
            "내가 고른 일본어 단어를 담아 두면, 잊을 때쯤 다시 꺼내 보여 주는 단어장이에요.",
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
            "단어장이랑 복습, 통계는 무료로 다 쓸 수 있다냥. 카드 사진도 100장까지 넣을 수 있다.",
            "AI 해설은 한 번에 티켓 한 장을 쓴다냥. 처음에 10장을 주고, 출석하면 한 장, 오늘 할 일을 다 하면 한 장 더 받는다.",
            "Pro는 월 4,900원에 매달 100장, 출석 · 할 일마다 5장이다냥. Max는 월 8,900원에 매달 200장, 10장씩이다. 아직 준비 중이라 결제는 안 된다.",
          ],
          person: [
            "단어장과 복습, 통계는 무료로 모두 쓸 수 있어요. 카드 사진도 100장까지 넣을 수 있어요.",
            "AI 해설은 한 번에 티켓 한 장을 써요. 처음에 10장을 드리고, 출석하면 한 장, 오늘 할 일을 다 하면 한 장 더 받아요.",
            "Pro는 월 4,900원에 매달 100장, 출석 · 할 일마다 5장이에요. Max는 월 8,900원에 매달 200장, 10장씩이에요. 아직 준비 중이라 결제는 할 수 없어요.",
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
    /** AI 입력칸 안내 */
    ask: string;
    /** 티켓을 다 썼을 때 입력칸 안내 */
    noTickets: string;
    /** 연결이 끊겼을 때 */
    offline: string;
  }
> = {
  cat: {
    name: "냐키",
    greeting: [
      "안녕, 냐키다냥.",
      "서비스 소개부터 쓰는 법까지, 궁금한 걸 아래에서 골라 달라냥.",
    ],
    again: "또 궁금한 게 있으면 골라 달라냥.",
    locked: "지금은 냐키가 대답할 수 없다냥",
    typing: "냐키가 답을 쓰는 중",
    ask: "일본어 단어나 문장을 물어봐 달라냥",
    noTickets: "티켓을 다 썼다냥 · 출석하면 다시 받는다냥",
    offline: "연결이 끊겼다냥. 티켓은 그대로니 다시 물어봐 달라냥.",
  },
  person: {
    name: "냥키",
    greeting: [
      "안녕하세요, 냥키예요.",
      "서비스 소개부터 사용 방법까지, 궁금한 걸 아래에서 골라 주세요.",
    ],
    again: "또 궁금한 게 있으면 골라 주세요.",
    locked: "지금은 냥키가 대답할 수 없어요",
    typing: "냥키가 답을 쓰는 중",
    ask: "일본어 단어나 문장을 물어보세요",
    noTickets: "티켓을 다 썼어요 · 출석하면 다시 받아요",
    offline: "연결이 끊겼어요. 티켓은 그대로니 다시 물어봐 주세요.",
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
/** 질문 한 번의 글자 수 — 서버와 같다. */
const MAX_QUESTION = 1000;
/** 다음 질문에 같이 보내는 지난 문답 수 (서버는 최근 10개 말만 쓴다) */
const HISTORY_EXCHANGES = 4;

/** 미니멀 스킨이 그림자 클래스를 지우므로 그림자는 style로 준다. */
const PANEL_SHADOW = {
  boxShadow: "0 24px 64px rgb(0 0 0 / 0.18), 0 2px 8px rgb(0 0 0 / 0.06)",
};
const LAUNCHER_SHADOW = { boxShadow: "0 10px 28px rgb(0 0 0 / 0.22)" };
const ROUND_SHADOW = { boxShadow: "0 1px 3px rgb(0 0 0 / 0.08)" };

type ChatLink = { href: string; label: string };
type Message =
  | { id: number; from: "nyaki"; say: Said; link?: ChatLink }
  | { id: number; from: "me"; text: string }
  | {
      id: number;
      from: "ai";
      /** 이 답을 부른 질문 — 다음 질문에 지난 문답으로 같이 보낸다. */
      question: string;
      text: string;
      /** waiting: 첫 글자 전 · streaming: 받는 중 · done: 끝(티켓 한 장) · failed: 실패(text는 안내) */
      status: "waiting" | "streaming" | "done" | "failed";
    };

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

/** "1월 26일" — 티켓이 다시 차는 날(한국 날짜). */
function resetLabel(at: string): string {
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    timeZone: "Asia/Seoul",
  }).format(new Date(at));
}

function SendIcon() {
  return (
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
  );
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
function LauncherFace({ voice }: { voice: Voice }) {
  if (voice === "person") return <NyakiFace className="size-full" />;
  return (
    <CatHead
      className="size-9 translate-x-[1px] translate-y-[1px] text-white"
      eyeClass="fill-[#1d1c1a] stroke-[#1d1c1a] dark:fill-[#2a2927] dark:stroke-[#2a2927]"
    />
  );
}

export function NyakiChat() {
  // 폰 크기에서 아래 탭 바가 있는 화면이면 그 위로 띄운다. 소개 쪽과 미니멀 스킨(웹)은
  // 탭 바가 없다 — 미니멀은 머리말 메뉴가 대신한다.
  const skin = useSiteSkin();
  const pathname = usePathname();
  const tabBar = skin === "nyaki" && !isMarketingPath(pathname);
  const voice: Voice = useNyakiSkin() === "cat" ? "cat" : "person";
  const { name, locked, typing: typingLabel } = VOICES[voice];
  const { user, getToken } = useAuth();
  const uid = user?.uid ?? null;
  const features = useFeatures();
  const aiChat = features?.aiChat === true;
  // 질문할 때마다 서버가 남은 티켓을 알려 준다 — 그 값이 기능 확인 값보다 새것이다.
  const [lastTickets, setLastTickets] = useState<{
    uid: string;
    value: AiTickets;
  } | null>(null);
  const tickets: AiTickets | null = aiChat
    ? lastTickets && lastTickets.uid === uid
      ? lastTickets.value
      : (features?.aiTickets ?? null)
    : null;
  const outOfTickets = tickets !== null && tickets.left <= 0;
  const router = useRouter();
  const { wordBooks } = useVocab();

  const [phase, setPhase] = useState<Phase>("closed");
  const [messages, setMessages] = useState<Message[]>([]);
  const [menu, setMenu] = useState<Menu>({ topic: null });
  const [typing, setTyping] = useState(false);
  const [openedAt, setOpenedAt] = useState<Date | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  // 말풍선에서 끌어 고른 글자와 메뉴 자리(창 기준).
  const [pick, setPick] = useState<{
    term: string;
    sentence: string;
    left: number;
    top: number;
  } | null>(null);

  // 고른 게 풀리면(다른 데를 누르거나 다시 고르면) 메뉴를 닫는다.
  useEffect(() => {
    if (!pick) return;
    const onChange = () => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) setPick(null);
    };
    document.addEventListener("selectionchange", onChange);
    return () => document.removeEventListener("selectionchange", onChange);
  }, [pick]);
  // 보내는 동안은 한 장 쓴 것으로 보인다 — 못 받으면(거절 · 오류) 원래 수로 돌아간다.
  const shownLeft = tickets ? Math.max(tickets.left - (sending ? 1 : 0), 0) : 0;
  const askAbort = useRef<AbortController | null>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const nextId = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // 티켓을 쓸 때 큰 티켓이 채팅 창 가운데에서 찢어져 머리말 숫자로 날아간다.
  const ticketCountRef = useRef<HTMLSpanElement>(null);
  const panelId = useId();
  const titleId = useId();
  const open = phase === "open";

  useEffect(
    () => () => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (closeTimer.current) clearTimeout(closeTimer.current);
      askAbort.current?.abort();
    },
    [],
  );

  // 입력칸은 쓴 만큼 늘어난다(다섯 줄쯤까지).
  useEffect(() => {
    const box = draftRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 120)}px`;
    // 스크롤바는 다 못 보일 때만 — 줄 높이가 소수라 칸이 늘 1px쯤 모자라서,
    // '스크롤 막대 항상 보기'인 맥에서는 한 줄에도 스크롤바가 생겼다.
    box.style.overflowY = box.scrollHeight > 120 ? "auto" : "hidden";
  }, [draft]);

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

  /** 끌어 고른 글자를 읽어 메뉴를 띄운다. 한 말풍선 안의 짧은 글자만. */
  function readPick() {
    const selection = window.getSelection();
    const panel = panelRef.current;
    if (
      !selection ||
      selection.isCollapsed ||
      !selection.rangeCount ||
      !panel
    ) {
      setPick(null);
      return;
    }
    const range = selection.getRangeAt(0);
    const bubbleOf = (node: Node) =>
      (node instanceof Element ? node : node.parentElement)?.closest(
        "[data-pick]",
      ) ?? null;
    const bubble = bubbleOf(range.startContainer);
    const picked = selection.toString();
    const term = picked.replace(/\s+/g, " ").trim();
    if (
      !bubble ||
      bubble !== bubbleOf(range.endContainer) ||
      !term ||
      term.length > PICK_MAX
    ) {
      setPick(null);
      return;
    }
    const before = document.createRange();
    before.selectNodeContents(bubble);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    const rect = range.getBoundingClientRect();
    const box = panel.getBoundingClientRect();
    const half = Math.min(110, box.width / 2);
    setPick({
      term,
      sentence: sentenceAround(
        bubble.textContent ?? "",
        start,
        start + picked.length,
      ),
      left: Math.min(
        Math.max(rect.left + rect.width / 2 - box.left, half),
        box.width - half,
      ),
      top: Math.max(rect.top - box.top - 8, 44),
    });
  }

  /** 고른 단어를 단어 추가 폼으로 — 마지막에 넣은 단어장(없으면 첫 단어장)에서 연다. */
  function addPicked(ai: boolean) {
    if (!pick) return;
    saveWordDraft({
      term: pick.term,
      example: exampleFor(pick.term, pick.sentence),
      exampleMeaning: "",
      ai,
    });
    setPick(null);
    window.getSelection()?.removeAllRanges();
    const last = loadLastBook();
    const target =
      wordBooks.find((book) => book.id === last) ?? wordBooks[0] ?? null;
    closeChat();
    router.push(target ? `/word-books/${target.id}/words/new` : "/word-books");
  }

  function restart() {
    if (typingTimer.current) clearTimeout(typingTimer.current);
    setTyping(false);
    askAbort.current?.abort();
    askAbort.current = null;
    setSending(false);
    greet();
  }

  /** 내 말을 붙이고, 잠깐 "…" 한 뒤 냐키의 답과 다음 질문 칩을 보인다. */
  function ask(text: string, reply: NyakiReply, nextMenu: Menu) {
    if (typing || sending) return;
    setMessages((prev) => [...prev, { id: id(), from: "me", text }]);
    setTyping(true);
    typingTimer.current = setTimeout(() => {
      setMessages((prev) => [...prev, { id: id(), from: "nyaki", ...reply }]);
      setMenu(nextMenu);
      setTyping(false);
    }, TYPING_MS);
  }

  /** 입력칸의 질문을 AI 냐키에게 보낸다 — 답은 글자가 오는 대로 말풍선에 붙는다. */
  async function send() {
    const question = draft.trim();
    if (!aiChat || outOfTickets || sending || typing || !question) return;
    if (question.length > MAX_QUESTION) return;

    // 이 창에서 끝까지 받은 문답만 지난 대화로 보낸다(칩 문답 · 실패한 답은 빼고).
    const history: ChatTurn[] = messages
      .flatMap((message): ChatTurn[] =>
        message.from === "ai" && message.status === "done"
          ? [
              { role: "user", content: message.question },
              { role: "assistant", content: message.text },
            ]
          : [],
      )
      .slice(-HISTORY_EXCHANGES * 2);
    const meId = id();
    const answerId = id();
    setMessages((prev) => [
      ...prev,
      { id: meId, from: "me", text: question },
      { id: answerId, from: "ai", question, text: "", status: "waiting" },
    ]);
    setDraft("");
    burstTicket(panelRef.current, ticketCountRef.current);
    setSending(true);
    const controller = new AbortController();
    askAbort.current = controller;
    const update = (text: string, status: "streaming" | "done" | "failed") =>
      setMessages((prev) =>
        prev.map((message) =>
          message.id === answerId && message.from === "ai"
            ? { ...message, text, status }
            : message,
        ),
      );

    try {
      const token = await getToken();
      if (!token) throw new ApiError("다시 로그인해 주세요.", 401);
      let text = "";
      const end = await streamChat(
        token,
        [...history, { role: "user", content: question }],
        (chunk) => {
          text += chunk;
          update(text, "streaming");
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (end.type === "done") {
        update(text, "done");
        if (end.tickets && uid) setLastTickets({ uid, value: end.tickets });
      } else {
        update(end.message, "failed");
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      update(
        error instanceof ApiError ? error.message : VOICES[voice].offline,
        "failed",
      );
    } finally {
      if (askAbort.current === controller) {
        askAbort.current = null;
        setSending(false);
      }
    }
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

  const lift = tabBar ? "bottom-20 md:bottom-6" : "bottom-6";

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
            "nyaki-chat-panel fixed right-4 z-40 flex h-[min(38rem,calc(100dvh-9rem))] w-[min(23.5rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-[28px] bg-[#efede7] text-[14px] leading-relaxed text-ink outline-none sm:right-6 dark:bg-[#1f1f1d]",
            tabBar ? "bottom-36 md:bottom-24" : "bottom-24",
          )}
        >
          {/* 머리말 — 왼쪽 동그란 닫기, 가운데 이름과 플랜, 오른쪽 처음부터. */}
          <div className="grid grid-cols-[2.25rem_1fr_2.25rem] items-center gap-2 px-3.5 pb-2 pt-3.5">
            <button
              type="button"
              onClick={closeChat}
              aria-label="대화 닫기"
              style={ROUND_SHADOW}
              className="flex size-9 items-center justify-center rounded-full bg-[#fcfbf8] dark:bg-[#2c2b29] text-ink/60 transition-colors hover:text-ink"
            >
              <ChevronDown />
            </button>
            <div className="min-w-0 text-center leading-tight">
              <p id={titleId} className="text-[15px] font-semibold">
                {name}
              </p>
              {tickets ? (
                <p
                  aria-label={`AI 티켓 ${shownLeft}장 남음`}
                  title={
                    tickets.resetsAt && tickets.monthly > 0
                      ? `${resetLabel(tickets.resetsAt)}에 ${tickets.monthly}장이 채워져요 · 출석 · 오늘 할 일로도 받아요(최대 ${tickets.limit}장)`
                      : `출석 · 오늘 할 일로 받아요(최대 ${tickets.limit}장)`
                  }
                  className={cn(
                    "mt-1 inline-flex items-center gap-1 rounded-full bg-ink/[0.06] px-2 py-0.5 text-[11px] font-medium tabular-nums text-ink/65 dark:bg-white/[0.08]",
                    outOfTickets && "text-ink/40",
                  )}
                >
                  <TicketIcon />
                  <span ref={ticketCountRef}>
                    <RollingNumber value={shownLeft} />
                  </span>
                  <span className="text-ink/35">
                    / {tickets.limit.toLocaleString("ko-KR")}
                  </span>
                </p>
              ) : features?.plan === "free" ? (
                <Link
                  href="/pricing"
                  onClick={() => setPhase("closed")}
                  className="mt-0.5 inline-block text-[11px] text-ink/55 transition-colors hover:text-ink"
                >
                  무료 플랜 ·{" "}
                  <span className="underline decoration-ink/25 underline-offset-2">
                    업그레이드
                  </span>
                </Link>
              ) : null}
            </div>
            <button
              type="button"
              onClick={restart}
              aria-label="처음부터 다시"
              title="처음부터 다시"
              style={ROUND_SHADOW}
              className="flex size-9 items-center justify-center rounded-full bg-[#fcfbf8] dark:bg-[#2c2b29] text-ink/60 transition-colors hover:text-ink"
            >
              <RestartIcon />
            </button>
          </div>

          {pick ? (
            <div
              role="menu"
              aria-label={`고른 글자: ${pick.term}`}
              style={{ left: pick.left, top: pick.top }}
              className="nyaki-chat-pop absolute z-20 flex -translate-x-1/2 -translate-y-full items-center gap-0.5 whitespace-nowrap rounded-full bg-ink p-1 text-[12.5px] font-medium text-cream shadow-lg"
            >
              <button
                type="button"
                role="menuitem"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => addPicked(false)}
                className="rounded-full px-3 py-1 transition-colors hover:bg-cream/15"
              >
                단어 추가
              </button>
              {aiChat ? (
                <button
                  type="button"
                  role="menuitem"
                  disabled={outOfTickets}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => addPicked(true)}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1 transition-colors hover:bg-cream/15 disabled:opacity-40"
                >
                  AI로 채우기
                  <span className="inline-flex items-center gap-0.5 text-cream/60">
                    <TicketIcon className="size-3" />1
                  </span>
                </button>
              ) : null}
            </div>
          ) : null}

          <div
            ref={logRef}
            role="log"
            aria-live="polite"
            onPointerUp={readPick}
            onKeyUp={(event) => {
              if (event.shiftKey) readPick();
            }}
            onScroll={() => setPick(null)}
            className="flex-1 overflow-y-auto px-4 pb-4"
          >
            {/* 맨 위 — 처음 연 시각과 큰 얼굴 */}
            <div className="flex flex-col items-center pb-5 pt-3 text-center">
              <NyakiFace className="size-16 ring-4 ring-[#fcfbf8] dark:ring-[#2c2b29]" />
              {openedAt ? (
                <p className="mt-2.5 text-[11px] text-ink/45">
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
                    <NyakiFace className="size-8 ring-2 ring-[#fcfbf8] dark:ring-[#2c2b29]" />
                    <div className="flex min-w-0 max-w-[82%] flex-col items-start gap-1.5">
                      {message.say[voice].map((line, index) => (
                        <p
                          key={line}
                          className={cn(
                            "rounded-[20px] bg-[#fcfbf8] dark:bg-[#2c2b29] px-3.5 py-2 text-ink",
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
                          className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-ink px-3.5 py-1.5 text-[13px] font-medium text-cream transition-colors hover:bg-ink/85"
                        >
                          {message.link.label}
                          <span aria-hidden>→</span>
                        </Link>
                      ) : null}
                    </div>
                  </div>
                ) : message.from === "ai" ? (
                  <div
                    key={message.id}
                    className="nyaki-chat-pop flex items-start gap-2"
                  >
                    <NyakiFace className="size-8 ring-2 ring-[#fcfbf8] dark:ring-[#2c2b29]" />
                    {message.status === "waiting" ? (
                      <p
                        role="status"
                        aria-label={typingLabel}
                        className="nyaki-chat-dots flex h-9 items-center gap-1 rounded-[20px] rounded-tl-[6px] bg-[#fcfbf8] dark:bg-[#2c2b29] px-3.5 text-ink/40"
                      >
                        <i />
                        <i />
                        <i />
                      </p>
                    ) : (
                      <p
                        aria-busy={message.status === "streaming"}
                        data-pick={message.status === "done" ? "" : undefined}
                        className={cn(
                          "min-w-0 max-w-[82%] whitespace-pre-wrap break-words rounded-[20px] rounded-tl-[6px] bg-[#fcfbf8] dark:bg-[#2c2b29] px-3.5 py-2",
                          message.status === "failed"
                            ? "text-ink/55"
                            : "text-ink",
                        )}
                      >
                        <AnswerText text={message.text} />
                      </p>
                    )}
                  </div>
                ) : (
                  <p
                    key={message.id}
                    data-pick=""
                    className="nyaki-chat-pop ml-auto w-fit max-w-[78%] whitespace-pre-wrap break-words rounded-[20px] rounded-br-[6px] bg-ink px-3.5 py-2 text-cream"
                  >
                    {message.text}
                  </p>
                ),
              )}
              {typing ? (
                <div className="nyaki-chat-pop flex items-start gap-2">
                  <NyakiFace className="size-8 ring-2 ring-[#fcfbf8] dark:ring-[#2c2b29]" />
                  <p
                    role="status"
                    aria-label={typingLabel}
                    className="nyaki-chat-dots flex h-9 items-center gap-1 rounded-[20px] rounded-tl-[6px] bg-[#fcfbf8] dark:bg-[#2c2b29] px-3.5 text-ink/40"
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
                disabled={typing || sending}
                onClick={() => ask(choice.label, choice.reply, choice.next)}
                className="rounded-full bg-[#fcfbf8] dark:bg-[#2c2b29] px-3.5 py-1.5 text-[13px] text-ink ring-1 ring-ink/10 transition-colors hover:bg-ink hover:text-cream hover:ring-ink disabled:opacity-40 dark:hover:bg-ink"
              >
                {choice.label}
              </button>
            ))}
          </div>

          {/* 아래 입력칸 — 냐키 AI에게 묻는 칸. 서버에 AI가 꺼져 있으면 자물쇠. */}
          {aiChat ? (
            <form
              className="px-3.5 pb-3"
              onSubmit={(event) => {
                event.preventDefault();
                void send();
              }}
            >
              <div
                style={ROUND_SHADOW}
                className="flex items-end gap-2 rounded-[22px] bg-[#fcfbf8] dark:bg-[#2c2b29] py-1.5 pl-4 pr-1.5"
              >
                <textarea
                  ref={draftRef}
                  rows={1}
                  value={draft}
                  maxLength={MAX_QUESTION}
                  disabled={outOfTickets}
                  aria-label={`${name}에게 질문`}
                  placeholder={
                    outOfTickets ? VOICES[voice].noTickets : VOICES[voice].ask
                  }
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    // 한글 조합 중 Enter는 글자를 끝내는 것이라 보내지 않는다.
                    if (
                      event.key !== "Enter" ||
                      event.shiftKey ||
                      event.nativeEvent.isComposing ||
                      event.keyCode === 229
                    )
                      return;
                    event.preventDefault();
                    void send();
                  }}
                  className="max-h-[120px] min-w-0 flex-1 resize-none self-center overflow-y-hidden bg-transparent py-1 text-[14px] leading-snug text-ink outline-none placeholder:text-ink/40 disabled:cursor-not-allowed"
                />
                <button
                  type="submit"
                  disabled={
                    outOfTickets || sending || typing || draft.trim() === ""
                  }
                  aria-label="보내기"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-cream transition-opacity disabled:opacity-25"
                >
                  <SendIcon />
                </button>
              </div>
            </form>
          ) : (
            <div className="px-3.5 pb-3.5">
              <div
                style={ROUND_SHADOW}
                className="flex items-center gap-2 rounded-full bg-[#fcfbf8] dark:bg-[#2c2b29] py-1.5 pl-4 pr-1.5"
              >
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4 shrink-0 text-ink/40"
                >
                  <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
                  <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
                </svg>
                <p className="min-w-0 flex-1 truncate text-[13px] text-ink/45">
                  {locked}
                </p>
                <button
                  type="button"
                  disabled
                  aria-label="보내기 — 지금은 쓸 수 없어요"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink/10 text-ink/35"
                >
                  <SendIcon />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      <button
        ref={buttonRef}
        type="button"
        onClick={open ? closeChat : openChat}
        aria-label={open ? `${name}와 대화 닫기` : `${name}에게 물어보기`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        style={LAUNCHER_SHADOW}
        className={cn(
          "fixed right-4 z-40 flex size-14 items-center justify-center overflow-hidden rounded-full transition-transform duration-200 hover:-translate-y-0.5 active:scale-95 sm:right-6",
          voice === "person"
            ? "bg-white ring-1 ring-black/10 dark:ring-white/15"
            : "bg-[#1d1c1a] ring-1 ring-black/5 dark:bg-[#2a2927] dark:ring-white/15",
          lift,
        )}
      >
        <LauncherFace voice={voice} />
      </button>
    </div>
  );
}
