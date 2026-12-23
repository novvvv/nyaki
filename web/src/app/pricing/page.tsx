"use client";

import Link from "next/link";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { useAuth } from "@/components/auth-provider";
import { delay, pop, Reveal, useInView } from "@/components/land-motion";
import { AiChat } from "@/components/minimal-landing";
import { useAppMode } from "@/lib/app-mode";
import {
  FREE_PHOTOS,
  PLANS,
  type Plan,
  type PlanFeature,
} from "@/lib/pricing-plans";
import { cn } from "@/lib/utils";

/**
 * 요금제 — 결제는 아직 없고, 가격 · 구성은 정식으로 열기 전에 바뀐다.
 * 첫 화면(한 문장 · 세 플랜), Pro 미리 보기(AI 해설 · AI 단어 채우기), 한눈에 비교, 자주 묻는 것.
 * 움직임은 globals.css의 land-* · pricing-* 규칙이고, 동작 줄이기를 켜면 멈춰 보인다.
 * 사진 장수는 서버가 센다(api/app/core/photos.py) — 무료 100장, 유료는 무제한으로 보여 준다.
 */

// 미니멀 스킨은 shadow-* 클래스를 지운다 — 그림자는 style로 단다.
const PRO_SHADOW =
  "0 24px 48px -20px rgba(17,17,17,0.45), 0 2px 6px rgba(17,17,17,0.08)";

function Check({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn("mt-[3px] size-4 shrink-0", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

/** Pro 카드 위로 쫑긋 솟은 귀 — 가끔 한쪽씩 움찔한다. */
function CardEars() {
  return (
    <svg
      viewBox="0 0 40 14"
      aria-hidden
      className="absolute -top-[13px] right-8 h-3.5 w-10 fill-ink"
    >
      <path
        className="pricing-ear"
        d="M1.5 14 C2.6 8.5 4 4 6.2 0 C8.6 4.2 10.8 9 13 14 Z"
      />
      <path
        className="pricing-ear pricing-ear-right"
        d="M27 14 C29.2 9 31.4 4.2 33.8 0 C36 4 37.4 8.5 38.5 14 Z"
      />
    </svg>
  );
}

function FeatureLine({
  feature,
  onInk,
}: {
  feature: PlanFeature;
  onInk: boolean;
}) {
  return (
    <li className="flex gap-2.5">
      <Check className={onInk ? "text-cream" : "text-ink"} />
      <span className="min-w-0">
        <span className={onInk ? "text-cream" : "text-ink"}>
          {feature.label}
        </span>
        {feature.soon ? (
          <span
            className={cn(
              "ml-1.5 inline-block rounded-full px-1.5 py-px align-[1px] text-[10px] font-medium",
              onInk ? "bg-cream/15 text-cream/80" : "bg-ink/[0.07] text-ink/60",
            )}
          >
            준비 중
          </span>
        ) : null}
        {feature.note ? (
          <span
            className={cn(
              "mt-0.5 block text-xs",
              onInk ? "text-cream/55" : "text-ink/50",
            )}
          >
            {feature.note}
          </span>
        ) : null}
      </span>
    </li>
  );
}

function PlanCard({
  plan,
  index,
  startHref,
  startLabel,
}: {
  plan: Plan;
  index: number;
  startHref: string;
  startLabel: string;
}) {
  const pro = Boolean(plan.highlight);
  const free = plan.id === "free";
  return (
    <li
      className="land-rise group relative flex"
      style={delay(260 + index * 120)}
    >
      <div
        className={cn(
          "relative flex w-full flex-col rounded-[26px] p-6 transition-transform duration-300 ease-out hover:-translate-y-1 motion-reduce:transition-none sm:p-7",
          pro
            ? "bg-ink text-cream md:-my-4 md:py-10"
            : "border border-ink/[0.12] bg-card",
        )}
        style={pro ? { boxShadow: PRO_SHADOW } : undefined}
      >
        {pro ? <CardEars /> : null}
        <div className="flex items-center gap-2">
          <h2
            className={cn(
              "text-lg font-semibold tracking-tight",
              pro ? "text-cream" : "text-ink",
            )}
          >
            {plan.name}
          </h2>
          {pro ? (
            <span className="rounded-full bg-cream px-2 py-0.5 text-[11px] font-semibold text-ink">
              추천
            </span>
          ) : null}
        </div>
        <p
          className={cn(
            "mt-1.5 min-h-10 text-sm leading-relaxed",
            pro ? "text-cream/65" : "text-ink/55",
          )}
        >
          {plan.summary}
        </p>
        <p className="mt-5 flex items-baseline gap-1">
          <span
            className={cn(
              "text-[2.6rem] font-semibold leading-none tracking-tight tabular-nums",
              pro ? "text-cream" : "text-ink",
            )}
          >
            {plan.price}
          </span>
          <span
            className={cn("text-sm", pro ? "text-cream/55" : "text-ink/45")}
          >
            {plan.per}
          </span>
        </p>

        {free ? (
          <Link
            href={startHref}
            className="mt-6 inline-flex h-11 items-center justify-center rounded-full border border-ink/80 text-[15px] font-medium text-ink transition-colors hover:bg-ink hover:text-cream"
          >
            {startLabel}
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className={cn(
              "mt-6 inline-flex h-11 items-center justify-center rounded-full text-[15px] font-medium",
              pro
                ? "pricing-sheen bg-cream text-ink"
                : "border border-ink/20 text-ink/50",
            )}
          >
            곧 열려요
          </button>
        )}

        <ul className="mt-7 flex flex-1 flex-col gap-3 text-sm">
          {plan.features.map((feature) => (
            <FeatureLine key={feature.label} feature={feature} onInk={pro} />
          ))}
        </ul>
      </div>
    </li>
  );
}

// ── Pro 미리 보기: AI 단어 채우기 ─────────────────────────────────────

const FILL: { label: string; value: string; ja?: boolean }[] = [
  { label: "단어", value: "雨宿り", ja: true },
  { label: "읽기", value: "あまやどり", ja: true },
  { label: "뜻", value: "비를 피함, 비가 그치기를 기다림" },
  { label: "예문", value: "駅で雨宿りした。", ja: true },
  { label: "예문 뜻", value: "역에서 비를 피했다." },
];
const TICK_MS = 45;
// 단어를 다 친 뒤 '냐키가 채우기'를 누르는 틈, 다 채운 뒤 다시 시작하기 전 틈(틱 수).
const PRESS_TICKS = 16;
const REST_TICKS = 80;
const LENGTHS = FILL.map((field) => Array.from(field.value).length);
const TYPED = LENGTHS[0];
const FILLED = LENGTHS.slice(1).reduce((sum, n) => sum + n, 0);
const TOTAL_TICKS = TYPED + PRESS_TICKS + FILLED;

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";
function subscribeReduce(onChange: () => void) {
  const media = window.matchMedia(REDUCE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReduce,
    () => window.matchMedia(REDUCE_QUERY).matches,
    () => false,
  );
}

/** 몇 글자째까지 보여 줄지 — 단어는 내가 치고, 나머지 칸은 냐키가 차례로 채운다. */
function shownChars(tick: number): number[] {
  const typed = Math.min(TYPED, tick);
  let budget = Math.max(0, tick - TYPED - PRESS_TICKS);
  return LENGTHS.map((length, index) => {
    if (index === 0) return typed;
    const take = Math.min(length, budget);
    budget -= take;
    return take;
  });
}

function FillDemo() {
  const [ref, inView] = useInView<HTMLElement>(0.35);
  const reduce = useReducedMotion();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!inView || reduce) return;
    const timer = window.setInterval(() => {
      setTick((value) => (value >= TOTAL_TICKS + REST_TICKS ? 0 : value + 1));
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [inView, reduce]);

  const now = reduce ? TOTAL_TICKS : tick;
  const chars = shownChars(now);
  const pressing = now > TYPED && now <= TYPED + PRESS_TICKS;
  const filling = now > TYPED + PRESS_TICKS && now < TOTAL_TICKS;
  const done = now >= TOTAL_TICKS;
  // 지금 글자가 들어가는 칸 — 그 칸 끝에 커서가 깜빡인다.
  const active = done
    ? -1
    : chars.findIndex((count, index) => count < LENGTHS[index]);

  return (
    <figure
      ref={ref}
      className="land-chat w-full max-w-md bg-subtle p-5 sm:p-6"
    >
      <figcaption className="sr-only">
        AI 단어 채우기 미리보기 — 단어 {FILL[0].value}를 넣으면 읽기 · 뜻 ·
        예문이 채워진다
      </figcaption>
      <div aria-hidden className="space-y-2.5">
        {FILL.map((field, index) => {
          const text = Array.from(field.value).slice(0, chars[index]).join("");
          const empty = chars[index] === 0;
          return (
            <div
              key={field.label}
              className={cn(
                "grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-3 rounded-[14px] border bg-cream px-3.5 py-2.5 transition-colors duration-300",
                index > 0 && !empty && !done
                  ? "border-ink/30"
                  : "border-ink/10",
              )}
            >
              <span className="text-xs text-ink/50">{field.label}</span>
              <span
                lang={field.ja ? "ja" : undefined}
                className={cn(
                  "min-h-6 min-w-0 break-words text-ink",
                  field.ja ? "text-base" : "text-sm",
                )}
              >
                {empty && index > 0 ? (
                  <span className="text-ink/25">
                    {filling || pressing ? "…" : ""}
                  </span>
                ) : (
                  text
                )}
                {active === index ? <span className="pricing-caret" /> : null}
              </span>
            </div>
          );
        })}
        <div className="flex items-center justify-between gap-3 pt-1.5">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-all duration-200",
              pressing
                ? "scale-95 bg-ink text-cream"
                : filling
                  ? "bg-ink/80 text-cream"
                  : "border border-ink/15 bg-cream text-ink/70",
            )}
          >
            <span aria-hidden>✦</span>
            {filling ? "냐키가 채우는 중" : "냐키가 채우기"}
          </span>
          <span
            className={cn(
              "rounded-full bg-ink px-3 py-1.5 text-xs text-cream transition-opacity duration-300",
              done ? "opacity-100" : "opacity-0",
            )}
          >
            단어장에 추가
          </span>
        </div>
      </div>
    </figure>
  );
}

// ── 한눈에 비교 · 자주 묻는 것 ───────────────────────────────────────

type Cell = string | boolean;
const COMPARE: { label: string; soon?: boolean; cells: [Cell, Cell, Cell] }[] =
  [
    { label: "단어장 · 빈칸 노트", cells: [true, true, true] },
    { label: "간격 반복 복습 · 통계", cells: [true, true, true] },
    {
      label: "맥 냐키 — 읽기 · 번역 · 단어장에 추가",
      cells: [true, true, true],
    },
    { label: "카드 사진", cells: [`${FREE_PHOTOS}장`, "무제한", "무제한"] },
    {
      label: "AI 해설",
      soon: true,
      cells: ["하루 1회", "월 300회", "월 1,000회"],
    },
    { label: "AI 단어 채우기", soon: true, cells: [false, true, true] },
    { label: "맥 냐키와 채팅", soon: true, cells: [false, true, true] },
    { label: "새 기능 먼저 써 보기", cells: [false, false, true] },
  ];

function CompareCell({ value }: { value: Cell }) {
  if (value === true)
    return (
      <>
        <Check className="mx-auto mt-0 text-ink" />
        <span className="sr-only">포함</span>
      </>
    );
  if (value === false)
    return (
      <>
        <span aria-hidden className="text-ink/25">
          —
        </span>
        <span className="sr-only">없음</span>
      </>
    );
  return <span className="tabular-nums text-ink">{value}</span>;
}

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: "지금 결제할 수 있어요?",
    a: "아직이에요. 지금은 모두 무료로 쓰고, 유료 플랜을 열 때 알려 드릴게요. 가격과 구성은 그때 바뀔 수 있어요.",
  },
  {
    q: `무료 사진 ${FREE_PHOTOS}장을 다 쓰면요?`,
    a: "사진이 없는 카드에는 더 넣을 수 없어요. 다른 카드의 사진을 빼면 그만큼 다시 넣을 수 있고, 이미 사진이 있는 카드는 언제든 사진을 바꿀 수 있어요.",
  },
  {
    q: "AI 해설 횟수는 언제 다시 차요?",
    a: "결제한 날을 기준으로 한 달마다 다시 채워져요. 쓰지 않고 남은 횟수는 다음 달로 넘어가지 않아요.",
  },
  {
    q: "Pro를 그만두면 넣은 사진은요?",
    a: `그대로 남아요. 사진이 ${FREE_PHOTOS}장보다 많으면 새 사진만 넣을 수 없어요.`,
  },
  {
    q: "맥 냐키 앱도 무료예요?",
    a: "네. 화면 글자 읽기와 번역은 맥 안에서 처리해서 무료로 쓸 수 있어요. 냐키와 채팅만 Pro부터예요.",
  },
];

function SectionTitle({
  id,
  eyebrow,
  children,
}: {
  id: string;
  eyebrow: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="text-xs tracking-[0.18em] text-ink/45">{eyebrow}</p>
      <h2
        id={id}
        className="mt-2 text-[1.5rem] font-semibold leading-snug tracking-[-0.01em] text-ink sm:text-[1.75rem]"
      >
        {children}
      </h2>
    </div>
  );
}

export default function PricingPage() {
  const appMode = useAppMode();
  const { user } = useAuth();
  const startHref = user ? "/word-books" : "/login?next=%2Fword-books";
  const startLabel = user ? "내 단어장으로" : "무료로 시작하기";

  return (
    <main
      className={cn(
        "mx-auto w-full max-w-5xl overflow-x-clip break-keep text-sm",
        appMode ? "px-5 pb-12 pt-6" : "px-6 pb-24",
      )}
    >
      {/* 첫 화면 — 한 문장과 세 플랜 */}
      <section
        className={cn("text-center", appMode ? "pb-8" : "pb-12 pt-10 md:pt-16")}
      >
        <p
          className="land-rise text-xs tracking-[0.2em] text-ink/45"
          style={delay(0)}
        >
          요금제
        </p>
        <h1
          className="land-rise mt-4 text-[1.9rem] font-semibold leading-[1.3] tracking-[-0.01em] text-ink sm:text-[2.6rem]"
          style={delay(80)}
        >
          <span className="block">단어는 무료로 모으고,</span>
          <span className="block">막히는 문장은 냐키에게</span>
        </h1>
        <p
          className="land-rise mx-auto mt-5 max-w-lg text-base leading-relaxed text-ink/65"
          style={delay(160)}
        >
          단어장 · 복습 · 맥 냐키 앱은 모두 무료예요. Pro는 AI가 모르는 문장을
          풀어 주고, 카드 칸까지 채워 줘요.
        </p>
        <p
          className="land-rise mt-6 inline-flex items-center gap-2 rounded-full border border-ink/15 px-3.5 py-1.5 text-xs text-ink/60"
          style={delay(220)}
        >
          <span
            aria-hidden
            className="pricing-live size-1.5 rounded-full bg-ink/70"
          />
          지금은 모두 무료로 쓰고 있어요 · 유료 플랜은 준비 중
        </p>
      </section>

      <ul className="grid gap-6 pt-4 md:grid-cols-3 md:gap-5">
        {PLANS.map((plan, index) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            index={index}
            startHref={startHref}
            startLabel={startLabel}
          />
        ))}
      </ul>
      <p
        className="land-rise mt-6 text-center text-xs text-ink/40"
        style={delay(640)}
      >
        표시된 가격은 부가세 포함 예정가예요.
      </p>

      {/* Pro 미리 보기 */}
      <section
        aria-labelledby="pro-preview"
        className="mt-20 border-t border-taupe pt-16"
      >
        <Reveal>
          <SectionTitle id="pro-preview" eyebrow="PRO 미리 보기 · 준비 중">
            냐키에게 맡기면 이렇게 돼요
          </SectionTitle>
        </Reveal>
        <div className="mt-10 grid items-start gap-12 md:grid-cols-2 md:gap-10">
          <Reveal>
            <p className="font-semibold text-ink">AI 해설</p>
            <p className="mt-1 text-ink/60">
              모르는 문장을 보내면 읽는 법 · 뜻 · 문법을 풀어 줘요.
            </p>
            {/* AiChat은 소개 화면에서 오른쪽에 붙는다 — 여기서는 제목 아래 왼쪽에 둔다. */}
            <div className="mt-5 max-w-md">
              <AiChat />
            </div>
          </Reveal>
          <Reveal wait={140}>
            <p className="font-semibold text-ink">AI 단어 채우기</p>
            <p className="mt-1 text-ink/60">
              단어만 넣으면 읽기 · 뜻 · 예문까지 채워 줘요.
            </p>
            <div className="mt-5">
              <FillDemo />
            </div>
          </Reveal>
        </div>
      </section>

      {/* 한눈에 비교 */}
      <section
        aria-labelledby="compare"
        className="mt-20 border-t border-taupe pt-16"
      >
        <Reveal>
          <SectionTitle id="compare" eyebrow="한눈에 비교">
            무엇이 달라요?
          </SectionTitle>
        </Reveal>
        <Reveal wait={120} className="mt-8 overflow-x-auto">
          <table className="w-full table-fixed border-collapse text-left text-[13px] sm:text-sm">
            <thead>
              <tr className="border-b border-ink/15 text-ink">
                <th
                  scope="col"
                  className="w-[37%] py-3 pr-3 font-normal text-ink/50 sm:w-auto"
                >
                  <span className="sr-only">기능</span>
                </th>
                {PLANS.map((plan) => (
                  <th
                    key={plan.id}
                    scope="col"
                    className={cn(
                      "w-[21%] px-1 py-3 text-center font-semibold sm:px-2",
                      plan.highlight && "rounded-t-[14px] bg-ink/[0.05]",
                    )}
                  >
                    {plan.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARE.map((row) => (
                <tr key={row.label} className="border-b border-ink/[0.08]">
                  <th
                    scope="row"
                    className="py-3.5 pr-3 font-normal text-ink/75"
                  >
                    {row.label}
                    {row.soon ? (
                      <span className="ml-1.5 inline-block rounded-full bg-ink/[0.07] px-1.5 py-px align-[1px] text-[10px] font-medium text-ink/60">
                        준비 중
                      </span>
                    ) : null}
                  </th>
                  {row.cells.map((cell, index) => (
                    <td
                      key={PLANS[index].id}
                      className={cn(
                        "px-1 py-3.5 text-center sm:px-2",
                        PLANS[index].highlight && "bg-ink/[0.05]",
                      )}
                    >
                      <CompareCell value={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Reveal>
      </section>

      {/* 자주 묻는 것 */}
      <section
        aria-labelledby="faq"
        className="mt-20 border-t border-taupe pt-16"
      >
        <div className="grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-12">
          <Reveal>
            <SectionTitle id="faq" eyebrow="자주 묻는 것">
              궁금한 게 있나요?
            </SectionTitle>
            <p className="mt-3 text-ink/55">
              더 궁금한 건 오른쪽 아래 냐키에게 물어봐요.
            </p>
          </Reveal>
          <Reveal wait={120}>
            <ul className="border-t border-ink/15">
              {FAQ.map((item) => (
                <li key={item.q} className="border-b border-ink/15">
                  <details className="pricing-faq group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[15px] text-ink [&::-webkit-details-marker]:hidden">
                      {item.q}
                      <span
                        aria-hidden
                        className="text-lg leading-none text-ink/40 transition-transform duration-200 group-open:rotate-45"
                      >
                        +
                      </span>
                    </summary>
                    <p className="pb-5 pr-8 leading-relaxed text-ink/65">
                      {item.a}
                    </p>
                  </details>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* 끝 — 다시 한 번 시작하기 */}
      <Reveal className="mt-20 text-center">
        <p className="text-[1.35rem] font-semibold text-ink sm:text-[1.6rem]">
          오늘 본 단어부터 담아 볼까요?
        </p>
        <Link
          href={startHref}
          className="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-6 text-[15px] text-cream transition-colors hover:bg-ink/85"
        >
          {startLabel}
        </Link>
        <p className="land-pop mt-4 text-xs text-ink/40" style={pop(400)}>
          결제 정보 없이, 무료로 시작해요
        </p>
      </Reveal>
    </main>
  );
}
