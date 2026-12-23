"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { useAuth } from "@/components/auth-provider";
import { delay, Reveal } from "@/components/land-motion";
import {
  AiChat,
  CatPic,
  FactList,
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
 * 요금제 — 무료는 "입양 증명서", Pro · Pro+는 준비 중. 결제는 아직 받지 않는다.
 * 플랜 내용은 lib/pricing-plans.ts 하나에서 오고, 소개 페이지 아래 요금 줄도 같은 것을 쓴다.
 * 움직임은 globals.css의 land-* · mk-*(도장 · 자주 묻는 질문)이고, 동작 줄이기를 켜면 멈춰 보인다.
 */
export default function PricingPage() {
  const appMode = useAppMode();
  const { user } = useAuth();
  const start = user
    ? { href: "/dashboard", label: "내 단어장 열기" }
    : { href: START_HREF, label: "무료로 입양하기" };

  return (
    <main
      className={cn(
        "mx-auto w-full max-w-6xl break-keep",
        appMode ? "px-5 pb-16 pt-8" : "px-5 pb-28 pt-14 sm:px-6 sm:pt-20",
      )}
    >
      <header className="text-center">
        <p
          className="land-rise inline-flex rounded-full bg-[var(--mk-pink)] px-3 py-1 text-[13px] font-medium text-[var(--mk-rose-ink)]"
          style={delay(0)}
        >
          요금제
        </p>
        <h1
          className="mk-title land-rise mt-5 text-balance text-[40px] leading-[1.15] sm:text-[60px]"
          style={delay(80)}
        >
          냐키 입양은 무료예요
        </h1>
        <p
          className="land-rise mx-auto mt-5 max-w-xl text-pretty text-[17px] leading-[1.7] text-[var(--mk-sub)] sm:text-[19px]"
          style={delay(160)}
        >
          단어장, 복습, 통계는 계속 무료예요. AI 해설이 필요해지면 그때 Pro로
          바꾸면 돼요.
        </p>
        <p
          className="land-rise mt-3 text-[13px] text-[var(--mk-faint)]"
          style={delay(220)}
        >
          Pro와 Pro+는 준비 중이라 아직 결제는 받지 않아요.
        </p>
      </header>

      <div className="mt-14 grid items-start gap-5 sm:mt-16 lg:grid-cols-3">
        {PLANS.map((plan, index) => (
          <Reveal key={plan.id} wait={index * 90}>
            {plan.id === "free" ? (
              <FreeCard plan={plan} start={start} />
            ) : (
              <PaidCard plan={plan} />
            )}
          </Reveal>
        ))}
      </div>
      <p className="mt-6 text-center text-[13px] text-[var(--mk-faint)]">
        가격과 구성은 유료 플랜을 열 때 바뀔 수 있어요.
      </p>

      <AiPreview />
      <Compare />
      <Faq />
    </main>
  );
}

type Start = { href: string; label: string };

/** 무료 — 입양 증명서. 점선 안쪽에 냐키 사진과 도장이 있고, 화면에 들어오면 도장이 꾹 찍힌다. */
function FreeCard({ plan, start }: { plan: Plan; start: Start }) {
  return (
    <article
      aria-labelledby="plan-free"
      className="rounded-[28px] border border-[var(--mk-line)] bg-[var(--mk-card)] p-2"
    >
      <div className="rounded-[22px] border border-dashed border-[var(--mk-line-strong)] px-6 pb-7 pt-6">
        <p className="text-center text-[12px] tracking-[0.3em] text-[var(--mk-faint)]">
          입양 증명서
        </p>
        <div className="mt-5 flex items-center gap-5">
          <div className="relative w-[112px] shrink-0 rounded-[16px] bg-[var(--mk-pink-soft)] px-2 pt-3">
            <CatPic pose="happy" />
            <span
              aria-hidden
              className="mk-stamp mk-title absolute -right-4 -top-3 grid size-[58px] place-items-center rounded-full border-2 border-[var(--mk-rose-ink)] bg-[var(--mk-card)] text-[15px] leading-none text-[var(--mk-rose-ink)]"
            >
              입양
            </span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1.5 text-[14px]">
            <dt className="text-[var(--mk-faint)]">이름</dt>
            <dd>냐키</dd>
            <dt className="text-[var(--mk-faint)]">요금제</dt>
            <dd id="plan-free">{plan.name}</dd>
            <dt className="text-[var(--mk-faint)]">입양비</dt>
            <dd className="mk-title text-[22px] leading-none">{plan.price}</dd>
          </dl>
        </div>
        <p className="mt-5 text-[14px] text-[var(--mk-sub)]">{plan.summary}</p>
        <MkButton href={start.href} className="mt-4 w-full">
          {start.label}
        </MkButton>
        <Features features={plan.features} />
      </div>
    </article>
  );
}

/** Pro · Pro+ — 아직 열지 않아서 단추 대신 "준비 중". Pro는 추천으로 테두리를 진하게. */
function PaidCard({ plan }: { plan: Plan }) {
  const titleId = `plan-${plan.id}`;
  return (
    <article
      aria-labelledby={titleId}
      className={cn(
        "relative rounded-[28px] bg-[var(--mk-card)] px-8 pb-9 pt-8",
        plan.highlight
          ? "border-2 border-[var(--mk-ink)]"
          : "border border-[var(--mk-line)]",
      )}
    >
      <div className="flex items-center gap-2">
        <h2 id={titleId} className="mk-title text-[28px] leading-none">
          {plan.name}
        </h2>
        {plan.highlight ? (
          <span className="rounded-full bg-[var(--mk-ink)] px-2.5 py-0.5 text-[12px] text-[var(--mk-bg)]">
            추천
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-[14px] text-[var(--mk-sub)]">{plan.summary}</p>
      <p className="mt-6 flex items-baseline gap-1.5">
        {plan.per ? (
          <span className="text-[15px] text-[var(--mk-sub)]">{plan.per}</span>
        ) : null}
        <span className="mk-title text-[40px] leading-none tabular-nums">
          {plan.price}
        </span>
      </p>
      <span
        aria-disabled
        className="mt-6 flex h-10 w-full cursor-not-allowed items-center justify-center rounded-full border border-dashed border-[var(--mk-line-strong)] text-[14px] text-[var(--mk-sub)]"
      >
        준비 중
      </span>
      <Features features={plan.features} />
    </article>
  );
}

function Features({ features }: { features: PlanFeature[] }) {
  return (
    <ul className="mt-6 flex flex-col gap-2.5 border-t border-[var(--mk-line)] pt-6 text-[15px]">
      {features.map((feature) => (
        <li key={feature.label} className="flex items-start gap-2.5">
          <svg
            viewBox="0 0 20 20"
            aria-hidden
            className="mt-[3px] size-[18px] shrink-0"
          >
            <circle cx="10" cy="10" r="10" fill="var(--mk-pink)" />
            <path
              d="M6 10.4l2.6 2.5L14 7.6"
              fill="none"
              stroke="var(--mk-rose-ink)"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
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

/** Pro에서 쓰게 될 AI 해설 — 맥 앱 채팅 모양의 예시. */
function AiPreview() {
  return (
    <section
      aria-labelledby="ai-title"
      className="grid items-center gap-12 pt-28 sm:pt-36 lg:grid-cols-2 lg:gap-16"
    >
      <Reveal>
        <SectionHead
          id="ai-title"
          tag={
            <>
              AI 해설 <SoonBadge tone="pink" />
            </>
          }
          title="모르는 문장은 냐키에게"
        >
          <p>
            일본어 문장을 물어보면 읽는 법과 뜻, 문법을 풀어 줘요. 설명에 나온
            단어는 바로 단어장에 담을 수 있어요.
          </p>
        </SectionHead>
        <FactList
          items={[
            "무료는 출석하면 하루 한 번",
            "Pro는 한 달에 300번, Pro+는 1,000번",
            "결제한 날을 기준으로 매달 다시 채워져요",
          ]}
        />
      </Reveal>
      <Reveal wait={120}>
        <AiChat />
      </Reveal>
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
    {
      label: "AI 해설",
      soon: true,
      cells: ["하루 1회", "월 300회", "월 1,000회"],
    },
    { label: "AI 단어 채우기", soon: true, cells: [false, true, true] },
    { label: "맥 앱 채팅", soon: true, cells: [false, true, true] },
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
    q: `무료 사진 ${FREE_PHOTOS}장을 다 쓰면 어떻게 되나요?`,
    a: "사진이 없는 카드에는 더 넣을 수 없어요. 다른 카드에서 사진을 빼면 다시 넣을 수 있고, 이미 사진이 있는 카드는 언제든 바꿀 수 있어요.",
  },
  {
    q: "AI 해설 횟수는 언제 다시 채워지나요?",
    a: "결제한 날을 기준으로 매달 다시 채워져요. 남은 횟수는 다음 달로 넘어가지 않아요.",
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
