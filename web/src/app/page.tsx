"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";

import { useAuth } from "@/components/auth-provider";
import { delay, Reveal } from "@/components/land-motion";
import {
  AiChat,
  BrowserFrame,
  BrowserShot,
  CatBubble,
  CatPic,
  FactList,
  Keys,
  MkButton,
  ScreenShot,
  SectionHead,
  SoonBadge,
  START_HREF,
} from "@/components/marketing";
import { useAppMode } from "@/lib/app-mode";
import { useNyakiImage } from "@/lib/nyaki-skin";
import { FREE_PHOTOS, PLANS } from "@/lib/pricing-plans";
import { cn } from "@/lib/utils";

/**
 * 냐키 소개(nyaki.kr 첫 화면) — 로그인과 상관없이 모두에게 같은 소개를 보여 준다.
 * 로그인한 사람의 첫 화면은 /dashboard다(로고 · 로그인 뒤 돌아오는 곳). 앱(홈 화면에
 * 설치)에서는 소개 대신 오늘 화면으로 보낸다.
 *
 * 화면 그림은 모두 예시 데이터로 찍은 실제 화면이다(public/screens, public/mac).
 * 움직임은 globals.css의 land-* · mk-* 규칙이고, 동작 줄이기를 켜면 멈춰 보인다.
 */
export default function HomePage() {
  const { ready, user } = useAuth();
  const appMode = useAppMode();
  const router = useRouter();
  useEffect(() => {
    if (appMode && user) router.replace("/today");
  }, [appMode, user, router]);
  if (appMode && (!ready || user)) return <CatOnly />;

  const start = user
    ? { href: "/dashboard", label: "내 단어장 열기" }
    : { href: START_HREF, label: "무료로 시작하기" };

  return (
    <main className="break-keep">
      <Hero start={start} />
      <WordStrip />
      <HowSection />
      <MacBand />
      <AiSection />
      <AdoptSection start={start} loggedIn={Boolean(user)} />
    </main>
  );
}

/** 앱에서 로그인 상태를 확인하는 동안, 그리고 오늘 화면으로 넘어가는 동안 — 고양이만. */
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

type Start = { href: string; label: string };

/* ── 첫 화면 ─────────────────────────────────────────────────────────── */

function Hero({ start }: { start: Start }) {
  return (
    <section className="relative">
      {/* 위에서 번지는 옅은 분홍 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[720px] bg-[radial-gradient(55%_60%_at_50%_0%,var(--mk-pink-soft),transparent)]"
      />
      <div className="relative mx-auto max-w-6xl px-5 pt-14 text-center sm:px-6 sm:pt-24">
        <Link
          href="/mac"
          className="land-rise inline-flex items-center gap-2 rounded-full border border-[var(--mk-line)] bg-[var(--mk-card)] py-1 pl-1 pr-3.5 text-[13px] text-[var(--mk-sub)] transition-colors hover:text-[var(--mk-ink)]"
          style={delay(0)}
        >
          <span className="rounded-full bg-[var(--mk-pink)] px-2 py-0.5 text-[12px] font-medium text-[var(--mk-rose-ink)]">
            곧 나와요
          </span>
          화면 속 일본어를 읽는 맥 앱<span aria-hidden>→</span>
        </Link>
        <h1
          className="mk-title land-rise mx-auto mt-6 text-balance text-[40px] leading-[1.14] sm:text-[64px] lg:text-[74px]"
          style={delay(80)}
        >
          까먹을 때쯤,
          <br />
          냐키가 다시 물어봐요
        </h1>
        <p
          className="land-rise mx-auto mt-6 max-w-xl text-pretty text-[17px] leading-[1.7] text-[var(--mk-sub)] sm:text-[19px]"
          style={delay(160)}
        >
          애니에서 들은 말, 노래 가사, 책에서 만난 일본어. 단어장에 담아 두면
          언제 다시 볼지는 냐키가 정해요.
        </p>
        <div
          className="land-rise mt-9 flex flex-wrap items-center justify-center gap-3"
          style={delay(240)}
        >
          <MkButton href={start.href} size="lg">
            {start.label}
          </MkButton>
          <MkButton href="#how" size="lg" variant="ghost">
            어떻게 쓰는지 보기
          </MkButton>
        </div>
        <p
          className="land-rise mt-4 text-[13px] text-[var(--mk-faint)]"
          style={delay(300)}
        >
          구글 계정으로 바로 시작해요
        </p>
      </div>
      <HeroShot />
    </section>
  );
}

const SKIN_SHOTS = [
  {
    id: "minimal",
    label: "미니멀",
    src: "/screens/dashboard-minimal.webp",
    alt: "냐키 대시보드, 미니멀 모습. 오늘 복습할 카드 11장과 장기 기억 · 외운 카드 · 단어 추가 그래프",
  },
  {
    id: "nyaki",
    label: "냐키",
    src: "/screens/dashboard-nyaki.webp",
    alt: "냐키 대시보드, 냐키 모습. 오늘 복습 11장, 이번 주 기록, 내 단어장과 그래프",
  },
] as const;

type SkinShotId = (typeof SKIN_SHOTS)[number]["id"];

/** 대시보드 실제 화면 — 아래 단추로 화면 모습(미니멀 · 냐키)을 바꿔 본다. 창 위에는 냐키가 엎드려 있다. */
function HeroShot() {
  const [skin, setSkin] = useState<SkinShotId>("minimal");
  return (
    <div
      className="land-rise relative mx-auto mt-24 max-w-[1080px] px-5 sm:mt-32 sm:px-6"
      style={delay(380)}
    >
      <div className="relative">
        <div
          aria-hidden
          className="absolute bottom-full right-[6%] z-10 w-[96px] sm:w-[136px]"
        >
          <div
            className="absolute bottom-[calc(100%+12px)] right-[42%] hidden sm:block"
            style={{ "--mk-tail": "84%" } as CSSProperties}
          >
            <CatBubble className="mk-float whitespace-nowrap">
              잊기 전에 불러 주겠다냥
            </CatBubble>
          </div>
          <CatPic pose="loaf" className="-mb-px" />
        </div>
        <BrowserFrame url="nyaki.kr/dashboard">
          <div className="grid">
            {SKIN_SHOTS.map((shot, index) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={shot.id}
                src={shot.src}
                alt={shot.id === skin ? shot.alt : ""}
                aria-hidden={shot.id !== skin}
                width={2400}
                height={1500}
                loading={index === 0 ? "eager" : "lazy"}
                decoding="async"
                className={cn(
                  "col-start-1 row-start-1 block h-auto w-full transition-opacity duration-500",
                  shot.id === skin ? "opacity-100" : "opacity-0",
                )}
              />
            ))}
          </div>
        </BrowserFrame>
      </div>
      <div className="mt-6 flex flex-col items-center gap-2.5">
        <div
          role="group"
          aria-label="화면 모습"
          className="inline-flex rounded-full border border-[var(--mk-line)] bg-[var(--mk-card)] p-1"
        >
          {SKIN_SHOTS.map((shot) => (
            <button
              key={shot.id}
              type="button"
              aria-pressed={shot.id === skin}
              onClick={() => setSkin(shot.id)}
              className={cn(
                "rounded-full px-4 py-1.5 text-[14px] transition-colors",
                shot.id === skin
                  ? "bg-[var(--mk-ink)] text-[var(--mk-bg)]"
                  : "text-[var(--mk-sub)] hover:text-[var(--mk-ink)]",
              )}
            >
              {shot.label}
            </button>
          ))}
        </div>
        <p className="text-[13px] text-[var(--mk-faint)]">
          화면 모습은 두 가지예요. 언제든 바꿀 수 있어요.
        </p>
      </div>
    </div>
  );
}

/* ── 단어 띠 ─────────────────────────────────────────────────────────── */

const STRIP_WORDS: [word: string, reading: string, meaning: string][] = [
  ["雨宿り", "あまやどり", "비를 피함"],
  ["約束", "やくそく", "약속"],
  ["大丈夫", "だいじょうぶ", "괜찮음"],
  ["仲間", "なかま", "동료, 친구"],
  ["懐かしい", "なつかしい", "그립다"],
  ["切符", "きっぷ", "표"],
  ["諦める", "あきらめる", "포기하다"],
  ["勇気", "ゆうき", "용기"],
  ["夕焼け", "ゆうやけ", "저녁노을"],
  ["守る", "まもる", "지키다"],
  ["不思議", "ふしぎ", "신기함"],
  ["木漏れ日", "こもれび", "나뭇잎 사이로 드는 햇빛"],
];

/** 천천히 흘러가는 단어 카드 — 꾸밈이라 읽기 도구에는 숨긴다. 올리면 멈춘다.
 * 같은 줄을 두 벌 이어 붙이고 반만큼 움직인다. 간격을 gap 대신 오른쪽 여백으로 줘야
 * 반 바퀴 길이가 꼭 맞아 이음매가 튀지 않는다. */
function WordStrip() {
  const copies = ["a", "b"] as const;
  return (
    <div aria-hidden className="mk-marquee mt-24 overflow-hidden py-2 sm:mt-28">
      <ul className="mk-marquee-track flex w-max">
        {copies.flatMap((copy) =>
          STRIP_WORDS.map(([word, reading, meaning]) => (
            <li
              key={`${copy}-${word}`}
              className="mr-3 flex shrink-0 items-baseline gap-2.5 rounded-full border border-[var(--mk-line)] bg-[var(--mk-card)] px-5 py-2.5"
            >
              <span
                lang="ja"
                className="text-[17px] font-medium text-[var(--mk-ink)]"
              >
                {word}
              </span>
              <span lang="ja" className="text-[12px] text-[var(--mk-faint)]">
                {reading}
              </span>
              <span className="text-[14px] text-[var(--mk-sub)]">
                {meaning}
              </span>
            </li>
          )),
        )}
      </ul>
    </div>
  );
}

/* ── 쓰는 법 ─────────────────────────────────────────────────────────── */

const HOW = [
  {
    step: "담기",
    title: "만난 단어는 그 자리에서",
    body: "단어와 뜻, 읽는 법, 예문을 적어 두면 카드가 돼요. 애니, 여행, 소설처럼 단어장을 나눠서 모을 수 있어요.",
    facts: [
      "사진을 붙이면 카드 앞뒤에 같이 나와요",
      "즐겨찾기한 단어만 따로 볼 수 있어요",
    ],
    shot: {
      src: "/screens/book.webp",
      url: "nyaki.kr/word-books",
      width: 2400,
      height: 1200,
      alt: "단어장 화면. '애니에서 들은 말' 단어장에 雨宿り, 約束, 大丈夫 같은 단어가 읽는 법, 뜻과 함께 있다",
    },
  },
  {
    step: "복습",
    title: "모르면 모름, 알면 외움",
    body: "카드를 뒤집어 보고 둘 중 하나만 누르면 돼요. 외운 카드는 하루, 사흘, 여드레… 점점 늦게 돌아오고, 모르는 카드는 바로 다시 나와요.",
    facts: [
      "한 장 넘길 때마다 저장돼서 중간에 그만둬도 괜찮아요",
      "스페이스 키로 카드를 뒤집어요",
    ],
    shot: {
      src: "/screens/review.webp",
      url: "nyaki.kr/review",
      width: 2400,
      height: 1600,
      alt: "테스트 화면. 切符 카드의 뒷면에 きっぷ, 표, 예문 切符を二枚ください가 있고 아래에 모름 · 외움 단추가 있다",
    },
  },
  {
    step: "기록",
    title: "얼마나 기억하는지 그래프로",
    body: "다음 복습까지 5일 이상 남은 카드를 장기 기억으로 세요. 기준은 14일, 30일로 바꿀 수 있어요. 보고 싶은 그래프만 골라 대시보드에 두면 돼요.",
    facts: [
      "외운 카드, 새로 넣은 단어, 복습한 단어도 그래프로",
      "그래프 순서도 마음대로 바꿔요",
    ],
    shot: {
      src: "/screens/graphs.webp",
      url: "nyaki.kr/dashboard",
      width: 2360,
      height: 1140,
      alt: "대시보드에서 그래프 고르기를 누른 모습. 장기 기억 · 외운 카드 · 단어 추가 그래프와, 더 넣을 수 있는 그래프 목록",
    },
  },
] as const;

function HowSection() {
  return (
    <section
      id="how"
      aria-labelledby="how-title"
      className="mx-auto max-w-6xl scroll-mt-20 px-5 pt-28 sm:px-6 sm:pt-36"
    >
      <Reveal>
        <SectionHead
          id="how-title"
          tag="쓰는 법"
          title="단어만 담아 두면, 다음은 냐키가 챙겨요"
          center
        />
      </Reveal>
      <div className="mt-16 flex flex-col gap-24 sm:mt-20 sm:gap-32">
        {HOW.map((item, index) => (
          <Reveal key={item.step}>
            <article
              className={cn(
                "grid items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16",
                index % 2 === 1 &&
                  "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:[&>*:first-child]:order-2",
              )}
            >
              <div>
                <p className="flex items-center gap-2.5 text-[14px] font-medium text-[var(--mk-rose-ink)]">
                  <span className="mk-title grid size-7 place-items-center rounded-full bg-[var(--mk-pink)] text-[15px]">
                    {index + 1}
                  </span>
                  {item.step}
                </p>
                <h3 className="mk-title mt-4 text-balance text-[30px] leading-[1.25] sm:text-[36px]">
                  {item.title}
                </h3>
                <p className="mt-4 max-w-md text-pretty text-[16px] leading-[1.75] text-[var(--mk-sub)] sm:text-[17px]">
                  {item.body}
                </p>
                <FactList items={[...item.facts]} />
              </div>
              <BrowserShot
                src={item.shot.src}
                alt={item.shot.alt}
                url={item.shot.url}
                width={item.shot.width}
                height={item.shot.height}
                className="mk-lift"
              />
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ── 맥 앱 ───────────────────────────────────────────────────────────── */

function MacBand() {
  return (
    <section
      aria-labelledby="mac-title"
      className="mx-auto max-w-6xl px-5 pt-28 sm:px-6 sm:pt-36"
    >
      <Reveal>
        <div className="mk-dark grid items-center gap-12 overflow-hidden rounded-[32px] bg-[var(--mk-card)] px-6 py-12 sm:px-12 sm:py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] dark:border dark:border-[var(--mk-line)]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-[var(--mk-pink)] px-3 py-1 text-[13px] font-medium text-[var(--mk-rose-ink)]">
              맥 앱
              <SoonBadge tone="pink" />
            </p>
            <h2
              id="mac-title"
              className="mk-title mt-5 text-balance text-[32px] leading-[1.2] sm:text-[42px]"
            >
              화면 속 일본어도
              <br />
              바로 단어장으로
            </h2>
            <p className="mt-5 max-w-md text-pretty text-[16px] leading-[1.75] text-[var(--mk-sub)] sm:text-[17px]">
              <Keys keys={["⌘", "⇧", "2"]} />를 누르고 읽을 곳을 드래그하면
              냐키가 글자를 읽고 한국어로 옮겨 줘요. 게임, 자막, 웹툰, 세로쓰기
              소설도 읽어요.
            </p>
            <FactList
              items={[
                "읽기와 번역은 맥 안에서 해요",
                "고른 화면을 카드 사진으로 같이 넣어요",
              ]}
            />
            <div className="mt-8">
              <MkButton href="/mac" variant="ghost">
                맥 앱 자세히 보기 <span aria-hidden>→</span>
              </MkButton>
            </div>
          </div>
          <ScreenShot
            src="/mac/desktop.webp"
            alt="맥 화면. 세로쓰기 소설 吾輩は猫である 옆에 냐키 채팅이 열려 있고, 고른 문장을 읽어 '나는 고양이다. 이름은 아직 없다.'로 옮겼다"
            width={2400}
            height={1500}
          />
        </div>
      </Reveal>
    </section>
  );
}

/* ── AI 해설(준비 중) ─────────────────────────────────────────────────── */

function AiSection() {
  return (
    <section
      aria-labelledby="ai-title"
      className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-28 sm:px-6 sm:pt-36 lg:grid-cols-2 lg:gap-16"
    >
      <Reveal>
        <SectionHead
          id="ai-title"
          tag={
            <>
              AI 해설 <SoonBadge tone="pink" />
            </>
          }
          title="모르는 문장은 냐키에게 물어보세요"
        >
          <p>
            읽는 법과 뜻, 문법을 풀어 주고, 설명에 나온 단어는 바로 단어장에
            담을 수 있게 만들고 있어요. 무료로는 출석하면 하루 한 번, Pro에서는
            한 달에 300번까지 쓸 수 있어요.
          </p>
        </SectionHead>
      </Reveal>
      <Reveal wait={120}>
        <AiChat />
      </Reveal>
    </section>
  );
}

/* ── 입양 · 요금제 ───────────────────────────────────────────────────── */

function AdoptSection({
  start,
  loggedIn,
}: {
  start: Start;
  loggedIn: boolean;
}) {
  return (
    <section
      aria-labelledby="adopt-title"
      className="mx-auto max-w-6xl px-5 py-28 sm:px-6 sm:py-36"
    >
      <Reveal>
        <div className="grid items-center gap-10 rounded-[32px] bg-[var(--mk-pink-soft)] px-6 py-12 sm:px-12 sm:py-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div>
            <SectionHead
              id="adopt-title"
              tag="요금제"
              title="냐키 입양은 무료예요"
            >
              <p>
                단어장, 복습, 통계는 계속 무료로 쓸 수 있어요.{" "}
                {`카드 사진도 ${FREE_PHOTOS}장까지 넣을 수 있어요.`} AI 기능이
                필요해지면 그때 Pro로 바꾸면 돼요.
              </p>
            </SectionHead>
            <div className="mt-8 flex flex-wrap gap-3">
              <MkButton href={start.href} size="lg">
                {loggedIn ? start.label : "무료로 입양하기"}
              </MkButton>
              <MkButton href="/pricing" size="lg" variant="ghost">
                요금제 보기
              </MkButton>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-[220px] pt-14 sm:max-w-[300px]">
            <div
              className="absolute left-[6%] top-0"
              style={{ "--mk-tail": "70%" } as CSSProperties}
            >
              <CatBubble className="mk-float">데려가 줄 거냥?</CatBubble>
            </div>
            <CatPic pose="happy" />
          </div>
        </div>
      </Reveal>
      <Reveal wait={100}>
        <ul className="mt-6 grid gap-3 sm:grid-cols-3">
          {PLANS.map((plan) => (
            <li
              key={plan.id}
              className="flex items-baseline justify-between gap-3 rounded-[20px] border border-[var(--mk-line)] bg-[var(--mk-card)] px-5 py-4"
            >
              <span>
                <span className="mk-title text-[20px]">{plan.name}</span>
                <span className="ml-2 text-[13px] text-[var(--mk-faint)]">
                  {plan.summary}
                </span>
              </span>
              <span className="whitespace-nowrap text-[15px] font-medium tabular-nums">
                {plan.per ? `${plan.per} ` : ""}
                {plan.price}
              </span>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
