"use client";

import Link from "next/link";
import { Fragment, type CSSProperties, type ReactNode } from "react";

import { useAuth } from "@/components/auth-provider";
import { delay, Reveal, useInView } from "@/components/land-motion";
import {
  AiTickets,
  AutoFillDemo,
  ExplainChatDemo,
} from "@/components/landing-demos";
import {
  CatPic,
  CheckMark,
  MkButton,
  SectionHead,
  SoonBadge,
  START_HREF,
} from "@/components/marketing";
import { useAppMode } from "@/lib/app-mode";
import {
  FREE_PHOTOS,
  PLANS,
  type Plan,
  type PlanFeature,
} from "@/lib/pricing-plans";
import { cn } from "@/lib/utils";

/**
 * 요금제 — 무료는 "입양권"(표처럼 뜯는 점선 · '무료' 도장), Pro · Max는 준비 중이라 결제는
 * 아직 받지 않는다. 플랜 내용은 lib/pricing-plans.ts 하나에서 오고 소개 화면도 같은 것을 쓴다.
 * 세 카드는 subgrid로 줄(이름 · 가격 · 단추 · 기능)을 맞춘다. 움직임은 globals.css의
 * land-* · mk-*이고, 동작 줄이기를 켜면 멈춰 보인다.
 */
export default function PricingPage() {
  const appMode = useAppMode();
  const { user } = useAuth();
  const start = user
    ? { href: "/dashboard", label: "내 단어장 열기" }
    : { href: START_HREF, label: "바로 입양하기" };

  return (
    <main
      className={cn(
        "mx-auto w-full max-w-6xl break-keep",
        appMode ? "px-5 pb-16 pt-8" : "px-5 pb-28 pt-14 sm:px-6 sm:pt-20",
      )}
    >
      <header className="text-center">
        <p
          className="land-rise text-[15px] font-medium text-[var(--mk-sub)]"
          style={delay(0)}
        >
          요금제
        </p>
        <h1
          className="mk-title land-rise mt-3 text-balance text-[40px] leading-[1.15] sm:text-[60px]"
          style={delay(80)}
        >
          냐키 입양은 무료예요
        </h1>
        <p
          className="land-rise mx-auto mt-5 max-w-xl text-pretty text-[17px] leading-[1.7] text-[var(--mk-sub)] sm:text-[19px]"
          style={delay(160)}
        >
          단어장, 복습, 통계는 계속 무료예요. AI 해설과 단어 채우기는 AI
          티켓으로 써요.
        </p>
      </header>

      <PlanCards start={start} />
      <p className="mt-6 text-center text-[13px] text-[var(--mk-faint)]">
        Pro와 Max는 준비 중이라 아직 결제는 받지 않아요. 가격과 구성은 열 때
        바뀔 수 있어요.
      </p>

      <TicketSection />
      <Compare />
      <Faq />
    </main>
  );
}

type Start = { href: string; label: string };

/** 세 카드 — 넓은 화면에서는 카드마다 네 줄(이름 · 가격 · 단추 · 기능)을 subgrid로 맞춘다. */
function PlanCards({ start }: { start: Start }) {
  const [ref, inView] = useInView<HTMLDivElement>(0.15);
  return (
    <div
      ref={ref}
      className="mt-20 grid gap-5 sm:mt-24 lg:grid-cols-3 lg:grid-rows-[auto_auto_auto_1fr] lg:gap-y-0"
    >
      {PLANS.map((plan, index) => (
        <PlanCard
          key={plan.id}
          plan={plan}
          start={start}
          visible={inView}
          style={delay(index * 90)}
        />
      ))}
    </div>
  );
}

function PlanCard({
  plan,
  start,
  visible,
  style,
}: {
  plan: Plan;
  start: Start;
  visible: boolean;
  style: CSSProperties;
}) {
  const free = plan.id === "free";
  const titleId = `plan-${plan.id}`;
  return (
    <article
      aria-labelledby={titleId}
      className={cn(
        "land-reveal relative flex flex-col rounded-[28px] bg-[var(--mk-card)] px-7 pb-8 pt-7 lg:row-span-4 lg:grid lg:grid-rows-subgrid lg:gap-y-0",
        plan.highlight
          ? "border-2 border-[var(--mk-ink)]"
          : "border border-[var(--mk-line)]",
        free && "mt-10 lg:mt-0",
        visible && "is-visible",
      )}
      style={style}
    >
      {free ? (
        <div aria-hidden className="absolute bottom-full right-7 w-[88px]">
          <CatPic pose="loaf" className="-mb-px" />
        </div>
      ) : null}

      <div>
        <div className="flex items-center gap-2">
          <h2 id={titleId} className="mk-title text-[28px] leading-none">
            {plan.name}
          </h2>
          {free ? (
            <span className="rounded-full border border-[var(--mk-line-strong)] px-2.5 py-0.5 text-[12px] text-[var(--mk-sub)]">
              입양권
            </span>
          ) : null}
          {plan.highlight ? (
            <span className="rounded-full bg-[var(--mk-ink)] px-2.5 py-0.5 text-[12px] text-[var(--mk-bg)]">
              추천
            </span>
          ) : null}
        </div>
        <p className="mt-2 text-[14px] text-[var(--mk-sub)]">{plan.summary}</p>
      </div>

      <div className="relative pt-7">
        <p className="flex items-baseline gap-1.5">
          {plan.per ? (
            <span className="text-[15px] text-[var(--mk-sub)]">{plan.per}</span>
          ) : null}
          <span className="mk-title text-[40px] leading-none tabular-nums">
            {plan.price}
          </span>
        </p>
        <p className="mt-2 text-[13px] text-[var(--mk-faint)]">{plan.note}</p>
        {free ? (
          <span
            aria-hidden
            className="mk-stamp mk-title absolute right-1 top-4 grid size-[62px] place-items-center rounded-full border-2 border-[var(--mk-ink)] text-[17px] text-[var(--mk-ink)]"
            style={{ "--mk-stamp-delay": "0.9s" } as CSSProperties}
          >
            무료
          </span>
        ) : null}
      </div>

      <div className="pt-6">
        {free ? (
          <MkButton href={start.href} className="w-full">
            {start.label}
          </MkButton>
        ) : (
          <span
            aria-disabled
            className="flex h-10 w-full cursor-not-allowed items-center justify-center rounded-full border border-dashed border-[var(--mk-line-strong)] text-[14px] text-[var(--mk-sub)]"
          >
            준비 중
          </span>
        )}
      </div>

      {/* 기능 — 무료는 표처럼 뜯는 점선과 양쪽 홈 */}
      <div
        className={cn(
          "relative mt-7 pt-7",
          free
            ? "border-t-2 border-dashed border-[var(--mk-line-strong)]"
            : "border-t border-[var(--mk-line)]",
        )}
      >
        {free ? (
          <>
            <Notch side="left" />
            <Notch side="right" />
          </>
        ) : null}
        <Features features={plan.features} />
      </div>
    </article>
  );
}

/** 입양권 양쪽 반원 홈 — 바탕색으로 덮어 카드 가장자리가 파인 것처럼 보인다. */
function Notch({ side }: { side: "left" | "right" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute -top-[11px] size-5 rounded-full border border-[var(--mk-line)] bg-[var(--mk-bg)]",
        side === "left"
          ? "-left-[38.5px] [clip-path:inset(0_0_0_calc(50%-1.5px))]"
          : "-right-[38.5px] [clip-path:inset(0_calc(50%-1.5px)_0_0)]",
      )}
    />
  );
}

function Features({ features }: { features: PlanFeature[] }) {
  return (
    <ul className="flex flex-col gap-2.5 text-[15px]">
      {features.map((feature) => (
        <li key={feature.label} className="flex items-start gap-2.5">
          <CheckMark />
          <span className="leading-relaxed">
            {feature.href ? (
              <Link
                href={feature.href}
                className="underline decoration-[var(--mk-line-strong)] underline-offset-4 hover:decoration-[var(--mk-ink)]"
              >
                {feature.label}
              </Link>
            ) : (
              feature.label
            )}
            {feature.soon ? <SoonBadge className="ml-2 align-[1px]" /> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** AI 티켓 — 플랜마다 받는 장수, 그리고 티켓으로 하는 일(해설 · 단어 채우기) 예시. */
function TicketSection() {
  return (
    <section aria-labelledby="ticket-title" className="pt-28 sm:pt-36">
      <Reveal>
        <div className="grid items-center gap-10 rounded-[32px] bg-[var(--mk-soft)] px-6 py-12 sm:px-12 sm:py-14 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-14">
          <div>
            <SectionHead
              id="ticket-title"
              tag="AI 티켓"
              title="AI는 한 번에 티켓 한 장"
            >
              <p>모르는 문장을 해설받거나 단어를 채울 때 한 장씩 써요.</p>
            </SectionHead>
            <dl className="mt-7 grid max-w-sm grid-cols-[auto_1fr] items-baseline gap-x-6 gap-y-3 text-[15px]">
              {PLANS.map((plan) => (
                <Fragment key={plan.id}>
                  <dt className="mk-title text-[19px]">{plan.name}</dt>
                  <dd className="text-[var(--mk-sub)]">{plan.tickets}</dd>
                </Fragment>
              ))}
            </dl>
            <p className="mt-6 max-w-md text-[13px] leading-relaxed text-[var(--mk-faint)]">
              누구나 출석하고 오늘 할 일(냐키 쓰다듬기 · 단어 추가 · 복습 끝내기)을
              하면 받아요. Pro와 Max는 결제한 날을 기준으로 매달 더 채워지고, 남은
              티켓은 모아 둘 수 있어요(무료 30 · Pro 300 · Max 600장까지).
            </p>
          </div>
          <AiTickets />
        </div>
      </Reveal>
      <div className="mt-12 grid gap-12 lg:grid-cols-2 lg:gap-6">
        <Reveal>
          <ExplainChatDemo />
          <h3 className="mk-title mt-6 text-[24px] leading-tight">해설</h3>
          <p className="mt-2 text-[16px] leading-[1.7] text-[var(--mk-sub)]">
            문장을 보내면 읽는 법과 뜻, 문법을 풀어 줘요.
          </p>
        </Reveal>
        <Reveal wait={120}>
          <AutoFillDemo />
          <h3 className="mk-title mt-6 flex items-center gap-2.5 text-[24px] leading-tight">
            단어 채우기
            <span className="rounded-full border border-[var(--mk-line-strong)] px-2 py-0.5 font-sans text-[12px] text-[var(--mk-sub)]">
              Pro부터
            </span>
          </h3>
          <p className="mt-2 text-[16px] leading-[1.7] text-[var(--mk-sub)]">
            단어만 쓰면 읽는 법, 뜻, 예문은 냐키가 채워요.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

type Cell = boolean | string;

const COMPARE: { label: string; soon?: boolean; cells: [Cell, Cell, Cell] }[] =
  [
    { label: "단어장, 빈칸 노트", cells: [true, true, true] },
    { label: "복습, 통계", cells: [true, true, true] },
    { label: "맥 앱 (읽기, 번역)", cells: [true, true, true] },
    { label: "카드 사진", cells: [`${FREE_PHOTOS}장`, "무제한", "무제한"] },
    { label: "AI 티켓 (매달)", cells: ["처음 10장", "100장", "200장"] },
    { label: "출석 · 오늘 할 일", cells: ["1장씩", "5장씩", "10장씩"] },
    { label: "티켓 모아 두기", cells: ["30장까지", "300장까지", "600장까지"] },
    { label: "AI 해설", cells: [true, true, true] },
    { label: "AI 단어 채우기", cells: [true, true, true] },
    { label: "맥 앱 채팅", cells: [true, true, true] },
    { label: "새 기능 먼저 쓰기", cells: [false, false, true] },
  ];

function CompareCell({ value }: { value: Cell }) {
  if (value === true)
    return (
      <>
        <svg viewBox="0 0 20 20" aria-hidden className="mx-auto size-5">
          <path
            d="M5.5 10.4l3 2.9 6-6.3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="sr-only">포함</span>
      </>
    );
  if (value === false)
    return (
      <>
        <span aria-hidden className="text-[var(--mk-faint)]">
          –
        </span>
        <span className="sr-only">없음</span>
      </>
    );
  return <span className="tabular-nums">{value}</span>;
}

function Compare() {
  return (
    <section aria-labelledby="compare-title" className="pt-28 sm:pt-36">
      <Reveal>
        <SectionHead id="compare-title" title="플랜 비교" center />
        <div className="mt-10 overflow-x-auto rounded-[24px] border border-[var(--mk-line)] bg-[var(--mk-card)]">
          <table className="w-full border-collapse text-[14px] sm:text-[15px]">
            <thead>
              <tr className="border-b border-[var(--mk-line)]">
                <th
                  scope="col"
                  className="px-4 py-4 text-left text-[13px] font-normal text-[var(--mk-faint)] sm:px-6"
                >
                  기능
                </th>
                {PLANS.map((plan) => (
                  <th
                    key={plan.id}
                    scope="col"
                    className="mk-title w-[21%] px-1 py-4 text-center text-[17px] font-normal sm:px-4 sm:text-[19px]"
                  >
                    {plan.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARE.map((row) => (
                <tr
                  key={row.label}
                  className="border-b border-[var(--mk-line)] last:border-0"
                >
                  <th
                    scope="row"
                    className="px-4 py-4 text-left font-normal sm:px-6"
                  >
                    {row.label}
                    {row.soon ? (
                      <SoonBadge className="ml-2 align-[1px]" />
                    ) : null}
                  </th>
                  {row.cells.map((cell, index) => (
                    <td key={index} className="px-1 py-4 text-center sm:px-4">
                      <CompareCell value={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Reveal>
    </section>
  );
}

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: "지금 결제할 수 있나요?",
    a: "아직은 안 돼요. 유료 플랜을 열면 알려 드릴게요. 가격과 구성은 그때 바뀔 수 있어요.",
  },
  {
    q: "AI 티켓 한 장으로 뭘 할 수 있나요?",
    a: "문장 해설 한 번이나 단어 채우기 한 번이요. 무료에서도 둘 다 쓸 수 있어요.",
  },
  {
    q: "AI 티켓은 언제 다시 채워지나요?",
    a: "누구나 출석하면 받고, 오늘 할 일 세 가지를 다 하면 더 받아요(무료 1 · Pro 5 · Max 10장씩). Pro와 Max는 결제한 날을 기준으로 매달 100 · 200장이 더 채워져요. 하루는 오전 5시에 바뀌고, 남은 티켓은 다음 달로 넘어가요(무료 30 · Pro 300 · Max 600장까지).",
  },
  {
    q: `무료 사진 ${FREE_PHOTOS}장을 다 쓰면 어떻게 되나요?`,
    a: "사진이 없는 카드에는 더 넣을 수 없어요. 다른 카드에서 사진을 빼면 다시 넣을 수 있고, 이미 사진이 있는 카드는 언제든 바꿀 수 있어요.",
  },
  {
    q: "Pro를 해지하면 넣은 사진은 어떻게 되나요?",
    a: `그대로 남아요. 사진이 ${FREE_PHOTOS}장보다 많으면 새 사진만 넣을 수 없어요.`,
  },
  {
    q: "맥 앱도 무료인가요?",
    a: (
      <>
        네. 화면 글자 읽기와 번역은 무료예요. 냐키와 채팅만 Pro에서 쓸 수
        있어요.{" "}
        <Link
          href="/mac"
          className="text-[var(--mk-ink)] underline decoration-[var(--mk-line-strong)] underline-offset-4 hover:decoration-[var(--mk-ink)]"
        >
          맥 앱 쓰는 법
        </Link>
      </>
    ),
  },
];

function Faq() {
  return (
    <section
      aria-labelledby="faq-title"
      className="mx-auto max-w-3xl pt-28 sm:pt-36"
    >
      <Reveal>
        <SectionHead id="faq-title" title="자주 묻는 질문" center />
        <div className="mt-10 border-t border-[var(--mk-line)]">
          {FAQ.map((item) => (
            <details
              key={item.q}
              className="mk-faq border-b border-[var(--mk-line)]"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[17px] font-medium">
                {item.q}
                <span
                  aria-hidden
                  className="mk-faq-plus grid size-8 shrink-0 place-items-center rounded-full bg-[var(--mk-chip)] text-[20px] leading-none"
                >
                  +
                </span>
              </summary>
              <div className="mk-faq-a pb-6 pr-12 text-[15px] leading-[1.75] text-[var(--mk-sub)]">
                {item.a}
              </div>
            </details>
          ))}
        </div>
      </Reveal>
    </section>
  );
}
