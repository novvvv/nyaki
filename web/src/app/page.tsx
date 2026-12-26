"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState, type CSSProperties } from "react";

import { useAuth } from "@/components/auth-provider";
import { delay, Reveal, useInView } from "@/components/land-motion";
import {
  AdoptTicket,
  AiTickets,
  AutoFillDemo,
  ExplainChatDemo,
  MacCaptureDemo,
} from "@/components/landing-demos";
import {
  BrowserFrame,
  CatBubble,
  CatPic,
  Keys,
  MkButton,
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
 * 쓰는 법의 화면 그림은 예시 데이터로 찍은 실제 화면이고(public/screens), 맥 앱 · AI ·
 * 입양권 장면은 landing-demos.tsx가 그린다. 움직임은 globals.css의 land-* · mk-* 규칙이고,
 * 동작 줄이기를 켜면 멈춰 보인다.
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
  const adopt = user ? start : { href: START_HREF, label: "바로 입양하기" };

  return (
    <main className="break-keep">
      <Hero start={start} />
      <HowShowcase />
      <MacSection />
      <AiSection />
      <AdoptSection adopt={adopt} />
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
    <section>
      <div className="mx-auto max-w-6xl px-5 pt-16 text-center sm:px-6 sm:pt-24">
        <h1
          className="mk-title land-rise mx-auto text-balance text-[40px] leading-[1.16] sm:text-[64px] lg:text-[72px]"
          style={delay(0)}
        >
          일본어 단어장,
          <br />
          복습은{" "}
          <span className="mk-hl mk-hl-draw" style={delay(650)}>
            냐키가
          </span>{" "}
          챙겨요
        </h1>
        <p
          className="land-rise mx-auto mt-6 max-w-xl text-pretty text-[17px] leading-[1.7] text-[var(--mk-sub)] sm:text-[19px]"
          style={delay(100)}
        >
          애니, 노래, 책에서 만난 단어를 담아 두세요. 잊어버릴 때쯤 냐키가 다시
          물어봐요.
        </p>
        <div
          className="land-rise mt-9 flex flex-wrap items-center justify-center gap-3"
          style={delay(180)}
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
          style={delay(240)}
        >
          무료 · 구글 계정으로 시작해요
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
    src: "/screens/dashboard.webp",
    alt: "냐키 대시보드, 냐키 모습. 오늘 복습할 카드 11장과 테스트 시작 단추, 요일마다 복습한 장수를 적은 이번 주 기록",
  },
] as const;

type SkinShotId = (typeof SKIN_SHOTS)[number]["id"];

/** 대시보드 실제 화면 — 아래 단추로 화면 모습(미니멀 · 냐키)을 바꿔 본다. 창 위에는 냐키가 엎드려 있다. */
function HeroShot() {
  const [skin, setSkin] = useState<SkinShotId>("minimal");
  return (
    <div
      className="land-rise relative mx-auto mt-24 max-w-[1080px] px-5 sm:mt-32 sm:px-6"
      style={delay(340)}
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
              까먹기 전에 불러 주겠다냥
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

/* ── 쓰는 법 — 단계를 차례로 넘기며 실제 화면을 바꿔 보인다 ─────────────── */

const HOW = [
  {
    id: "add",
    step: "담기",
    title: "만난 단어를 단어장에",
    body: "단어, 뜻, 읽는 법, 예문을 적으면 카드가 돼요. 애니, 노래처럼 단어장을 나눠서 모아요.",
    shot: {
      src: "/screens/book.webp",
      url: "nyaki.kr/word-books",
      width: 2400,
      height: 1200,
      alt: "단어장 화면. '애니에서 들은 말' 단어장에 雨宿り, 約束, 大丈夫 같은 단어가 읽는 법, 뜻과 함께 있다",
    },
  },
  {
    id: "review",
    step: "복습",
    title: "모름, 외움 중에 하나만",
    body: "외운 카드는 하루, 사흘, 여드레… 점점 늦게 돌아오고, 모르는 카드는 바로 다시 나와요.",
    shot: {
      src: "/screens/review.webp",
      url: "nyaki.kr/review",
      width: 2400,
      height: 1600,
      alt: "테스트 화면. 切符 카드의 뒷면에 きっぷ, 표, 예문 切符を二枚ください가 있고 아래에 모름 · 외움 단추가 있다",
    },
  },
  {
    id: "graphs",
    step: "기록",
    title: "얼마나 기억하는지 그래프로",
    body: "다음 복습까지 5일 넘게 남은 카드를 장기 기억으로 세요. 보고 싶은 그래프만 골라 둘 수 있어요.",
    shot: {
      src: "/screens/graphs.webp",
      url: "nyaki.kr/dashboard",
      width: 2360,
      height: 1140,
      alt: "대시보드에서 그래프 고르기를 누른 모습. 장기 기억 · 외운 카드 · 단어 추가 그래프와, 더 넣을 수 있는 그래프 목록",
    },
  },
] as const;

/** 한 단계를 보여 주는 시간 — 막대가 다 차면 다음 단계로. 단계를 누르면 멈춘다. */
const HOW_STEP_MS = 6500;

function HowShowcase() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [ref, inView] = useInView<HTMLDivElement>(0.35);
  const shot = HOW[active].shot;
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
          title="단어를 담으면, 냐키가 때맞춰 불러요"
          center
        />
      </Reveal>
      <Reveal wait={100}>
        <div
          ref={ref}
          className="mt-12 grid items-center gap-6 sm:mt-14 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-12"
        >
          <ol className="flex flex-col gap-1.5">
            {HOW.map((item, index) => {
              const on = index === active;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setAuto(false);
                      setActive(index);
                    }}
                    className={cn(
                      "relative w-full overflow-hidden rounded-[20px] border px-5 py-4 text-left transition-colors duration-300",
                      on
                        ? "border-[var(--mk-line)] bg-[var(--mk-card)]"
                        : "border-transparent hover:bg-[var(--mk-chip)]",
                    )}
                  >
                    <span className="flex items-center gap-2.5 text-[14px] font-medium text-[var(--mk-sub)]">
                      <span
                        className={cn(
                          "mk-title grid size-7 shrink-0 place-items-center rounded-full text-[15px] transition-colors duration-300",
                          on
                            ? "bg-[var(--mk-ink)] text-[var(--mk-bg)]"
                            : "bg-[var(--mk-chip)] text-[var(--mk-sub)]",
                        )}
                      >
                        {index + 1}
                      </span>
                      {item.step}
                    </span>
                    <span
                      className={cn(
                        "mk-title mt-2.5 block text-[22px] leading-snug transition-colors duration-300 sm:text-[24px]",
                        on ? "text-[var(--mk-ink)]" : "text-[var(--mk-sub)]",
                      )}
                    >
                      {item.title}
                    </span>
                    <span
                      className={cn(
                        "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
                        on
                          ? "grid-rows-[1fr] opacity-100"
                          : "grid-rows-[0fr] opacity-0",
                      )}
                    >
                      <span className="min-h-0 overflow-hidden">
                        <span className="block pt-2 text-[15px] leading-[1.7] text-[var(--mk-sub)]">
                          {item.body}
                        </span>
                      </span>
                    </span>
                    {on && auto && inView ? (
                      <span
                        aria-hidden
                        className="absolute inset-x-5 bottom-0 h-[2px] overflow-hidden rounded-full bg-[var(--mk-line)]"
                      >
                        <span
                          className="mk-progress block h-full bg-[var(--mk-ink)]"
                          style={
                            { "--mk-step": `${HOW_STEP_MS}ms` } as CSSProperties
                          }
                          onAnimationEnd={() =>
                            setActive((index + 1) % HOW.length)
                          }
                        />
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ol>
          <BrowserFrame url={shot.url} className="order-first lg:order-none">
            {/* 그림 비율이 달라도 같은 칸에서 바뀌게 — 남는 아래쪽은 화면 바탕색으로 */}
            <div className="grid aspect-[3/2] bg-[#f7f6f2]">
              {HOW.map((item, index) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={item.id}
                  src={item.shot.src}
                  alt={index === active ? item.shot.alt : ""}
                  aria-hidden={index !== active}
                  width={item.shot.width}
                  height={item.shot.height}
                  loading="lazy"
                  decoding="async"
                  className={cn(
                    "col-start-1 row-start-1 size-full object-contain object-top transition-opacity duration-500",
                    index === active ? "opacity-100" : "opacity-0",
                  )}
                />
              ))}
            </div>
          </BrowserFrame>
        </div>
      </Reveal>
    </section>
  );
}

/* ── 맥 앱 — 만화 말풍선을 드래그해서 읽고 단어장에 넣는 장면 ───────────── */

function MacSection() {
  return (
    <section
      aria-labelledby="mac-title"
      className="mx-auto max-w-6xl px-5 pt-28 sm:px-6 sm:pt-36"
    >
      <Reveal>
        <SectionHead
          id="mac-title"
          center
          tag={
            <>
              맥 앱 <SoonBadge />
            </>
          }
          title={
            <>
              만화 속 대사도
              <br />
              드래그 한 번이면 단어장으로
            </>
          }
        >
          <p>
            <Keys keys={["⌘", "⇧", "2"]} />를 누르고 읽을 곳을 드래그하면 냐키가
            글자를 읽고 한국어로 옮겨 줘요. 세로쓰기도 읽어요.
          </p>
        </SectionHead>
      </Reveal>
      <Reveal wait={100}>
        <MacCaptureDemo className="mx-auto mt-12 max-w-[1040px] sm:mt-14" />
      </Reveal>
      <p className="mt-9 text-center">
        <Link
          href="/mac"
          className="inline-flex items-center gap-1.5 text-[15px] font-medium underline decoration-[var(--mk-line-strong)] underline-offset-4 transition-colors hover:decoration-[var(--mk-ink)]"
        >
          맥 앱 쓰는 법 · 권한 설정 보기 <span aria-hidden>→</span>
        </Link>
      </p>
    </section>
  );
}

/* ── AI(준비 중) — 해설 채팅과 단어 채우기 ───────────────────────────── */

function AiSection() {
  return (
    <section
      aria-labelledby="ai-title"
      className="mx-auto max-w-6xl px-5 pt-28 sm:px-6 sm:pt-36"
    >
      <Reveal>
        <SectionHead
          id="ai-title"
          center
          tag={
            <>
              AI <SoonBadge />
            </>
          }
          title="모르는 문장은 냐키한테 물어보세요"
        >
          <p>
            읽는 법과 뜻, 문법을 풀어 주고, 새 단어는 뜻과 예문까지 채워 줘요.
          </p>
        </SectionHead>
      </Reveal>
      <div className="mt-12 grid gap-12 sm:mt-14 lg:grid-cols-2 lg:gap-6">
        <Reveal>
          <ExplainChatDemo />
          <h3 className="mk-title mt-6 text-[24px] leading-tight">해설</h3>
          <p className="mt-2 text-[16px] leading-[1.7] text-[var(--mk-sub)]">
            문장을 보내면 읽는 법과 뜻, 문법을 풀어 줘요.
          </p>
        </Reveal>
        <Reveal wait={120}>
          <AutoFillDemo />
          <h3 className="mk-title mt-6 text-[24px] leading-tight">
            단어 채우기
          </h3>
          <p className="mt-2 text-[16px] leading-[1.7] text-[var(--mk-sub)]">
            단어만 쓰면 읽는 법, 뜻, 예문은 냐키가 채워요.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

/* ── 입양 · AI 티켓 ──────────────────────────────────────────────────── */

function AdoptSection({ adopt }: { adopt: Start }) {
  return (
    <section
      aria-labelledby="adopt-title"
      className="mx-auto max-w-6xl px-5 py-28 sm:px-6 sm:py-36"
    >
      <Reveal>
        <div className="grid items-center gap-10 rounded-[32px] bg-[var(--mk-soft)] px-6 py-12 sm:px-12 sm:py-14 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-14">
          <div>
            <SectionHead
              id="adopt-title"
              tag="요금제"
              title="입양비는 0원이에요"
            >
              <p>
                단어장, 복습, 통계는 계속 무료예요. 카드 사진도 {FREE_PHOTOS}
                장까지 넣을 수 있어요.
              </p>
            </SectionHead>
            <div className="mt-8">
              <MkButton href="/pricing" size="lg" variant="ghost">
                요금제 자세히 보기
              </MkButton>
            </div>
          </div>
          <AdoptTicket href={adopt.href} label={adopt.label} />
        </div>
      </Reveal>
      <Reveal wait={80}>
        <div className="mt-5 grid items-center gap-8 rounded-[32px] border border-[var(--mk-line)] px-6 py-10 sm:px-12 sm:py-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-14">
          <div>
            <h3 className="mk-title flex flex-wrap items-center gap-x-3 gap-y-1 text-[28px] leading-tight sm:text-[32px]">
              AI는 티켓으로 써요
              <SoonBadge />
            </h3>
            <p className="mt-3 max-w-md text-pretty text-[16px] leading-[1.7] text-[var(--mk-sub)]">
              해설 한 번, 단어 채우기 한 번에 티켓 한 장이에요.
            </p>
            <dl className="mt-6 grid max-w-sm grid-cols-[auto_1fr] items-baseline gap-x-6 gap-y-2.5 text-[15px]">
              {PLANS.map((plan) => (
                <Fragment key={plan.id}>
                  <dt className="mk-title text-[18px]">{plan.name}</dt>
                  <dd className="text-[var(--mk-sub)]">{plan.tickets}</dd>
                </Fragment>
              ))}
            </dl>
          </div>
          <AiTickets />
        </div>
      </Reveal>
    </section>
  );
}
