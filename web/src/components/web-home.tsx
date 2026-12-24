"use client";

import Link from "next/link";

import {
  DashboardWidget,
  WidgetBoard,
  useDashboardData,
  useLongTermSpan,
  type DashboardData,
} from "@/components/dashboard-widgets";
import { InstallButton } from "@/components/install-button";
import { MinimalHome } from "@/components/minimal-home";
import type { TodayViewProps, WeekDay } from "@/components/today-view";
import { useDashboardLayout } from "@/lib/dashboard-layout";
import { useNyakiImage } from "@/lib/nyaki-skin";
import { useInstallState } from "@/lib/pwa";
import { useSiteSkin } from "@/lib/site-skin";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

/** 내 단어장 칸에 보여 줄 단어장 수 — 세 단 중 한 단이라 앱(4개)보다 조금 많이. */
const BOOK_LIMIT = { nyaki: 6, minimal: 5 } as const;

/** 소제목 — 둥근 제목 글꼴(Jua). */
function Heading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="font-display text-[22px] text-ink">
      {children}
    </h2>
  );
}

/**
 * 오늘 복습 — 종이 위에 놓인 큰 카드. 복습할 장 수를 크게, 아래에 테스트 시작 · 연습 모드.
 * 오른쪽에는 냐키(할 일이 있으면 파이팅, 다 보면 웃는 얼굴). 다 보면 "끝!".
 */
function DueHero({ due }: { due: number | null }) {
  const done = due === 0;
  const nyaki = useNyakiImage();
  return (
    <section
      aria-labelledby="due-title"
      className="card-lift relative overflow-hidden rounded-[28px] border border-ink/10 bg-card"
    >
      <div className="relative z-10 flex flex-col justify-between p-8 sm:min-h-[23rem] sm:p-10 sm:pr-[42%]">
        <div>
          <p id="due-title" className="text-[17px] text-ink/65">
            오늘 복습
          </p>
          <p className="mt-3 font-display text-8xl leading-none text-ink tabular-nums lg:text-[120px]">
            {due === null ? "–" : done ? "끝!" : due}
            {due !== null && !done ? (
              <span className="ml-2 font-sans text-2xl font-medium text-ink/70">
                장
              </span>
            ) : null}
          </p>
          <p className="mt-5 max-w-sm text-balance text-[17px] leading-relaxed text-ink/70">
            {done
              ? "오늘 볼 카드를 다 봤어요. 새 단어를 담아 보세요."
              : "잊어버리기 직전인 카드부터 보여 드려요."}
          </p>
        </div>
        <div className="mt-9 flex flex-wrap items-center gap-2">
          <Link
            href={done ? "/word-books" : "/review"}
            className="inline-flex h-12 min-w-44 items-center justify-center whitespace-nowrap rounded-full bg-ink px-7 text-[16px] font-medium text-cream transition-[background-color,transform] hover:bg-ink/85 active:scale-[0.98]"
          >
            {done ? "단어장 가기" : "테스트 시작"}
          </Link>
          <Link
            href="/review/practice"
            className="inline-flex h-12 items-center justify-center whitespace-nowrap rounded-full px-5 text-[15px] text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink"
          >
            {done ? "연습 모드로 넘겨 보기" : "연습 모드"}
          </Link>
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={nyaki(done ? "happy" : "fighting")}
        alt=""
        width={900}
        height={1206}
        className="pointer-events-none absolute -bottom-12 right-6 hidden w-[38%] max-w-[290px] sm:block"
      />
    </section>
  );
}

/**
 * 이번 주 기록 — 월요일부터 하루 한 줄. 넘긴 카드 수를 막대와 숫자로.
 * 막대는 이번 주에 가장 많이 본 날을 끝으로 잡는다. 오늘 줄은 옅은 바탕.
 */
function WeekLog({ week }: { week: WeekDay[] }) {
  const studied = week.filter((day) => day.reviews > 0).length;
  const most = Math.max(1, ...week.map((day) => day.reviews));
  return (
    <section aria-labelledby="week-title" className="flex flex-col">
      <Heading id="week-title">이번 주 기록</Heading>
      <ol className="mt-4 flex flex-col">
        {week.map((day) => (
          <li
            key={day.date}
            className={cn(
              "grid grid-cols-[1.5rem_2rem_minmax(0,1fr)_3.5rem] items-center gap-3 rounded-xl px-3 py-2.5 text-sm tabular-nums",
              day.isToday && "bg-ink/[0.05]",
            )}
          >
            <span
              className={cn(
                day.isToday ? "font-semibold text-ink" : "text-ink/55",
              )}
            >
              {day.weekday}
            </span>
            <span
              className={cn(
                "font-display text-[17px]",
                day.isFuture ? "text-ink/30" : "text-ink",
              )}
            >
              {day.day}
            </span>
            <span
              aria-hidden
              className={cn(
                "h-1.5 overflow-hidden rounded-full",
                day.isFuture ? "" : "bg-ink/10",
              )}
            >
              {day.reviews > 0 ? (
                <span
                  className="block h-full rounded-full bg-ink"
                  style={{ width: `${(day.reviews / most) * 100}%` }}
                />
              ) : null}
            </span>
            <span
              className={cn(
                "text-right",
                day.reviews > 0 ? "font-medium text-ink" : "text-ink/30",
              )}
            >
              {day.reviews > 0 ? `${day.reviews}장` : day.isFuture ? "" : "–"}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-4 px-3 text-sm text-ink/60">
        이번 주 <b className="font-semibold text-ink">{studied}일</b> 복습했어요
      </p>
    </section>
  );
}

/** 출석 — 하루 한 번. 인사 옆에 한 줄로. */
function Attendance({
  streak,
  checkedIn,
  checkingIn,
  onCheckIn,
}: {
  streak: number;
  checkedIn: boolean;
  checkingIn: boolean;
  onCheckIn: () => void;
}) {
  return (
    <div className="flex items-center gap-4">
      <div className="sm:text-right">
        <p className="text-[15px] font-semibold text-ink">
          {streak > 0 ? `${streak}일 연속 출석` : "오늘 첫 출석"}
        </p>
        <p className="mt-0.5 text-sm text-ink/55">
          {checkedIn ? "오늘 출석했어요" : "하루 한 번 눌러 주세요"}
        </p>
      </div>
      <button
        type="button"
        onClick={onCheckIn}
        disabled={checkedIn || checkingIn}
        className={cn(
          "h-10 shrink-0 rounded-full px-4 text-sm font-medium transition-colors",
          checkedIn
            ? "border border-ink/15 text-ink/55"
            : "bg-ink text-cream hover:bg-ink/85 disabled:opacity-60",
        )}
      >
        {checkedIn ? "완료" : checkingIn ? "출석 중…" : "출석하기"}
      </button>
    </div>
  );
}

/**
 * 앱 설치 — 폰 홈 화면이나 컴퓨터에 냐키를 앱처럼 둔다. 이미 앱으로 열었으면 그리지 않는다.
 * 설치 방법은 /download에 플랫폼별로 있다.
 */
function InstallCard() {
  const state = useInstallState();
  if (state === "installed" || state === "unknown") return null;
  return (
    <section
      aria-labelledby="install-title"
      className="flex flex-col gap-5 rounded-[24px] border border-ink/10 bg-card p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7"
    >
      <div>
        <h2 id="install-title" className="font-display text-[22px] text-ink">
          냐키를 앱으로 두세요
        </h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-ink/60">
          폰 홈 화면이나 컴퓨터에 설치하면 앱처럼 바로 열려요.{" "}
          <Link
            href="/download"
            className="whitespace-nowrap text-ink underline decoration-ink/25 underline-offset-4 transition-colors hover:decoration-ink"
          >
            설치 방법 보기
          </Link>
        </p>
      </div>
      <InstallButton className="shrink-0 sm:items-end sm:text-right" />
    </section>
  );
}

/**
 * 대시보드(로그인한 사람, 냐키 스킨) — 앱의 오늘 화면과 같은 데이터를 넓은 화면 모양으로.
 * 첫 화면: 날짜 · 인사 · 출석, 왼쪽에 오늘 복습 카드, 오른쪽에 이번 주 기록.
 * 아래: 고른 그래프(처음은 내 단어장 · 장기 기억 · 단어 추가), 앱 설치, 요금제.
 */
export function WebHomeView({
  data,
  ...today
}: TodayViewProps & { data: Partial<DashboardData> }) {
  const layout = useDashboardLayout("nyaki");
  const [span, setSpan] = useLongTermSpan();
  return (
    <main className="mx-auto w-full max-w-6xl break-keep px-5 pb-24 pt-10 sm:px-6 sm:pt-12">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <p className="text-sm text-ink/55">{today.dateLabel}</p>
          <h1 className="mt-2 font-display text-4xl text-ink lg:text-[44px]">
            안녕하세요!
          </h1>
        </div>
        {today.streak !== null ? (
          <Attendance
            streak={today.streak}
            checkedIn={today.checkedIn}
            checkingIn={today.checkingIn}
            onCheckIn={today.onCheckIn}
          />
        ) : null}
      </header>

      <div className="mt-9 grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
        <DueHero due={today.due} />
        <WeekLog week={today.week} />
      </div>

      <div className="mt-16">
        <WidgetBoard
          skin="nyaki"
          layout={layout}
          render={(id, title) => (
            <DashboardWidget
              id={id}
              title={title}
              data={data}
              books={today.books}
              booksLoading={today.booksLoading}
              span={span}
              onSpan={setSpan}
            />
          )}
        />
      </div>

      <div className="mt-12 flex flex-col gap-5">
        <InstallCard />
        <Link
          href="/pricing"
          className="w-fit text-sm text-ink/55 underline-offset-4 transition-colors hover:text-ink hover:underline"
        >
          요금제 보기
        </Link>
      </div>
    </main>
  );
}

/** 냐키 스킨 대시보드 — 고른 그래프에 필요한 자료만 받아 위 모양에 넘긴다. */
function NyakiHome(today: TodayViewProps) {
  const layout = useDashboardLayout("nyaki");
  const data = useDashboardData(layout.widgets);
  return <WebHomeView {...today} data={data} />;
}

/**
 * 대시보드 — 화면 스킨에 따라 미니멀(노트 문서) 또는 냐키 모양.
 * 데이터는 앱의 오늘 화면과 같이 쓴다(lib/use-today.ts).
 */
export function WebHome() {
  const skin = useSiteSkin();
  const today = useToday(BOOK_LIMIT[skin]);
  return skin === "minimal" ? (
    <MinimalHome {...today} />
  ) : (
    <NyakiHome {...today} />
  );
}
