"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { LyingNyaki, useNyakiReaction } from "@/components/lying-nyaki";
import { gainTicket, RollingNumber } from "@/components/ticket-burst";
import type { Attendance, Quest, Quests, Wallet } from "@/lib/api-client";
import { resetLabel } from "@/lib/study-day";
import { cn } from "@/lib/utils";

/*
 * 오늘의 티켓 — 대시보드 맨 위. 출석 · 오늘 할 일 세 가지 · 남은 AI 티켓.
 * 출석하면 무료 1 · Pro 5 · Max 10장, 할 일 세 가지를 다 하면 그만큼 더 받는다.
 * 하루는 오전 5시에 바뀐다(lib/study-day.ts). 받는 건 서버가 정하고, 화면은 보여 주기만 한다.
 * 맥 앱의 기록 화면 맨 위 카드(desktop/renderer/renderer.js)와 같은 내용이다.
 */

export interface DailyTicketsData {
  attendance: Attendance;
  quests: Quests;
  tickets: Wallet;
  checkingIn: boolean;
  /** 방금 받은 티켓 — 화면 가운데에서 한 번 날아오는 움직임을 보여 준다. key가 바뀔 때마다 다시 튼다. */
  gain: { amount: number; key: number } | null;
  /** 출석했는데 티켓이 가득 차서 못 받았다 */
  fullOnCheckIn: boolean;
  /** 단어 추가 화면 주소(단어장이 없으면 단어장 만들기) */
  addHref: string;
  onCheckIn: () => void;
  onPet: () => void;
}

function Check({ done, muted }: { done: boolean; muted?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-full border transition-colors",
        done ? "border-ink bg-ink text-cream" : "border-ink/25",
        muted && "border-dashed",
      )}
    >
      {done ? (
        <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <path d="m3.5 8.5 3 3 6-6.5" />
        </svg>
      ) : null}
    </span>
  );
}

function QuestRow({
  quest,
  title,
  hint,
  action,
  minimal,
}: {
  quest: Quest;
  title: string;
  hint?: string;
  action?: React.ReactNode;
  minimal: boolean;
}) {
  const done = quest.status === "done";
  const empty = quest.status === "empty";
  return (
    <li className={cn("flex items-center gap-3", minimal ? "py-1.5" : "py-2.5")}>
      <Check done={done} muted={empty} />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            done ? "text-ink/45 line-through decoration-ink/25" : "text-ink",
            empty && "text-ink/45",
            minimal ? "text-[13px]" : "text-[15px]",
          )}
        >
          {title}
        </p>
        {hint ? (
          <p className={cn("text-ink/45", minimal ? "text-xs" : "text-[13px]")}>{hint}</p>
        ) : null}
      </div>
      {!done && action ? <div className="shrink-0">{action}</div> : null}
    </li>
  );
}

/** 티켓 아이콘 — 절취선이 있는 작은 티켓. */
function TicketIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" aria-hidden>
      <path d="M2.5 3.5a1.5 1.5 0 0 1 1.5-1.5h16a1.5 1.5 0 0 1 1.5 1.5V6a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5V10a2 2 0 0 0 0-4Z" />
      <path d="M16 2.5v11" strokeDasharray="1.6 1.8" />
    </svg>
  );
}

/**
 * 남은 티켓 숫자. 받으면 화면 가운데에서 큰 티켓이 붙어 날아오고(ticket-burst.tsx gainTicket),
 * 닿을 때까지는 받기 전 숫자를 두었다가 닿으면 굴러 오른다. 티켓 효과를 껐거나 동작 줄이기면
 * 숫자만 굴러 오른다.
 */
function Balance({
  tickets,
  gain,
  minimal,
}: {
  tickets: Wallet;
  gain: DailyTicketsData["gain"];
  minimal: boolean;
}) {
  const numberRef = useRef<HTMLSpanElement>(null);
  // 숫자에 닿은 받기의 key — 그전까지는 받기 전 숫자를 보인다.
  const [landed, setLanded] = useState(0);
  const pending = gain !== null && gain.key !== landed;
  useEffect(() => {
    if (!gain) return;
    const flight = gainTicket(null, numberRef.current, gain.amount);
    const timer = window.setTimeout(
      () => setLanded(gain.key),
      flight.landsIn || 150,
    );
    return () => {
      window.clearTimeout(timer);
      flight.remove();
    };
  }, [gain]);
  const shown =
    pending && gain ? Math.max(tickets.left - gain.amount, 0) : tickets.left;

  return (
    <p className={cn("flex items-center gap-1.5 text-ink/60", minimal ? "text-xs" : "text-sm")}>
      <TicketIcon className="h-3.5 w-5 text-ink/50" />
      <span className="sr-only">남은 티켓</span>
      <span
        ref={numberRef}
        className={cn("font-semibold tabular-nums text-ink", minimal ? "text-[13px]" : "text-base")}
      >
        <RollingNumber value={shown} />
      </span>
      <span className="tabular-nums">/ {tickets.limit}</span>
      <span className="sr-only" aria-live="polite">
        {gain && !pending ? `티켓 ${gain.amount}장을 받았어요` : ""}
      </span>
    </p>
  );
}

/** 출석 줄의 아래 문구와 단추 글자. */
function attendanceText(data: DailyTicketsData, now: Date) {
  const { attendance, tickets, checkingIn, fullOnCheckIn } = data;
  const full = tickets.left >= tickets.limit;
  if (attendance.checkedInToday) {
    return {
      line: fullOnCheckIn
        ? "출석했어요 · 티켓이 가득 차서 이번엔 못 받았어요"
        : `${resetLabel(attendance.nextResetAt, now)}에 다시 받을 수 있어요`,
      button: "출석 완료",
    };
  }
  return {
    line: full
      ? "가득 찼어요 · 티켓을 쓰면 다시 받을 수 있어요"
      : `하루 한 번, 누르면 ${attendance.reward}장`,
    button: checkingIn
      ? "출석하는 중…"
      : full
        ? "출석하기"
        : `출석하고 ${attendance.reward}장 받기`,
  };
}

export function TodayTickets({
  data,
  skin,
}: {
  data: DailyTicketsData;
  skin: "nyaki" | "minimal";
}) {
  const minimal = skin === "minimal";
  const { attendance, quests, tickets } = data;
  const { play, react } = useNyakiReaction();
  // 문구의 "오늘 · 내일"은 1분마다 다시 센다 — 자정을 넘겨 켜 둔 화면도 맞게.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const text = attendanceText(data, now);
  const doneCount = [quests.pet, quests.addWord, quests.review].filter(
    (quest) => quest.status === "done",
  ).length;

  function pet() {
    react("good");
    data.onPet();
  }

  const linkClass = minimal
    ? "text-xs font-medium text-ink underline decoration-ink/30 underline-offset-4 transition-colors hover:decoration-ink"
    : "rounded-full border border-ink/15 px-3 py-1 text-[13px] text-ink/75 transition-colors hover:border-ink/40 hover:text-ink";

  return (
    <section
      aria-labelledby="daily-title"
      className={cn(
        minimal
          ? "mx-auto max-w-3xl pt-10 text-[13px]"
          : "rounded-[24px] border border-ink/10 bg-card p-6 sm:p-7",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="daily-title"
          className={minimal ? "text-sm font-medium text-ink" : "font-display text-[22px] text-ink"}
        >
          오늘의 티켓
        </h2>
        <Balance tickets={tickets} gain={data.gain} minimal={minimal} />
      </div>
      <p className={cn("mt-1 text-ink/55", minimal ? "text-xs" : "text-[15px]")}>
        출석하면 {attendance.reward}장, 오늘 할 일을 다 하면 {quests.reward}장 더 받아요.
        티켓 한 장으로 냐키에게 한 번 물어볼 수 있어요.
      </p>

      <div
        className={cn(
          "mt-5 grid gap-6 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]",
          !minimal && "md:gap-8",
        )}
      >
        {/* 출석 */}
        <div
          className={cn(
            "flex flex-col justify-between gap-4",
            !minimal && "rounded-2xl bg-ink/[0.035] p-5",
          )}
        >
          <div>
            <p className={cn("font-semibold text-ink", minimal ? "text-[13px]" : "text-[15px]")}>
              {attendance.streak > 0 ? `${attendance.streak}일 연속 출석` : "오늘 첫 출석"}
            </p>
            <p className={cn("mt-1 text-ink/55", minimal ? "text-xs" : "text-sm")}>{text.line}</p>
          </div>
          <button
            type="button"
            onClick={data.onCheckIn}
            disabled={attendance.checkedInToday || data.checkingIn}
            className={cn(
              "w-fit shrink-0 font-medium transition-colors",
              minimal
                ? cn(
                    "text-[13px] underline underline-offset-[6px]",
                    attendance.checkedInToday
                      ? "text-ink/40 no-underline"
                      : "text-ink decoration-ink/30 hover:decoration-ink disabled:opacity-60",
                  )
                : cn(
                    "h-10 rounded-full px-4 text-sm",
                    attendance.checkedInToday
                      ? "border border-ink/15 text-ink/50"
                      : "bg-ink text-cream hover:bg-ink/85 disabled:opacity-60",
                  ),
            )}
          >
            {text.button}
          </button>
        </div>

        {/* 오늘 할 일 */}
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <p className={cn("font-semibold text-ink", minimal ? "text-[13px]" : "text-[15px]")}>
              오늘 할 일
            </p>
            <p className={cn("tabular-nums text-ink/50", minimal ? "text-xs" : "text-[13px]")}>
              {quests.rewarded
                ? `다 했어요 · ${quests.reward}장 받았어요`
                : `${doneCount}/3 · 다 하면 ${quests.reward}장`}
            </p>
          </div>
          <ul className="mt-2 flex flex-col">
            <QuestRow
              minimal={minimal}
              quest={quests.pet}
              title="냐키 쓰다듬기"
              hint={quests.pet.status === "done" ? undefined : "고양이를 눌러 주세요"}
              action={
                <button
                  type="button"
                  onClick={pet}
                  aria-label="냐키 쓰다듬기"
                  className="block rounded-xl transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink/40 active:scale-95"
                >
                  <LyingNyaki play={play} className="w-[58px]" />
                </button>
              }
            />
            <QuestRow
              minimal={minimal}
              quest={quests.addWord}
              title="단어 추가하기"
              hint={quests.addWord.status === "done" ? undefined : "단어나 빈칸 노트 하나"}
              action={
                <Link href={data.addHref} className={linkClass}>
                  추가하기
                </Link>
              }
            />
            <QuestRow
              minimal={minimal}
              quest={quests.review}
              title="복습 끝내기"
              hint={
                quests.review.status === "empty"
                  ? "복습할 카드가 없어요 · 단어를 하나 추가해 주세요"
                  : quests.review.status === "open"
                    ? `남은 카드 ${quests.review.left}장`
                    : undefined
              }
              action={
                quests.review.status === "open" ? (
                  <Link href="/review" className={linkClass}>
                    복습하기
                  </Link>
                ) : null
              }
            />
          </ul>
        </div>
      </div>

      {tickets.plan === "free" ? (
        <Link
          href="/pricing"
          className={cn(
            "mt-4 block w-fit text-ink/35 transition-colors hover:text-ink/70",
            minimal ? "text-[11px]" : "text-xs",
          )}
        >
          Pro는 출석 · 오늘 할 일마다 5장
        </Link>
      ) : null}
    </section>
  );
}
