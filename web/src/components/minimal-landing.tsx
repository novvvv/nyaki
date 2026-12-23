"use client";

import Link from "next/link";
import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import { MinimalLabel } from "@/components/minimal-ui";
import { NyakiFace } from "@/components/nyaki-chat";
import { useNyakiImage } from "@/lib/nyaki-skin";
import { PLANS } from "@/lib/pricing-plans";
import { cn } from "@/lib/utils";

/** 냐키 AI 해설(준비 중)의 예시 — 실제 답이 아니라 보여 주기용으로 적어 둔 것이다. */
export const AI_SAMPLE = {
  sentence: "雨が降りそうだね。",
  meaning: "비가 올 것 같네.",
  reading: "あめがふりそうだね",
  grammar: "降る(내리다) + そう — 모습을 보고 ‘곧 ~할 것 같다’고 짐작할 때",
};

/** 냐키 AI 해설을 소개하는 한 문단 — 두 스킨이 같이 쓴다. 아직 없는 기능이라 앞으로의 일로 쓴다. */
export const AI_INTRO =
  "애니 대사도, 교재 예문도 그대로 넣으면 냐키가 읽는 법 · 뜻 · 문법을 풀어 주고, 마음에 드는 단어는 바로 내 단어장에 담을 수 있게 만들고 있어요. 웹과 맥 냐키 앱에서 함께 쓸 수 있어요.";

/** 소개 화면 첫 문장 — 두 스킨이 같이 쓴다. */
export const LANDING_TITLE = ["잊어버리기 직전에,", "냐키가 다시 꺼내 줄게요"] as const;
export const LANDING_LEAD =
  "애니 대사도, 노래 가사도 내 단어장에 담아 두면 간격 반복으로 오래 기억하게 도와줘요.";

/** 움직임이 시작되는 때를 늦추는 값 — CSS가 var(--land-delay)로 읽는다. */
function delay(ms: number): CSSProperties {
  return { "--land-delay": `${ms}ms` } as CSSProperties;
}

/**
 * 화면에 들어오면 한 번 true가 된다 — 내리면서 나타나는 움직임의 시작 신호.
 * 동작 줄이기를 켠 사람은 CSS가 처음부터 다 보여 주므로 여기서 따로 다루지 않는다.
 */
function useInView<T extends Element>(threshold = 0.25) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [threshold]);
  return [ref, inView] as const;
}

/** 내리다 화면에 들어오면 아래에서 살짝 떠오른다. 안의 .land-pop은 이때 차례로 나타난다. */
function Reveal({
  children,
  className,
  wait = 0,
}: {
  children: ReactNode;
  className?: string;
  wait?: number;
}) {
  const [ref, inView] = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={cn("land-reveal", inView && "is-visible", className)}
      style={delay(wait)}
    >
      {children}
    </div>
  );
}

// ── 첫 화면: 저절로 넘어가는 단어 카드 ──────────────────────────────

type DeckWord = {
  term: string;
  reading: string;
  meaning: string;
  grade: "again" | "know";
  note: string;
};

/** 카드 넷 — 앞면(단어) → 뒷면(읽기 · 뜻) → 모름/외움 → 다음 카드. */
const DECK: DeckWord[] = [
  { term: "猫", reading: "ねこ", meaning: "고양이", grade: "know", note: "다음 복습 · 3일 뒤" },
  { term: "雨", reading: "あめ", meaning: "비", grade: "again", note: "곧 다시 나와요" },
  { term: "夢", reading: "ゆめ", meaning: "꿈", grade: "know", note: "다음 복습 · 8일 뒤" },
  { term: "空", reading: "そら", meaning: "하늘", grade: "know", note: "다음 복습 · 3주 뒤" },
];

type Phase = "front" | "back" | "graded" | "leave";
const PHASE_MS: Record<Phase, number> = { front: 1600, back: 1700, graded: 1300, leave: 450 };
const NEXT_PHASE: Record<Phase, Phase> = { front: "back", back: "graded", graded: "leave", leave: "front" };

/**
 * 테스트 화면을 줄인 그림 — 카드가 뒤집히고, 모름/외움이 눌리고, 다음 복습일이 뜬 뒤
 * 다음 카드가 들어온다. 옆의 냐키는 외움이면 깡충 뛴다. 누를 수는 없다.
 * 동작 줄이기를 켠 사람에게는 첫 카드에 멈춰 있다.
 */
function FlipDeck() {
  const nyaki = useNyakiImage();
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("front");

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => {
      if (phase === "leave") setIndex((current) => (current + 1) % DECK.length);
      setPhase(NEXT_PHASE[phase]);
    }, PHASE_MS[phase]);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const word = DECK[index];
  const flipped = phase !== "front";
  const graded = phase === "graded" || phase === "leave";

  return (
    <figure className="relative flex flex-col items-center">
      <figcaption className="sr-only">
        단어 카드를 뒤집어 보고 모름 · 외움을 누르면, 냐키가 다음 복습일을 정해 주는 모습
      </figcaption>
      <div aria-hidden className="flex flex-col items-center">
        <div className="land-card-scene relative h-64 w-52">
          {/* 뒤에 쌓인 카드 두 장 — 넘길 카드가 더 있다는 느낌만. */}
          <div className="land-card-paper absolute inset-0 -rotate-6 opacity-60" />
          <div className="land-card-paper absolute inset-0 rotate-3 opacity-80" />
          <div
            key={index}
            className={cn("land-deal absolute inset-0", phase === "leave" && "is-leaving")}
          >
            <div className={cn("land-card size-full", flipped && "is-flipped")}>
              <div className="land-card-face land-card-paper flex flex-col items-center justify-center">
                <span lang="ja" className="text-7xl leading-none text-ink">
                  {word.term}
                </span>
                <span className="mt-8 text-xs text-ink/45">뜻이 떠오르나요?</span>
              </div>
              <div className="land-card-face land-card-back land-card-paper flex flex-col items-center justify-center">
                <span lang="ja" className="text-5xl leading-none text-ink">
                  {word.term}
                </span>
                <span lang="ja" className="mt-4 text-base text-ink/55">
                  {word.reading}
                </span>
                <span className="mt-1 text-lg text-ink">{word.meaning}</span>
              </div>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={nyaki(graded && word.grade === "know" ? "happy" : "normal")}
            alt=""
            width={900}
            height={1206}
            className={cn(
              "land-cat pointer-events-none absolute -bottom-2 -right-20 h-auto w-24 sm:-right-28 sm:w-28",
              graded && word.grade === "know" && "is-happy",
            )}
          />
        </div>
        <div className="mt-7 flex gap-2">
          <span className={cn("land-grade", graded && word.grade === "again" && "is-pressed")}>
            모름
          </span>
          <span className={cn("land-grade", graded && word.grade === "know" && "is-pressed")}>
            외움
          </span>
        </div>
        <p className={cn("land-note mt-3 h-5 text-xs text-ink/55", graded && "is-shown")}>
          {word.note}
        </p>
      </div>
    </figure>
  );
}

// ── 이렇게 외워요: 담기 · 복습 · 기억 ────────────────────────────────

/** .land-pop이 나타나는 차례 — Reveal이 화면에 들어온 뒤로부터. */
function pop(ms: number): CSSProperties {
  return { "--land-pop-delay": `${ms}ms` } as CSSProperties;
}

/** 담기 — 어디서 온 단어든 같은 단어장으로. 꼬리표가 하나씩 떨어진다. */
function CollectVisual() {
  const labels = ["애니 대사", "J-POP 가사", "교재 예문"];
  return (
    <div className="flex flex-wrap gap-2">
      {labels.map((label, index) => (
        <span
          key={label}
          className="land-pop rounded-full border border-ink/20 px-3 py-1 text-xs text-ink/75"
          style={pop(250 + index * 160)}
        >
          {label}
        </span>
      ))}
      <span
        className="land-pop rounded-full border border-dashed border-ink/40 px-3 py-1 text-xs text-ink/60"
        style={pop(250 + labels.length * 160)}
      >
        + 직접 추가
      </span>
    </div>
  );
}

/** 복습 — 외움을 누를수록 다음 복습이 멀어진다. 간격이 하나씩 늘어난다. */
function ReviewVisual() {
  const gaps = ["1일", "3일", "8일", "3주"];
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink">
        {gaps.map((gap, index) => (
          <Fragment key={gap}>
            {index > 0 ? (
              <span className="land-pop text-ink/30" style={pop(200 + index * 220)}>
                →
              </span>
            ) : null}
            <span
              className="land-pop rounded-full bg-ink/[0.06] px-2.5 py-1 tabular-nums"
              style={pop(300 + index * 220)}
            >
              {gap}
            </span>
          </Fragment>
        ))}
      </div>
      <p className="land-pop mt-3 text-xs text-ink/50" style={pop(300 + gaps.length * 220)}>
        ‘외움’을 누를수록 다음 복습이 멀어져요
      </p>
    </div>
  );
}

/**
 * 기억 — 망각곡선. 복습 없이 떨어지는 점선과, 복습할 때마다 다시 올라가며 점점
 * 천천히 떨어지는 실선이 그려진다. 그림일 뿐 실제 계산값은 아니다.
 */
function RememberVisual() {
  const reviews = [30, 80, 150];
  return (
    <div className="w-full max-w-[260px]">
      <svg viewBox="0 0 240 60" aria-hidden className="h-16 w-full overflow-visible">
        <path
          d="M0 6 Q30 46 240 56"
          fill="none"
          stroke="currentColor"
          strokeDasharray="3 4"
          className="land-fade text-ink/30"
        />
        <path
          d="M0 6 Q12 28 30 32 L30 6 Q55 24 80 28 L80 6 Q115 20 150 24 L150 6 Q195 16 240 18"
          pathLength={1}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
          className="land-draw text-ink"
        />
        {reviews.map((x, index) => (
          <circle
            key={x}
            cx={x}
            cy={6}
            r={4}
            className="land-pop land-dot fill-cream stroke-ink"
            strokeWidth={1.5}
            style={pop(500 + index * 420)}
          />
        ))}
      </svg>
      <div className="mt-2 flex gap-4 text-xs text-ink/55">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full border border-ink" />
          복습할수록 오래 기억
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 border-t border-dashed border-ink/40" />
          복습 안 하면
        </span>
      </div>
    </div>
  );
}

const STEPS: { title: string; body: string; visual: ReactNode }[] = [
  {
    title: "담기",
    body: "애니 대사, 노래 가사, 교재 예문까지 단어장과 빈칸 노트에 내 마음대로 담아요.",
    visual: <CollectVisual />,
  },
  {
    title: "복습",
    body: "카드를 넘기며 ‘모름 / 외움’만 누르세요. 다음에 언제 볼지는 SM-2 간격 반복이 정해요.",
    visual: <ReviewVisual />,
  },
  {
    title: "기억",
    body: "복습할수록 기억이 천천히 흐려져요. 잊어버리기 직전에 냐키가 다시 꺼내 줘요.",
    visual: <RememberVisual />,
  },
];

// ── 냐키 AI 해설(준비 중): 말풍선이 하나씩 도착하는 채팅 ─────────────────

/**
 * 맥 냐키 앱 채팅과 같은 모양 — 내 문장(검은 말풍선)을 보내면 냐키가 잠깐 입력 중이다가
 * 읽기 · 뜻, 문법 말풍선을 차례로 보내고, 마지막에 단어장에 추가 알약이 뜬다.
 */
function AiChat() {
  const [ref, inView] = useInView<HTMLElement>(0.35);
  return (
    <figure
      ref={ref}
      className={cn(
        "land-chat w-full max-w-md justify-self-center bg-subtle p-5 sm:p-6 md:justify-self-end",
        inView && "is-visible",
      )}
    >
      <figcaption className="sr-only">
        냐키 AI 해설 미리보기 — {AI_SAMPLE.sentence}의 읽는 법 · 뜻 · 문법
      </figcaption>
      <div aria-hidden>
        <div className="flex justify-end">
          <p
            className="land-pop land-bubble land-bubble-me max-w-[85%] bg-ink px-4 py-2.5 text-base text-cream"
            style={pop(0)}
          >
            {AI_SAMPLE.sentence}
          </p>
        </div>
        <div className="mt-5 flex items-start gap-2.5">
          <span className="land-pop" style={pop(450)}>
            <NyakiFace className="size-8 ring-1 ring-ink/10" />
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="land-pop text-xs text-ink/55" style={pop(450)}>
              냐키
            </p>
            {/* 입력 중 점 셋과 첫 답이 같은 칸에 겹친다 — 점이 사라지며 답이 들어온다. */}
            <div className="grid">
              <span
                className="land-typing land-bubble land-bubble-nyaki col-start-1 row-start-1 inline-flex h-10 w-16 items-center justify-center gap-1 self-start border border-ink/10 bg-cream"
                style={pop(500)}
              >
                <i />
                <i />
                <i />
              </span>
              <div
                className="land-pop land-bubble land-bubble-nyaki col-start-1 row-start-1 w-fit max-w-full border border-ink/10 bg-cream px-4 py-3 text-ink"
                style={pop(1500)}
              >
                <p lang="ja" className="text-lg leading-loose">
                  <ruby>
                    雨<rt className="text-[0.55em] text-ink/55">あめ</rt>
                  </ruby>
                  が
                  <ruby>
                    降<rt className="text-[0.55em] text-ink/55">ふ</rt>
                  </ruby>
                  りそうだね。
                </p>
                <p className="text-sm text-ink/70">{AI_SAMPLE.meaning}</p>
              </div>
            </div>
            <div
              className="land-pop land-bubble land-bubble-nyaki w-fit max-w-full border border-ink/10 bg-cream px-4 py-3 text-sm leading-relaxed text-ink/85"
              style={pop(2200)}
            >
              <span className="font-semibold text-ink">降りそう</span>는 降る(내리다)에
              そう가 붙은 거다냥. 하늘을 보고 ‘곧 ~할 것 같다’고 짐작할 때 쓴다냥.
            </div>
            <div className="land-pop flex flex-wrap gap-1.5 pt-1" style={pop(2800)}>
              <span className="rounded-full bg-ink px-3 py-1 text-xs text-cream">
                단어장에 추가
              </span>
              <span className="rounded-full border border-ink/15 bg-cream px-3 py-1 text-xs text-ink/70">
                예문 더 보기
              </span>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}

// ── 화면 ────────────────────────────────────────────────────────────

/**
 * 미니멀 스킨의 소개 페이지(로그인 안 한 사람).
 * 첫 화면 — 왼쪽 제목 · 한 문장 · 시작하기, 오른쪽 저절로 넘어가는 단어 카드와 냐키.
 * 그 아래 이렇게 외워요(담기 · 복습 · 기억), 냐키 AI 해설(준비 중), 요금제.
 * 움직임은 globals.css의 land-* 규칙이고, 동작 줄이기를 켜면 모두 멈춰 보인다.
 */
export function MinimalLanding() {
  return (
    <main className="mx-auto w-full max-w-5xl overflow-x-clip break-keep px-6 pb-24 text-sm">
      <section className="grid items-center gap-14 pb-20 pt-10 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:pb-24 md:pt-16">
        <div className="flex flex-col items-start">
          <h1
            className="land-rise text-[2rem] font-semibold leading-[1.3] tracking-[-0.01em] text-ink sm:text-[2.6rem]"
            style={delay(0)}
          >
            <span className="block">{LANDING_TITLE[0]}</span>
            <span className="block">{LANDING_TITLE[1]}</span>
          </h1>
          <p
            className="land-rise mt-5 max-w-md text-base leading-relaxed text-ink/65"
            style={delay(120)}
          >
            {LANDING_LEAD}
          </p>
          <div
            className="land-rise mt-9 flex flex-wrap items-center gap-x-5 gap-y-3"
            style={delay(240)}
          >
            <Link
              href="/login?next=%2Fword-books"
              className="inline-flex h-11 items-center rounded-full bg-ink px-6 text-[15px] text-cream transition-colors hover:bg-ink/85"
            >
              무료로 시작하기
            </Link>
            <a
              href="#ai"
              className="group inline-flex items-center gap-2 text-ink/65 transition-colors hover:text-ink"
            >
              <span className="rounded-full border border-ink/25 px-2 py-0.5 text-[11px] tracking-wide text-ink">
                NEW
              </span>
              냐키 AI 해설 준비 중
              <span aria-hidden className="transition-transform group-hover:translate-x-0.5">
                →
              </span>
            </a>
          </div>
        </div>
        <div className="land-rise flex justify-center pr-16 sm:pr-24" style={delay(320)}>
          <FlipDeck />
        </div>
      </section>

      <section aria-labelledby="steps-title" className="border-t border-taupe py-16">
        <Reveal>
          <MinimalLabel id="steps-title">이렇게 외워요</MinimalLabel>
        </Reveal>
        <ol className="mt-8 grid gap-12 md:grid-cols-3 md:gap-10">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Reveal wait={index * 140}>
                <p className="tabular-nums text-ink/40">{String(index + 1).padStart(2, "0")}</p>
                <h3 className="mt-1 text-xl font-semibold text-ink">{step.title}</h3>
                <p className="mt-2 leading-relaxed text-ink/65">{step.body}</p>
                <div className="mt-6 flex min-h-20 items-start">{step.visual}</div>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      <section
        id="ai"
        aria-labelledby="ai-title"
        className="grid scroll-mt-24 items-center gap-10 border-t border-taupe py-16 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
      >
        <Reveal>
          <p className="flex items-baseline gap-2 text-xs text-ink/50">
            <span className="text-ink/70">냐키 AI 해설</span>
            <span>준비 중</span>
          </p>
          <h2 id="ai-title" className="mt-2 text-2xl font-semibold leading-snug text-ink">
            모르는 문장은 냐키에게
          </h2>
          <p className="mt-3 max-w-sm leading-relaxed text-ink/65">{AI_INTRO}</p>
        </Reveal>
        <AiChat />
      </section>

      <section aria-labelledby="plans-title" className="border-t border-taupe pt-16">
        <Reveal>
          <div className="flex items-baseline gap-3">
            <MinimalLabel id="plans-title">요금제</MinimalLabel>
            <span className="text-xs text-ink/50">준비 중</span>
          </div>
          <p className="mt-1.5 text-ink/60">
            기본 기능은 무료예요. 유료 플랜은 준비 중이고, 가격은 바뀔 수 있어요.
          </p>
          <ul className="mt-3 border-t border-taupe">
            {PLANS.map((plan) => (
              <li
                key={plan.id}
                className="grid grid-cols-[4rem_6.5rem_minmax(0,1fr)] items-baseline gap-3 border-b border-taupe py-2"
              >
                <span className="text-ink">{plan.name}</span>
                <span className="whitespace-nowrap font-semibold tabular-nums text-ink">
                  {plan.price}
                  {plan.per ? (
                    <span className="ml-1 text-xs font-normal text-ink/55">{plan.per}</span>
                  ) : null}
                </span>
                <span className="text-ink/65">{plan.summary}</span>
              </li>
            ))}
          </ul>
          <Link
            href="/pricing"
            className="mt-3 inline-block text-ink/60 underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
          >
            요금제 자세히 보기
          </Link>
        </Reveal>
      </section>
    </main>
  );
}
