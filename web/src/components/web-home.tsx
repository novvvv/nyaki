"use client";

import Link from "next/link";

import { CatEarsMark } from "@/components/cat-ears-mark";
import { InstallButton } from "@/components/install-button";
import { MinimalHome } from "@/components/minimal-home";
import type {
  TodayBook,
  TodayViewProps,
  WeekDay,
} from "@/components/today-view";
import { useNyakiImage } from "@/lib/nyaki-skin";
import { useSiteSkin } from "@/lib/site-skin";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

/** 넓은 화면이라 앱(4개)보다 많이 — 한 줄에 하나씩. 미니멀은 세 단 중 한 단이라 5개. */
const BOOK_LIMIT = { nyaki: 6, minimal: 5 } as const;

/** 명조 소제목 — 테스트 화면 · 소개 페이지와 같은 크기. */
function Heading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2
      id={id}
      className="font-serif text-2xl font-bold tracking-[-0.01em] text-ink"
    >
      {children}
    </h2>
  );
}

/**
 * 오늘 복습 — 테스트 카드와 같은 테두리 · 분홍 그림자에, 복습할 장 수를 명조로 크게.
 * 다 보면 "끝!"과 웃는 냐키.
 */
function DueHero({ due }: { due: number | null }) {
  const done = due === 0;
  const nyaki = useNyakiImage();
  return (
    <section
      aria-labelledby="due-title"
      className="relative overflow-hidden rounded-3xl border border-ink/80 bg-cream card-lift"
    >
      <div className="relative z-10 flex flex-col justify-between p-8 sm:min-h-[24rem] sm:p-10 sm:pr-[42%]">
        <div>
          <p id="due-title" className="text-lg text-ink/75">
            오늘 복습
          </p>
          <p className="mt-4 font-serif text-8xl font-bold leading-none tracking-[-0.02em] text-ink tabular-nums lg:text-[128px]">
            {due === null ? "–" : done ? "끝!" : due}
            {due !== null && !done ? (
              <span className="ml-2 font-sans text-2xl font-medium tracking-normal text-ink/75">
                장
              </span>
            ) : null}
          </p>
          <p className="mt-6 max-w-sm text-balance text-lg leading-relaxed text-ink/75">
            {done
              ? "오늘 볼 카드를 다 봤어요. 새 단어를 담아 보세요."
              : "잊어버리기 직전인 카드부터 보여 드려요."}
          </p>
        </div>
        <Link
          href={done ? "/word-books" : "/review"}
          className="group relative mt-10 inline-flex h-12 w-fit min-w-52 items-center justify-center whitespace-nowrap rounded-lg border border-ink bg-ink px-8 text-base font-medium text-cream transition-colors hover:bg-ink/85"
        >
          <CatEarsMark />
          {done ? "단어장 가기" : "테스트 시작"}
        </Link>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={nyaki(done ? "happy" : "fighting")}
        alt=""
        width={900}
        height={1206}
        className="pointer-events-none absolute -bottom-12 right-6 hidden w-[38%] max-w-[300px] sm:block"
      />
    </section>
  );
}

/**
 * 이번 주 기록 — 월요일부터 하루 한 줄. 넘긴 카드 수를 막대와 숫자로.
 * 막대는 이번 주에 가장 많이 본 날을 끝으로 잡는다. 오늘 줄은 분홍.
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
              "grid grid-cols-[1.5rem_2rem_minmax(0,1fr)_3.5rem] items-center gap-3 rounded-lg px-3 py-2.5 text-sm tabular-nums",
              day.isToday && "bg-blush-soft",
            )}
          >
            <span
              className={cn(
                day.isToday ? "font-semibold text-ink" : "text-ink/60",
              )}
            >
              {day.weekday}
            </span>
            <span
              className={cn(
                "font-serif text-base",
                day.isFuture ? "text-ink/30" : "text-ink",
                day.isToday && "font-bold",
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
        <p className="text-base font-semibold text-ink">
          {streak > 0 ? `${streak}일 연속 출석` : "오늘 첫 출석"}
        </p>
        <p className="mt-0.5 text-sm text-ink/60">
          {checkedIn ? "오늘 출석했어요" : "하루 한 번 눌러 주세요"}
        </p>
      </div>
      <button
        type="button"
        onClick={onCheckIn}
        disabled={checkedIn || checkingIn}
        className={cn(
          "h-10 shrink-0 rounded-lg px-4 text-sm font-medium transition-colors",
          checkedIn
            ? "border border-ink/15 text-ink/60"
            : "border border-ink bg-ink text-cream hover:bg-ink/85 disabled:opacity-60",
        )}
      >
        {checkedIn ? "완료" : checkingIn ? "출석 중…" : "출석하기"}
      </button>
    </div>
  );
}

/** 단어장 한 줄 — 이름과 개수, 암기율 막대, 오늘 복습할 카드. */
function BookRow({ book }: { book: TodayBook }) {
  const mastery = Math.min(100, Math.max(0, book.mastery));
  return (
    <li>
      <Link
        href={`/word-books/${book.id}`}
        className="group flex flex-col gap-3 px-3 py-4 transition-colors hover:bg-subtle sm:grid sm:grid-cols-[minmax(0,1fr)_14rem_5.5rem] sm:items-center sm:gap-6"
      >
        <span className="min-w-0">
          <span className="block truncate text-base font-medium text-ink">
            {book.title}
          </span>
          <span className="mt-0.5 block text-sm text-ink/60 tabular-nums">
            {book.items}개
          </span>
        </span>
        <span className="flex items-center gap-3 text-sm tabular-nums">
          <span
            aria-hidden
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/10"
          >
            <span
              className="block h-full rounded-full bg-ink"
              style={{ width: `${mastery}%` }}
            />
          </span>
          <span className="w-10 text-right text-ink/75">{book.mastery}%</span>
        </span>
        <span className="sm:text-right">
          {book.due > 0 ? (
            <span className="inline-block rounded-full bg-blush px-2.5 py-1 text-xs font-semibold text-ink tabular-nums">
              복습 {book.due}
            </span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

/** 단어 다운로드 — 분홍 표지에 냐키. */
function PackLink() {
  const nyaki = useNyakiImage();
  return (
    <Link
      href="/downloads"
      className="mt-4 flex items-center gap-4 rounded-2xl border border-ink/15 p-4 transition-colors hover:border-ink/40"
    >
      <span className="relative h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-blush-soft ring-1 ring-ink/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={nyaki("angry")}
          alt=""
          width={900}
          height={1206}
          className="absolute -bottom-3 left-1/2 w-[110%] max-w-none -translate-x-1/2"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium text-ink">
          JLPT N5 그림 단어 팩
        </span>
        <span className="mt-0.5 block text-sm text-ink/60">
          그림으로 외우는 N5 단어
        </span>
      </span>
    </Link>
  );
}

/**
 * 브라우저 메인(로그인한 사람) — 앱의 오늘 화면과 같은 데이터를 넓은 화면 모양으로.
 * 첫 화면: 날짜 · 인사 · 출석, 왼쪽에 오늘 복습 카드, 오른쪽에 이번 주 기록.
 * 아래: 내 단어장 목록, 새 단어 · 앱 다운로드 · 요금제.
 */
export function WebHomeView(today: TodayViewProps) {
  return (
    <main className="mx-auto w-full max-w-6xl break-keep px-6 pb-24 pt-12">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <p className="text-sm text-ink/60">{today.dateLabel}</p>
          <h1 className="mt-2 font-serif text-4xl font-bold tracking-[-0.02em] text-ink lg:text-5xl">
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

      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
        <DueHero due={today.due} />
        <WeekLog week={today.week} />
      </div>

      <div className="mt-20 grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
        <section aria-labelledby="books-title">
          <div className="flex items-baseline justify-between gap-4">
            <Heading id="books-title">내 단어장</Heading>
            <Link
              href="/word-books"
              className="text-sm text-ink/60 underline-offset-4 transition-colors hover:text-ink hover:underline"
            >
              전체 보기
            </Link>
          </div>
          {today.books.length > 0 ? (
            <ul className="mt-4 divide-y divide-ink/10 border-y border-ink/10">
              {today.books.map((book) => (
                <BookRow key={book.id} book={book} />
              ))}
            </ul>
          ) : (
            <Link
              href="/word-books/new"
              className="mt-4 flex min-h-24 items-center justify-center rounded-2xl border border-dashed border-ink/20 text-sm text-ink/60 transition-colors hover:border-ink/40 hover:text-ink"
            >
              {today.booksLoading ? "불러오는 중…" : "+ 첫 단어장 만들기"}
            </Link>
          )}
        </section>

        <div className="flex flex-col">
          <section aria-labelledby="pack-title">
            <Heading id="pack-title">새 단어</Heading>
            <PackLink />
          </section>
          <div className="mt-10 flex flex-col items-start gap-3">
            <InstallButton />
            <Link
              href="/pricing"
              className="text-sm text-ink/60 underline-offset-4 transition-colors hover:text-ink hover:underline"
            >
              요금제 보기
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

/**
 * 브라우저 메인 — 화면 스킨에 따라 미니멀(노트 문서) 또는 냐키 모양.
 * 데이터는 앱의 오늘 화면과 같이 쓴다(lib/use-today.ts).
 */
export function WebHome() {
  const skin = useSiteSkin();
  const today = useToday(BOOK_LIMIT[skin]);
  return skin === "minimal" ? (
    <MinimalHome {...today} />
  ) : (
    <WebHomeView {...today} />
  );
}
