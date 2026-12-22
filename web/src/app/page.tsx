"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { useAuth } from "@/components/auth-provider";
import { CatEarsMark } from "@/components/cat-ears-mark";
import { MinimalLabel } from "@/components/minimal-ui";
import { NyakiFace } from "@/components/nyaki-chat";
import { WebHome } from "@/components/web-home";
import { pictureWords, WordCard } from "@/components/word-card";
import { useAppMode } from "@/lib/app-mode";
import { useNyakiImage } from "@/lib/nyaki-skin";
import { useSiteSkin } from "@/lib/site-skin";
import { LANDING_CARDS } from "@/lib/packs";
import { PLANS } from "@/lib/pricing-plans";
import { cn } from "@/lib/utils";

// import { PricingSection } from "@/components/pricing-section"; // 플랜 섹션 일단 주석처리

/** 형광펜 밑줄 — 글자 아래쪽 절반에만 칠한다. 색은 분홍 토큰(다크에서는 저절로 옅어진다). */
function Mark({ children }: { children: ReactNode }) {
  return (
    <mark className="bg-transparent bg-[linear-gradient(transparent_58%,var(--nyaki-blush)_58%)] px-0.5 text-ink">
      {children}
    </mark>
  );
}

/** 이미지 연상 — 그림 한 장이 단어 하나로 이어진다. */
function PictureToWord() {
  return (
    <div className="flex items-center gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/cards/N5_1_aki.webp"
        alt=""
        width={720}
        height={793}
        loading="lazy"
        className="size-16 rounded-lg bg-white object-cover object-top ring-1 ring-ink/10"
      />
      <div className="text-center">
        <p className="text-xs leading-none text-ink/60">あき</p>
        <p className="mt-1 font-serif text-4xl font-bold leading-none text-ink">
          秋
        </p>
      </div>
    </div>
  );
}

/** 쇼츠 — 유튜브 재생 아이콘 하나. 유튜브의 표시라 그 빨강을 그대로 쓴다. */
function ShortsIcon() {
  return (
    <svg viewBox="0 0 28 20" aria-hidden className="h-12 w-auto">
      <rect width="28" height="20" rx="6" fill="#ff0033" />
      <path d="M11 6v8l7-4z" fill="#fff" />
    </svg>
  );
}

/**
 * 망각곡선 — 복습 없이 떨어지는 점선과, 복습할 때마다 다시 올라가며 점점
 * 천천히 떨어지는 실선. 그림일 뿐 실제 계산값은 아니다.
 * 복습한 점은 테스트 화면의 "공부한 날"과 같은 표시(분홍 + 검은 테두리)다.
 */
function ForgettingCurve() {
  const reviews = [30, 80, 150];
  return (
    <div className="w-full max-w-[240px]">
      <svg viewBox="0 0 240 60" aria-hidden className="h-14 w-full">
        <path
          d="M0 6 Q30 46 240 56"
          fill="none"
          stroke="currentColor"
          strokeDasharray="3 4"
          className="text-ink/30"
        />
        <path
          d="M0 6 Q12 28 30 32 L30 6 Q55 24 80 28 L80 6 Q115 20 150 24 L150 6 Q195 16 240 18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
          className="text-ink"
        />
        {reviews.map((x) => (
          <circle
            key={x}
            cx={x}
            cy={6}
            r={4}
            className="fill-blush stroke-ink"
            strokeWidth={1.5}
          />
        ))}
      </svg>
      <div className="mt-2 flex gap-4 text-xs text-ink/60">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full border border-ink bg-blush" />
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

/** 내 단어장 — 어디서 왔든 같은 단어장에 담긴다. */
function CustomChips() {
  return (
    <div className="flex flex-wrap gap-2">
      {["애니 대사", "J-POP 가사", "자주 틀리는 단어"].map((label) => (
        <span
          key={label}
          className="rounded-full border border-ink/15 px-3 py-1 text-xs text-ink/75"
        >
          {label}
        </span>
      ))}
      <span className="rounded-full border border-dashed border-ink/40 px-3 py-1 text-xs text-ink/60">
        + 직접 추가
      </span>
    </div>
  );
}

/** 냐키 AI 해설(준비 중)의 예시 — 실제 답이 아니라 보여 주기용으로 적어 둔 것이다. */
const AI_SAMPLE = {
  sentence: "雨が降りそうだね。",
  meaning: "비가 올 것 같네.",
  reading: "あめがふりそうだね",
  grammar: "降る(내리다) + そう — 모습을 보고 ‘곧 ~할 것 같다’고 짐작할 때",
};

/**
 * 냐키 AI 해설 미리보기 — 맥 냐키 앱 채팅과 같은 모양(연한 회색 바탕, 내 말은 검은
 * 말풍선, 냐키 답은 흰 말풍선과 그 아래 알약). 그림일 뿐 누를 수 없다.
 */
function AiChatPreview() {
  return (
    <figure className="w-full max-w-md rounded-3xl bg-subtle p-5 sm:p-6">
      <figcaption className="sr-only">
        냐키 AI 해설 미리보기 — {AI_SAMPLE.sentence}의 읽는 법 · 뜻 · 문법
      </figcaption>
      <div aria-hidden>
        <div className="flex justify-end">
          <p className="max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-base text-cream">
            {AI_SAMPLE.sentence}
          </p>
        </div>
        <div className="mt-5 flex items-start gap-2.5">
          <NyakiFace className="size-8 ring-1 ring-ink/10" />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs text-ink/60">냐키</p>
            <div className="w-fit max-w-full rounded-2xl rounded-tl-md bg-card px-4 py-3 text-ink">
              <p className="text-lg leading-loose">
                <ruby>
                  雨<rt className="text-[0.55em] text-ink/60">あめ</rt>
                </ruby>
                が
                <ruby>
                  降<rt className="text-[0.55em] text-ink/60">ふ</rt>
                </ruby>
                りそうだね。
              </p>
              <p className="text-sm text-ink/75">{AI_SAMPLE.meaning}</p>
            </div>
            <div className="w-fit max-w-full rounded-2xl rounded-tl-md bg-card px-4 py-3 text-sm leading-relaxed text-ink/85">
              <span className="font-medium text-ink">降りそう</span>는 降る(내리다)에
              そう가 붙은 거다냥. 하늘을 보고 ‘곧 ~할 것 같다’고 짐작할 때
              쓴다냥.
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <span className="rounded-full bg-ink px-3 py-1 text-xs font-medium text-cream">
                단어장에 추가
              </span>
              <span className="rounded-full border border-ink/15 bg-card px-3 py-1 text-xs text-ink/75">
                예문 더 보기
              </span>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}

/** 냐키 AI 해설을 소개하는 한 문단 — 두 스킨이 같이 쓴다. 아직 없는 기능이라 앞으로의 일로 쓴다. */
const AI_INTRO =
  "애니 대사도, 교재 예문도 그대로 넣으면 냐키가 읽는 법 · 뜻 · 문법을 풀어 주고, 마음에 드는 단어는 바로 내 단어장에 담을 수 있게 만들고 있어요. 웹과 맥 냐키 앱에서 함께 쓸 수 있어요.";

/** 첫 화면의 새 소식 알약 — 누르면 AI 해설 섹션으로 내려간다. */
function AiBadge() {
  return (
    <a
      href="#ai"
      className="mt-8 inline-flex items-center gap-2 rounded-full border border-ink/15 py-1 pl-1 pr-3 text-sm text-ink/75 transition-colors hover:border-ink/40 hover:text-ink"
    >
      <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-semibold text-cream">
        NEW
      </span>
      냐키 AI 해설 준비 중
      <span aria-hidden>→</span>
    </a>
  );
}

/** 냐키 스킨의 AI 해설 섹션 — 왼쪽 글, 오른쪽 채팅 미리보기. */
function AiSection() {
  return (
    <section
      id="ai"
      className="grid scroll-mt-24 items-center gap-12 border-t border-ink/10 py-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16"
    >
      <SectionHead title="모르는 문장은 냐키에게" status="준비 중">
        {AI_INTRO}
      </SectionHead>
      <div className="flex lg:justify-end">
        <AiChatPreview />
      </div>
    </section>
  );
}

// 그림 단어장(준비 중)과 지금 쓸 수 있는 복습 · 내 단어장을 함께 소개한다.
const FEATURES: { title: string; visual: ReactNode; body: ReactNode }[] = [
  {
    title: "그림 한 장, 단어 하나 — 이미지 연상 학습",
    visual: <PictureToWord />,
    body: (
      <>
        글자 뜻만 빽빽하게 외우면 금방 잊어버리잖아요. 시각 정보와 단어를 함께
        기억하는 이미지 연상법으로,{" "}
        <Mark>뜻을 떠올리기 전에 장면부터 먼저 생각나게</Mark> 만들었어요.
      </>
    ),
  },
  {
    title: "쇼츠로 가볍게, 복습은 꼼꼼하게",
    visual: <ShortsIcon />,
    body: (
      <>
        쇼츠에서 스치듯 본 단어들, <Mark>냐키 단어장에 쏙 담아두고</Mark> 제대로
        내 것으로 만들어 보세요.
      </>
    ),
  },
  {
    title: "망각곡선을 이기는 SM-2 간격 반복 알고리즘",
    visual: <ForgettingCurve />,
    body: (
      <>
        ‘모름 / 외움’만 콕콕 눌러주세요. 검증된 SM-2 알고리즘이 내 기억력을
        계산해서, <Mark>머릿속에서 지워지기 직전 가장 완벽한 타이밍</Mark>에
        냐키가 다시 꺼내 보여줄게요.
      </>
    ),
  },
  {
    title: "내 마음대로 채우는 나만의 커스텀 단어장",
    visual: <CustomChips />,
    body: (
      <>
        기본 단어장만으로는 아쉽잖아요. 애니에서 들은 대사, J-POP 가사, 내가
        자주 틀리는 단어까지 직접 추가해서 나만의 단어장을 만들고,{" "}
        <Mark>똑같이 SM-2 알고리즘으로 관리</Mark>할 수 있어요.
      </>
    ),
  },
];

/** 랜딩에 보이는 카드 — 예전 N5 그림 단어 팩의 카드들. */
const SAMPLE_CARDS = pictureWords(LANDING_CARDS);

/** 섹션 머리 — 명조 제목, 그 아래 상태(준비 중)와 한 문장. 꼬리표를 제목 위에 따로 달지 않는다. */
function SectionHead({
  title,
  status,
  children,
}: {
  title: string;
  status?: string;
  children?: ReactNode;
}) {
  return (
    <div className="max-w-md">
      <h2 className="text-balance font-serif text-3xl font-bold leading-tight tracking-[-0.01em] text-ink sm:text-4xl">
        {title}
      </h2>
      {status ? (
        <p className="mt-3 text-sm font-medium text-ink/60">{status}</p>
      ) : null}
      {children ? (
        <p className="mt-4 text-base leading-relaxed text-ink/75">{children}</p>
      ) : null}
    </div>
  );
}

/** 메인의 요금제 — 가격만 짧게, 자세한 건 /pricing. 칸은 카드 대신 선으로 가른다. */
function PlansTeaser() {
  return (
    <section className="grid gap-12 border-t border-ink/10 py-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <div>
        <SectionHead title="요금제" status="준비 중">
          기본 기능은 무료예요. 유료 플랜은 준비 중이고, 가격은 바뀔 수 있어요.
        </SectionHead>
        <Link
          href="/pricing"
          className="mt-8 inline-flex h-11 items-center rounded-lg border border-ink/80 px-5 text-sm font-medium text-ink transition-colors hover:bg-subtle"
        >
          요금제 자세히 보기
        </Link>
      </div>
      <ul className="grid self-start border-y border-ink/10 sm:grid-cols-3 sm:divide-x sm:divide-ink/10">
        {PLANS.map((plan) => (
          <li
            key={plan.id}
            className={cn(
              "border-t-2 py-8 first:pl-0 sm:px-6 sm:last:pr-0",
              // 강조할 칸은 바탕색을 바꾸지 않고 위에 굵은 선 하나.
              plan.highlight ? "border-t-ink" : "border-t-transparent",
            )}
          >
            <p className="text-sm font-medium text-ink">{plan.name}</p>
            <p className="mt-4 whitespace-nowrap text-ink">
              <span className="font-serif text-3xl font-bold tabular-nums">
                {plan.price}
              </span>
              {plan.per ? (
                <span className="ml-1 text-sm text-ink/60">{plan.per}</span>
              ) : null}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-ink/75">
              {plan.summary}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * 미니멀 스킨의 소개 페이지(로그인 안 한 사람).
 * 맨 위 가운데 제목 · 한 문장 · 로그인과 냐키, 그 아래 기능 넷(번호 · 제목 · 설명),
 * 마지막 줄에 그림 단어장 미리보기와 요금제를 나란히. 문구는 냐키 스킨의 소개 페이지와 같다.
 */
function MinimalLanding() {
  const nyaki = useNyakiImage();
  return (
    <main className="mx-auto w-full max-w-5xl break-keep px-6 pb-20 text-sm">
      {/* 첫 장 — 가운데 제목 · 한 문장 · 로그인. 그 아래 냐키가 첫 장의 밑줄 위로
          상반신만 보인다(그림의 잘린 허리는 밑줄에 걸친다). */}
      <section className="flex flex-col items-center border-b border-taupe pt-10 text-center">
        <h1 className="text-2xl font-semibold leading-snug text-ink">
          <span className="block">이미지 연상과 간격 반복으로 완성하는</span>
          <span className="block">JLPT N5 · N4 단어장</span>
        </h1>
        <p className="mt-3 max-w-md text-ink/60">
          뇌과학이 증명한 두 가지 암기법, 냐키가 제일 편하게 떠먹여 줄게요.
        </p>
        <a
          href="#ai"
          className="mt-3 text-xs text-ink/60 underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
        >
          NEW · 냐키 AI 해설 준비 중
        </a>
        <Link
          href="/login?next=%2Fword-books"
          className="mt-6 inline-flex h-10 items-center bg-ink px-5 text-cream transition-colors hover:bg-ink/85"
        >
          로그인
        </Link>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={nyaki("normal")}
          alt=""
          width={900}
          height={1206}
          className="pointer-events-none mt-8 h-40 w-36 object-cover object-top"
        />
      </section>

      {/* 기능 넷 — 번호 · 제목 · 설명. 그림은 빼고 글만. */}
      <ol className="mt-8 grid gap-x-12 gap-y-6 md:grid-cols-2">
        {FEATURES.map((feature, index) => (
          <li
            key={feature.title}
            className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2"
          >
            <span className="tabular-nums text-ink/40">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div>
              <h2 className="font-semibold text-ink">{feature.title}</h2>
              <p className="mt-1.5 leading-relaxed text-ink/70">
                {feature.body}
              </p>
            </div>
          </li>
        ))}
      </ol>

      <section
        id="ai"
        aria-labelledby="ai-title"
        className="mt-10 scroll-mt-24 border-t border-taupe pt-6"
      >
        <div className="flex items-baseline gap-3">
          <MinimalLabel id="ai-title">냐키 AI 해설</MinimalLabel>
          <span className="text-xs text-ink/50">준비 중</span>
        </div>
        <p className="mt-1.5 max-w-2xl text-ink/60">{AI_INTRO}</p>
        <dl className="mt-3 border-t border-taupe">
          {[
            ["문장", AI_SAMPLE.sentence],
            ["읽기", AI_SAMPLE.reading],
            ["뜻", AI_SAMPLE.meaning],
            ["문법", AI_SAMPLE.grammar],
          ].map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-baseline gap-2 border-b border-taupe py-2"
            >
              <dt className="text-xs text-ink/45">{label}</dt>
              <dd className={label === "문장" ? "text-base text-ink" : "text-ink/70"}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-10 grid gap-x-12 gap-y-10 border-t border-taupe pt-6 md:grid-cols-2">
        <section aria-labelledby="cards-title">
          <div className="flex items-baseline gap-3">
            <MinimalLabel id="cards-title">
              JLPT N5 · N4 그림 단어장
            </MinimalLabel>
            <span className="text-xs text-ink/50">준비 중</span>
          </div>
          <p className="mt-1.5 text-ink/60">
            유튜브 쇼츠에서 하루 한 장씩 먼저 공개하고, 차곡차곡 모아서
            단어장으로 올릴 예정이에요.
          </p>
          <ul className="mt-3 border-t border-taupe">
            {SAMPLE_CARDS.map((word, index) => (
              <li
                key={word.term}
                className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-baseline gap-2 border-b border-taupe py-2"
              >
                <span className="text-xs tabular-nums text-ink/45">
                  No.{String(index + 1).padStart(3, "0")}
                </span>
                <span>
                  <span className="text-base text-ink">{word.term}</span>{" "}
                  <span className="text-ink/55">
                    {word.reading} · {word.meaning}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="plans-title">
          <div className="flex items-baseline gap-3">
            <MinimalLabel id="plans-title">요금제</MinimalLabel>
            <span className="text-xs text-ink/50">준비 중</span>
          </div>
          <p className="mt-1.5 text-ink/60">
            기본 기능은 무료예요. 유료 플랜은 준비 중이고, 가격은 바뀔 수
            있어요.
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
                    <span className="ml-1 text-xs font-normal text-ink/55">
                      {plan.per}
                    </span>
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
        </section>
      </div>
    </main>
  );
}

/**
 * 로그인 상태를 확인하는 동안, 그리고 앱에서 오늘 화면으로 넘어가는 동안 —
 * 고양이만 보여 준다(로그인한 사람에게 소개 페이지가 번쩍이지 않게).
 */
function CatOnly() {
  const nyaki = useNyakiImage();
  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-6xl items-center justify-center px-6 py-16">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={nyaki("normal")}
        alt="Nyaki 고양이"
        width={1792}
        height={2400}
        className="block h-auto w-[min(320px,70vw)]"
      />
    </main>
  );
}

/**
 * 메인. 로그인한 사람에게는 오늘 할 일(WebHome), 앱에서는 오늘 화면으로 보낸다.
 * 로그인 안 한 사람에게는 냐키가 무엇인지 알려주는 짧은 랜딩을 보여준다.
 * 첫 화면 — 왼쪽 글(명조 제목 · 한 문장 · 버튼), 오른쪽 냐키와 그 앞에 놓인 카드 한 장.
 * 1280×800에서 제목 · 문장 · 버튼이 스크롤 없이 모두 보인다.
 * 그다음 그림 카드 세 장, 냐키 AI 해설(준비 중), 기능 넷, 요금제.
 */
export default function HomePage() {
  const { ready, user } = useAuth();
  const appMode = useAppMode();
  const router = useRouter();
  const nyaki = useNyakiImage();
  const siteSkin = useSiteSkin();
  // 앱에서는 메인(소개 · 미리보기) 대신 오늘 화면이 첫 화면이다.
  useEffect(() => {
    if (appMode && user) router.replace("/today");
  }, [appMode, user, router]);
  if (!ready || (appMode && user)) return <CatOnly />;
  // 브라우저에서 로그인했으면 오늘 할 일을 넓은 화면 모양으로.
  if (user) return <WebHome />;
  if (siteSkin === "minimal") return <MinimalLanding />;

  const [first] = SAMPLE_CARDS;

  return (
    <main className="mx-auto w-full max-w-6xl break-keep px-6">
      <section className="grid items-center gap-12 py-16 lg:min-h-[min(calc(100vh-4rem),56rem)] lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:py-12">
        <div className="flex min-w-0 flex-col items-start">
          <h1 className="font-serif text-4xl font-bold leading-[1.2] tracking-[-0.02em] text-ink [overflow-wrap:break-word] sm:text-5xl lg:text-[56px]">
            <span className="block text-balance">
              이미지 연상과 간격 반복으로 완성하는
            </span>
            <span className="block">JLPT N5 · N4 단어장</span>
          </h1>
          <p className="mt-6 max-w-md text-balance text-lg leading-relaxed text-ink/75">
            뇌과학이 증명한 두 가지 암기법, 냐키가 제일 편하게 떠먹여 줄게요.
          </p>
          <AiBadge />
          {/* 테스트 화면의 외움 버튼과 같은 모양 — 귀 · 눈이 달린 것이 주요 버튼이다. */}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/login?next=%2Fword-books"
              className="group relative inline-flex h-12 min-w-44 items-center justify-center whitespace-nowrap rounded-lg border border-ink bg-ink px-8 text-base font-medium text-cream transition-colors hover:bg-ink/85"
            >
              <CatEarsMark />
              로그인
            </Link>
            <a
              href="#cards"
              className="inline-flex h-12 items-center justify-center whitespace-nowrap rounded-lg border border-ink/80 px-6 text-base font-medium text-ink transition-colors hover:bg-subtle"
            >
              단어 카드 미리보기
            </a>
          </div>
        </div>

        {/* 냐키가 서 있고, 그 앞에 그림 카드 한 장이 비스듬히 놓인다. */}
        <div className="relative mx-auto w-full max-w-[420px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={nyaki("normal")}
            alt="Nyaki"
            width={1792}
            height={2400}
            className="ml-auto block h-auto w-[82%]"
          />
          {first ? (
            <WordCard
              word={first}
              no={1}
              className="absolute bottom-6 left-0 w-[44%] -rotate-6"
            />
          ) : null}
        </div>
      </section>

      <section id="cards" className="scroll-mt-24 border-t border-ink/10 py-24">
        <SectionHead title="JLPT N5 · N4 그림 단어장" status="준비 중">
          유튜브 쇼츠에서 하루 한 장씩 먼저 공개하고, 차곡차곡 모아서 단어장으로
          올릴 예정이에요.
        </SectionHead>
        {/* 카드를 겹치지 않고 크게 나란히 — 한 장씩 들여다볼 수 있게. */}
        <ul className="mt-14 grid grid-cols-[repeat(3,minmax(0,1fr))] gap-4 sm:gap-8">
          {SAMPLE_CARDS.map((word, index) => (
            <li key={word.term}>
              <WordCard
                word={word}
                no={index + 1}
                className="transition-transform duration-200 hover:-translate-y-1 motion-reduce:transition-none"
              />
            </li>
          ))}
        </ul>
      </section>

      <AiSection />

      {/* 기능 넷 — 같은 모양의 카드 네 장 대신, 그림 · 제목 · 글을 한 줄씩 선으로 가른다. */}
      <section className="border-t border-ink/10">
        <dl className="divide-y divide-ink/10">
          {FEATURES.map((feature) => (
            <div
              key={feature.title}
              className="grid gap-6 py-12 md:grid-cols-[16rem_minmax(0,1fr)] md:gap-12"
            >
              <div className="flex h-20 items-center">{feature.visual}</div>
              <div className="max-w-xl">
                <dt className="text-balance font-serif text-2xl font-bold leading-snug text-ink">
                  {feature.title}
                </dt>
                <dd className="mt-3 text-base leading-relaxed text-ink/75">
                  {feature.body}
                </dd>
              </div>
            </div>
          ))}
        </dl>
      </section>

      <PlansTeaser />
    </main>
  );
}
