"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import {
  MemoryCurve,
  type MemoryPoint,
  type MemorySeries,
} from "@/components/charts/memory-curve";
import { WordAddedTrend } from "@/components/charts/word-added-trend";
import { IndexLabel } from "@/components/minimal-ui";
import type { TodayViewProps } from "@/components/today-view";
import {
  fetchDailyAdded,
  fetchMasteryHistory,
  type DailyAdded,
  type MasteryPoint,
} from "@/lib/api-client";
import { useNyakiImage } from "@/lib/nyaki-skin";
import { fillDailyCounts, type DailyCount } from "@/lib/stats";
import { cn } from "@/lib/utils";

const CURVE_DAYS = 30;

/** 구획 이름 — doildev의 PAPERS · AWARDS처럼 작게, 자간을 넓게. */
const COLUMN_LABEL = "text-[11px] tracking-[0.25em] text-ink/60";

/** 단어장별 날짜별 기록을 날짜마다 더한다 — 모든 단어장을 합친 곡선. */
function sumByDate(history: Record<string, MasteryPoint[]>): MemoryPoint[] {
  const byDate = new Map<string, MemoryPoint>();
  for (const points of Object.values(history)) {
    for (const point of points) {
      const sum = byDate.get(point.date) ?? {
        date: point.date,
        ok: 0,
        cards: 0,
      };
      sum.ok += point.ok;
      sum.cards += point.cards;
      // 장기 기억은 예전 서버가 안 보낸다 — 온 것만 더하고, 하나도 없으면 비워 둔다.
      if (point.long !== undefined) sum.long = (sum.long ?? 0) + point.long;
      byDate.set(point.date, sum);
    }
  }
  return [...byDate.values()]
    .filter((point) => point.cards > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

interface MemoryNote {
  /** 받는 중이면 null */
  curve: MemoryPoint[] | null;
}

/** 메인의 기억 곡선 — 통계 화면과 같은 API(/v1/stats/mastery-history)로 받는다. */
function useMemoryNote(): MemoryNote {
  const { getToken } = useAuth();
  const [history, setHistory] = useState<Record<string, MasteryPoint[]> | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await getToken();
      if (!token) return;
      try {
        const rows = await fetchMasteryHistory(token, CURVE_DAYS);
        if (!cancelled) setHistory(rows);
      } catch {
        // 곡선 하나 때문에 메인을 못 보게 만들지 않는다 — 빈 곡선으로 둔다.
        if (!cancelled) setHistory({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken]);

  const curve = useMemo(() => (history ? sumByDate(history) : null), [history]);
  return { curve };
}

interface AddedNote {
  /** 날짜별 추가한 단어 수(빈 날도 0으로 채움). 받는 중이면 null */
  added: DailyCount[] | null;
}

/** 메인의 단어 추가 막대 — 통계 화면과 같은 API(/v1/stats/daily-added), 곡선과 같은 30일. */
function useAddedNote(): AddedNote {
  const { getToken } = useAuth();
  const [rows, setRows] = useState<DailyAdded[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await getToken();
      if (!token) return;
      try {
        const next = await fetchDailyAdded(token, CURVE_DAYS);
        if (!cancelled) setRows(next);
      } catch {
        // 막대 하나 때문에 메인을 못 보게 만들지 않는다 — 빈 막대로 둔다.
        if (!cancelled) setRows([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken]);

  const added = useMemo(
    () => (rows ? fillDailyCounts(rows, CURVE_DAYS) : null),
    [rows],
  );
  return { added };
}

/** 미니멀 스킨의 브라우저 메인(로그인한 사람). 데이터를 모아 아래 모양에 넘긴다. */
export function MinimalHome(today: TodayViewProps) {
  const note = useMemoryNote();
  const added = useAddedNote();
  return <MinimalHomeView {...today} {...note} {...added} />;
}

/**
 * 곡선 한 단 — 구획 이름 · 뜻 한 줄 · 오늘 값과 30일 동안 는 수 · 곡선.
 * 장기 기억을 안 보내는 예전 서버면 빈 곡선(기록이 쌓이면 그려진다는 문구)으로 둔다.
 */
function CurveColumn({
  id,
  title,
  note,
  label,
  series,
  curve,
}: {
  id: string;
  title: string;
  note: string;
  label: string;
  series: MemorySeries;
  curve: MemoryPoint[] | null;
}) {
  const points =
    curve &&
    (series === "ok" || curve.some((point) => point.long !== undefined))
      ? curve
      : curve
        ? []
        : null;
  const value = (point: MemoryPoint) =>
    series === "long" ? (point.long ?? 0) : point.ok;
  const latest = points?.at(-1);
  const gained =
    points && points.length > 1 ? value(latest!) - value(points[0]!) : null;

  return (
    <section aria-labelledby={id}>
      <div className="flex items-baseline gap-3">
        <IndexLabel id={id} className={COLUMN_LABEL}>
          {title}
        </IndexLabel>
        <span className="text-[11px] text-ink/40">최근 {CURVE_DAYS}일</span>
      </div>
      <p className="mt-1 text-[11px] text-ink/45">{note}</p>
      {latest ? (
        <p className="mt-4 text-ink/70">
          {label}{" "}
          <b className="font-display text-base font-medium tabular-nums text-ink">
            {value(latest)}
          </b>
          장
          {gained !== null && gained !== 0 ? (
            <span className="text-ink/45">
              {" "}
              · {CURVE_DAYS}일 새 {gained > 0 ? "+" : ""}
              {gained}
            </span>
          ) : null}
        </p>
      ) : null}
      <div className="mt-4 pl-7">
        {points ? (
          <MemoryCurve points={points} series={series} />
        ) : (
          <p className="flex h-40 items-center text-ink/45">불러오는 중…</p>
        )}
      </div>
    </section>
  );
}

/**
 * 단어 추가 한 단 — 통계 화면의 New words와 같은 막대(막대 · 곡선 토글 포함).
 * 이름표 · 뜻 한 줄은 곡선 단과 같은 모양이고, 곡선 단의 "오늘 값" 줄 자리에
 * 차트의 제목 줄이 온다. 막대 그림 칸(160px)의 위끝이 곡선 그림 칸과 같은 높이에
 * 오도록 차트를 조금 덜 띄운다(제목 줄 아래 12px + 차트 안 위 여백 14px만큼).
 */
function AddedColumn({ added }: AddedNote) {
  const total = added?.reduce((sum, day) => sum + day.count, 0) ?? 0;
  return (
    <section aria-labelledby="added-title">
      <div className="flex items-baseline gap-3">
        <IndexLabel id="added-title" className={COLUMN_LABEL}>
          New words
        </IndexLabel>
        <span className="text-[11px] text-ink/40">최근 {CURVE_DAYS}일</span>
      </div>
      <p className="mt-1 text-[11px] text-ink/45">하루에 새로 추가한 단어</p>
      {added ? (
        <div className="mt-2.5">
          <WordAddedTrend
            data={added}
            note={`${CURVE_DAYS}일 동안 ${total}개`}
            shapeToggle
          />
        </div>
      ) : (
        <p className="mt-4 flex h-40 items-center text-ink/45">불러오는 중…</p>
      )}
    </section>
  );
}

/**
 * 미니멀 스킨의 메인 — doildev 같은 한 장짜리 노트. 선 · 상자 없이 여백으로 나눈다.
 * 맨 위 가운데: 왼쪽에 냐키, 오른쪽에 오늘 복습할 카드 수 · 문구 · 테스트 시작 · 연습 모드.
 * 그 아래 세 단: 장기 기억 곡선(다음 복습이 한 달 이상 남은 카드) |
 * 외운 카드 곡선(하루 이상 남은 카드) | 날짜별 추가한 단어. 모두 지난 30일.
 * 두 곡선은 같은 세로 기준(전체 카드)이다. 세 단이 좁아지지 않게 본문을 머리말(5xl)보다
 * 넓은 6xl로 둔다 — 머리말은 가운데 정렬이라 폭이 달라도 어긋나 보이지 않는다.
 * 중간 폭에서는 곡선 둘을 나란히, 단어 추가는 그 아래 한 줄 전체로.
 */
export function MinimalHomeView({
  due,
  curve,
  added,
}: Pick<TodayViewProps, "due"> & MemoryNote & AddedNote) {
  const done = due === 0;
  const nyaki = useNyakiImage();

  return (
    <main className="mx-auto w-full max-w-6xl break-keep px-6 pb-24 text-[13px] leading-relaxed">
      {/* 오늘 — 냐키와 숫자를 한 묶음으로 가운데에. 왼쪽 냐키(할 일이 있으면 파이팅,
          다 보면 웃는 얼굴)는 상반신만, 아래를 흐리게 지워 잘린 자리가 보이지 않게.
          오른쪽은 숫자 · 문구 · 링크를 왼쪽 정렬로. */}
      <section
        aria-label="오늘 복습"
        className="flex items-center justify-center gap-8 pt-10 sm:gap-10"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={nyaki(done ? "happy" : "fighting")}
          alt=""
          width={900}
          height={1206}
          className="pointer-events-none h-[184px] w-40 shrink-0 object-cover object-top [mask-image:linear-gradient(to_bottom,#000_72%,transparent)]"
        />
        <div className="min-w-0">
          <p
            className={cn(
              "font-display text-[64px] font-medium leading-none tabular-nums",
              done ? "text-ink/25" : "text-ink",
            )}
          >
            {due ?? "–"}
          </p>
          <p className="mt-4 text-sm text-ink/80">
            {due === null
              ? "복습할 카드를 세는 중…"
              : done
                ? "오늘은 복습할 단어가 없다냥"
                : "오늘 복습할 카드"}
          </p>
          <div className="mt-3 flex items-center gap-3">
            {due !== null && !done ? (
              <>
                <Link
                  href="/review"
                  className="font-medium text-ink underline decoration-ink/30 underline-offset-[6px] transition-colors hover:decoration-ink"
                >
                  테스트 시작
                </Link>
                <span aria-hidden className="text-ink/30">
                  ·
                </span>
              </>
            ) : null}
            <Link
              href="/review/practice"
              className="text-ink/55 transition-colors hover:text-ink"
            >
              {done ? "연습 모드로 넘겨 보기" : "연습 모드"}
            </Link>
          </div>
        </div>
      </section>

      {/* 세 단 — 장기 기억 | 외운 카드 | 단어 추가. */}
      <div className="mt-20 grid gap-x-12 gap-y-14 md:grid-cols-2 lg:grid-cols-3">
        <CurveColumn
          id="long-term-title"
          title="Long-term memory"
          note="다음 복습이 한 달 이상 남은 카드"
          label="장기 기억"
          series="long"
          curve={curve}
        />
        <CurveColumn
          id="mastery-title"
          title="Mastery"
          note="다음 복습이 하루 이상 남은 카드"
          label="외운 카드"
          series="ok"
          curve={curve}
        />
        <div className="md:col-span-2 lg:col-span-1">
          <AddedColumn added={added} />
        </div>
      </div>
    </main>
  );
}
