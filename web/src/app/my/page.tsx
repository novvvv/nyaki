"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { loadTicketBurst, saveTicketBurst } from "@/components/ticket-burst";
import { TodayTickets } from "@/components/today-tickets";
import { Card, PageHeader, SubtleButton, TextInput } from "@/components/ui";
import {
  checkIn,
  fetchProgress,
  updateSettings,
  type Progress,
} from "@/lib/api-client";
import {
  loadShowDelays,
  loadSkin,
  saveShowDelays,
  saveSkin,
  type ReviewSkin,
} from "@/lib/review";
import { useAppMode } from "@/lib/app-mode";
import {
  CHART_PERIODS,
  periodShort,
  setChartPrefs,
  useChartPrefs,
  type ChartStyle,
} from "@/lib/chart-prefs";
import { useNyakiImage } from "@/lib/nyaki-skin";
import { setSiteSkin, SITE_SKINS, useSiteSkin } from "@/lib/site-skin";
import { resetLabel } from "@/lib/study-day";
import { loadTheme, saveTheme, type Theme } from "@/lib/theme";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";
import { bookMeta, useVocab } from "@/lib/vocab-store";

/** 앱의 켜고 끄기 스위치. */
function Switch({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className={cn(
        "relative h-7 w-12 shrink-0 rounded-full transition",
        on ? "bg-ink" : "bg-ink/15",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute left-0.5 top-0.5 size-6 rounded-full bg-cream shadow-sm transition-transform",
          on && "translate-x-5",
        )}
      />
    </button>
  );
}

/** 앱의 고르기 — 알약 묶음. 웹은 테두리 버튼 줄(SubtleButton)이다. */
function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex w-full gap-0.5 rounded-full bg-subtle p-1">
      {options.map((option) => {
        const on = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex-1 rounded-full py-1.5 text-xs transition",
              on
                ? "bg-cream font-semibold text-ink shadow-sm"
                : "font-medium text-ink/45 hover:text-ink/70",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 다음 복습 시각을 보여줄지.
 *
 * 저장 버튼이 없다 — 서버가 아니라 이 브라우저에만 남는 화면 설정이라 누르는
 * 즉시 반영된다. 기본은 꺼짐이다.
 */
function DelayHintToggle() {
  // 초기값으로 읽는다 — 이펙트에서 읽으면 꺼짐이 한 프레임 보인다.
  const [on, setOn] = useState(loadShowDelays);
  const app = useAppMode();

  if (app) {
    return (
      <Switch
        on={on}
        onClick={() => {
          const next = !on;
          setOn(next);
          saveShowDelays(next);
        }}
      />
    );
  }

  return (
    <SubtleButton
      aria-pressed={on}
      onClick={() => {
        const next = !on;
        setOn(next);
        saveShowDelays(next);
      }}
      className={cn(
        "px-3.5 py-1.5 text-xs",
        on && "border-ink bg-ink text-cream hover:text-cream",
      )}
    >
      {on ? "켜짐" : "꺼짐"}
    </SubtleButton>
  );
}

/**
 * 티켓 효과 — AI 티켓을 쓸 때 큰 티켓이 찢어지고, 출석 · 오늘 할 일로 받을 때 가운데에서 붙어
 * 날아오는 움직임(components/ticket-burst.tsx)을 보일지. 끄면 남은 장수 숫자만 굴러 준다. 이 브라우저에만 남고, 누르는 즉시 반영된다.
 */
function TicketBurstToggle() {
  const [on, setOn] = useState(loadTicketBurst);
  const app = useAppMode();
  const toggle = () => {
    const next = !on;
    setOn(next);
    saveTicketBurst(next);
  };

  if (app) return <Switch on={on} onClick={toggle} />;

  return (
    <SubtleButton
      aria-pressed={on}
      onClick={toggle}
      className={cn(
        "px-3.5 py-1.5 text-xs",
        on && "border-ink bg-ink text-cream hover:text-cream",
      )}
    >
      {on ? "켜짐" : "꺼짐"}
    </SubtleButton>
  );
}

const SKINS: { value: ReviewSkin; label: string }[] = [
  { value: "plain", label: "기본" },
  { value: "note", label: "노트" },
];

/**
 * 테스트 화면 스킨.
 *
 * 다음 복습 시각 표시와 같이 이 브라우저에만 남는 화면 설정이라 누르는 즉시
 * 반영된다. 기본은 지금의 흰 화면이다.
 */
function SkinPicker() {
  // 초기값으로 읽는다 — 이펙트에서 읽으면 기본이 한 프레임 보인다.
  const [skin, setSkin] = useState(loadSkin);
  const app = useAppMode();

  if (app) {
    return (
      <Segmented
        options={SKINS}
        value={skin}
        onChange={(value) => {
          setSkin(value);
          saveSkin(value);
        }}
      />
    );
  }

  return (
    <div className="flex gap-2">
      {SKINS.map((option) => {
        const on = skin === option.value;
        return (
          <SubtleButton
            key={option.value}
            aria-pressed={on}
            onClick={() => {
              setSkin(option.value);
              saveSkin(option.value);
            }}
            className={cn(
              "px-3.5 py-1.5 text-xs",
              on && "border-ink bg-ink text-cream hover:text-cream",
            )}
          >
            {option.label}
          </SubtleButton>
        );
      })}
    </div>
  );
}

/**
 * 화면 스킨 — 로그인한 뒤 화면 전체의 생김새(미니멀 · 냐키). 이 기기에만 남고 누르는
 * 즉시 바뀐다. 홈 화면에 설치한 앱도 같은 스킨을 따른다.
 */
function SiteSkinPicker() {
  const skin = useSiteSkin();
  const app = useAppMode();

  if (app) {
    return (
      <Segmented
        options={SITE_SKINS}
        value={skin}
        onChange={(value) => setSiteSkin(value)}
      />
    );
  }

  return (
    <div className="flex gap-2">
      {SITE_SKINS.map((option) => {
        const on = skin === option.value;
        return (
          <SubtleButton
            key={option.value}
            aria-pressed={on}
            onClick={() => setSiteSkin(option.value)}
            className={cn(
              "px-3.5 py-1.5 text-xs",
              on && "border-ink bg-ink text-cream hover:text-cream",
            )}
          >
            {option.label}
          </SubtleButton>
        );
      })}
    </div>
  );
}

/** 웹의 고르기 — 테두리 버튼 줄. 고른 칸만 먹색으로 채운다(화면 스킨 고르기와 같은 모양). */
function Choices<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = value === option.value;
        return (
          <SubtleButton
            key={String(option.value)}
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={cn(
              "px-3.5 py-1.5 text-xs",
              on && "border-ink bg-ink text-cream hover:text-cream",
            )}
          >
            {option.label}
          </SubtleButton>
        );
      })}
    </div>
  );
}

const CHART_STYLES: { value: ChartStyle; label: string }[] = [
  { value: "bar", label: "막대" },
  { value: "line", label: "꺾은선" },
];

const PERIOD_OPTIONS = CHART_PERIODS.map((days) => ({
  value: days,
  label: periodShort(days),
}));

const PEAK_OPTIONS = [
  { value: "on", label: "표시" },
  { value: "off", label: "안 함" },
] as const;

/**
 * MAX 색 — 가장 많았던 날의 점 · 막대 · 점선 · 이름표 색. 색상표에서 아무 색이나.
 * 고른 적 없으면 먹색(테마를 따라 다크에선 밝게). 색상표 입력은 보이지 않게 덮어 두고,
 * 보이는 건 지금 색 동그라미와 이름이다.
 */
function MaxColorPicker() {
  const { maxColor } = useChartPrefs();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="ui-btn-subtle relative inline-flex cursor-pointer items-center gap-2 rounded-full border border-ink/15 px-3.5 py-1.5 text-xs text-ink/70 transition hover:border-ink/40 hover:text-ink focus-within:border-ink">
        <span
          aria-hidden
          className={cn(
            "size-3.5 rounded-full border border-ink/20",
            !maxColor && "bg-ink",
          )}
          style={{ backgroundColor: maxColor ?? undefined }}
        />
        {maxColor ? maxColor.toUpperCase() : "먹색 (기본)"}
        <input
          type="color"
          aria-label="MAX 색 고르기"
          value={maxColor ?? "#1d1c1a"}
          onChange={(event) => setChartPrefs({ maxColor: event.target.value })}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
      {maxColor ? (
        <SubtleButton
          className="px-3.5 py-1.5 text-xs"
          onClick={() => setChartPrefs({ maxColor: null })}
        >
          먹색으로
        </SubtleButton>
      ) : null}
    </div>
  );
}

/**
 * 대시보드 그래프 설정 — 이 브라우저에만 남고 누르는 즉시 대시보드에 보인다
 * (lib/chart-prefs.ts). 그래프를 넣고 빼고 순서를 바꾸는 건 대시보드의 '그래프 고르기'.
 */
function ChartSettings() {
  const prefs = useChartPrefs();
  return (
    <>
      <Field
        title="그래프 모양"
        hint="복습한 단어 · 단어 추가를 막대나 꺾은선으로 보여 줘요"
      >
        <Choices
          options={CHART_STYLES}
          value={prefs.style}
          onChange={(style) => setChartPrefs({ style })}
        />
      </Field>
      <Field title="기간" hint="그래프가 보여 주는 날 수예요">
        <Choices
          options={PERIOD_OPTIONS}
          value={prefs.days}
          onChange={(days) => setChartPrefs({ days })}
        />
      </Field>
      <Field
        title="가장 많았던 날"
        hint="기간 안에서 가장 많았던 날을 점선과 ‘MAX’ 이름표로 보여 줘요"
      >
        <Choices
          options={PEAK_OPTIONS}
          value={prefs.showPeak ? "on" : "off"}
          onChange={(value) => setChartPrefs({ showPeak: value === "on" })}
        />
      </Field>
      <Field
        title="MAX 색"
        hint="가장 많았던 날의 점 · 점선 · 이름표 색이에요. 위에서 ‘표시’를 켜야 보여요"
      >
        <MaxColorPicker />
      </Field>
    </>
  );
}

const THEMES: { value: Theme; label: string }[] = [
  { value: "system", label: "시스템" },
  { value: "light", label: "라이트" },
  { value: "dark", label: "다크" },
];

/**
 * 화면 테마. 스킨처럼 이 브라우저에만 남고 누르는 즉시 바뀐다.
 * 기본은 다크. 시스템을 고르면 폰 · 컴퓨터가 다크일 때만 다크다.
 */
function ThemePicker() {
  // 초기값으로 읽는다 — 이펙트에서 읽으면 시스템이 한 프레임 보인다.
  const [theme, setTheme] = useState(loadTheme);
  const app = useAppMode();

  if (app) {
    return (
      <Segmented
        options={THEMES}
        value={theme}
        onChange={(value) => {
          setTheme(value);
          saveTheme(value);
        }}
      />
    );
  }

  return (
    <div className="flex gap-2">
      {THEMES.map((option) => {
        const on = theme === option.value;
        return (
          <SubtleButton
            key={option.value}
            aria-pressed={on}
            onClick={() => {
              setTheme(option.value);
              saveTheme(option.value);
            }}
            className={cn(
              "px-3.5 py-1.5 text-xs",
              on && "border-ink bg-ink text-cream hover:text-cream",
            )}
          >
            {option.label}
          </SubtleButton>
        );
      })}
    </div>
  );
}

/**
 * 브라우저 설정 묶음의 머리글 · 칸. 냐키 스킨은 둥근 글씨 머리글 아래 둥근 카드,
 * 미니멀은 작은 회색 대문자 머리글 아래 가는 줄만(상자 없이 노트처럼).
 */
const SECTION_LABEL = {
  nyaki: "mb-3 font-display text-[19px] text-ink",
  minimal: "mb-1 text-[11px] font-medium uppercase tracking-wider text-ink/35",
} as const;
const SECTION_BOX = {
  nyaki:
    "divide-y divide-ink/[0.07] rounded-2xl border border-ink/10 bg-card px-5",
  minimal: "divide-y divide-taupe/25",
} as const;

/**
 * 설정 묶음 — 머리글 아래 줄들. 앱은 작은 회색 머리글 아래 둥근 카드 하나에 담는다.
 */
function Group({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  const app = useAppMode();
  const skin = useSiteSkin();
  return (
    <div className={className}>
      <p
        className={app ? "mb-2 px-1 text-xs text-ink/50" : SECTION_LABEL[skin]}
      >
        {label}
      </p>
      <div
        className={
          app
            ? "divide-y divide-ink/[0.07] rounded-3xl border border-ink/10 bg-card px-4"
            : SECTION_BOX[skin]
        }
      >
        {children}
      </div>
    </div>
  );
}

/** 설정 한 덩어리 — 제목·한 줄 설명 위, 입력 아래. */
function Field({
  title,
  hint,
  inline = false,
  children,
}: {
  title: string;
  hint: string;
  /** 앱에서 입력을 오른쪽에 둔다(스위치처럼 작은 것). */
  inline?: boolean;
  children: React.ReactNode;
}) {
  const app = useAppMode();
  // 미니멀 스킨은 글씨를 한 단계 작게.
  const minimal = useSiteSkin() === "minimal";
  if (app && inline)
    return <Row label={title} value={hint} action={children} />;
  return (
    <div className={app ? "py-4" : "py-5"}>
      <p
        className={
          minimal
            ? "text-sm font-medium text-ink"
            : "text-[15px] font-medium text-ink"
        }
      >
        {title}
      </p>
      <p
        className={
          minimal
            ? "mt-0.5 text-xs text-umber/45"
            : "mt-0.5 text-[13px] text-ink/50"
        }
      >
        {hint}
      </p>
      <div className="mt-3.5">{children}</div>
    </div>
  );
}

/**
 * 하루 한도 — 안키의 "새 카드/일", "최대 복습량/일"에 해당한다.
 *
 * 값은 서버가 들고 있다. 이 숫자가 곧 출제량을 정하기 때문에 기기마다 다르면
 * 안 된다. 입력은 문자열로 들고 있다가 저장할 때만 숫자로 바꾼다 — 지우는
 * 도중(빈 문자열)에 0으로 튀는 걸 막는다.
 */
function DailyLimits({
  onProgress,
}: {
  /** 받은 진행도를 위로 올린다 — 같은 응답으로 재화 잔액도 보여준다. */
  onProgress: (value: Progress) => void;
}) {
  const { getToken } = useAuth();
  const [progress, setProgress] = useState<Progress>();
  const [newText, setNewText] = useState("");
  const [reviewText, setReviewText] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string>();
  const app = useAppMode();

  const load = useCallback(async () => {
    const token = await getToken();
    if (!token) return;
    const value = await fetchProgress(token);
    setProgress(value);
    onProgress(value);
    apply(value);
  }, [getToken, onProgress]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await load();
      } catch {
        if (!cancelled) setMessage("설정을 불러오지 못했어요.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  function apply(value: Progress) {
    setNewText(String(value.dailyNewLimit));
    setReviewText(String(value.dailyReviewLimit));
  }

  const dirty =
    progress !== undefined &&
    (newText !== String(progress.dailyNewLimit) ||
      reviewText !== String(progress.dailyReviewLimit));

  async function save() {
    if (!progress || saving) return;
    setSaving(true);
    setMessage(undefined);
    try {
      const token = await getToken();
      if (!token) throw new Error("로그인이 필요합니다.");

      const clamp = (text: string, fallback: number) => {
        const n = Number.parseInt(text, 10);
        return Number.isNaN(n) ? fallback : Math.min(Math.max(n, 0), 9999);
      };

      const saved = await updateSettings(token, {
        dailyNewLimit: clamp(newText, progress.dailyNewLimit),
        dailyReviewLimit: clamp(reviewText, progress.dailyReviewLimit),
      });
      setProgress(saved);
      onProgress(saved);
      apply(saved);
      setMessage("저장했다냥");
    } catch (reason) {
      setMessage(
        reason instanceof Error ? reason.message : "저장하지 못했어요.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={app ? "flex flex-col gap-6" : "mb-12"}>
      <Group label="학습">
        <Row
          label="하루에 새로 배울 단어"
          value="단어장마다 따로 적용됩니다. 9999면 제한 없음"
          action={
            <TextInput
              type="number"
              inputMode="numeric"
              min={0}
              max={9999}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              aria-label="하루에 새로 배울 단어 수"
              className={cn(
                "w-24 text-right tabular-nums",
                app && "w-20 rounded-xl",
              )}
            />
          }
        />
        <Row
          label="하루 복습 상한"
          value="밀린 복습이 너무 많을 때만 줄이세요. 9999면 제한 없음"
          action={
            <TextInput
              type="number"
              inputMode="numeric"
              min={0}
              max={9999}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              aria-label="하루 복습 상한"
              className={cn(
                "w-24 text-right tabular-nums",
                app && "w-20 rounded-xl",
              )}
            />
          }
        />
      </Group>

      <Group label="복습 흐름" className={app ? undefined : "mt-8"}>
        <Field
          title="다음 복습 시각 표시"
          hint="채점 버튼 위에 즉시 · 10분처럼 띄웁니다"
          inline
        >
          <DelayHintToggle />
        </Field>
        <Field
          title="테스트 화면"
          hint="노트를 고르면 문제가 줄 노트 위에 나옵니다"
        >
          <SkinPicker />
        </Field>
      </Group>

      <div
        className={cn(
          "mt-4 flex items-center justify-end gap-3",
          app && "mt-0",
          // 앱 — 고친 게 없으면 저장 줄을 숨긴다. 남은 안내 문구는 보인다.
          app && !dirty && !message && "hidden",
        )}
      >
        {message ? <p className="text-xs text-umber/45">{message}</p> : null}
        <SubtleButton
          className={cn(
            "py-1.5 text-xs",
            app &&
              "rounded-full border-ink bg-ink px-5 py-2 text-cream hover:text-cream",
          )}
          disabled={!dirty || saving}
          onClick={() => void save()}
        >
          {saving ? "저장 중…" : "저장"}
        </SubtleButton>
      </div>
    </section>
  );
}

function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  /** 숫자 왼쪽에 붙는 24px 이미지. 앱 홈의 재화 표시와 같은 모양이다. */
  icon?: string;
}) {
  // 미니멀 스킨은 숫자를 본문 명조로 작게, 냐키 스킨은 제목 글씨로 크게.
  const minimal = useSiteSkin() === "minimal";
  return (
    <Card className="bg-card">
      {/* 이미지가 있으면 이름은 화면에서 감춘다 — 이미지가 곧 이름이다. 자리는
          남겨 옆 카드들과 숫자 높이를 맞추고, 화면 읽기에는 숫자 앞에서 읽힌다. */}
      <p
        className={cn(
          minimal ? "text-xs text-umber/45" : "text-[13px] text-ink/55",
          icon && "invisible",
        )}
        aria-hidden={icon ? true : undefined}
      >
        {label}
      </p>
      <p
        className={cn(
          "mt-1.5 flex items-center gap-1.5 tabular-nums text-ink",
          minimal
            ? "text-2xl font-semibold tracking-tight"
            : "font-display text-[28px] leading-tight",
        )}
      >
        {icon ? (
          <>
            <span className="sr-only">{label}</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={icon} alt="" width={24} height={24} className="size-6" />
          </>
        ) : null}
        {value}
      </p>
    </Card>
  );
}

/** "내일 오전 5시에 다시 받을 수 있어요". 화면 표시용이라 기기 시계를 쓴다 — 판정은 서버가 한다. */
function againLabel(nextResetAt: string, now: number): string {
  return `${resetLabel(nextResetAt, new Date(now))}에 다시 받을 수 있어요`;
}

/**
 * 출석 줄(앱 모드 마이페이지). 하루 한 번 AI 티켓(무료 1 · Pro 5 · Max 10장).
 * 브라우저 마이페이지는 출석 · Todo를 한 카드로 보여 준다(WebTodayTickets).
 *
 * "오늘"은 서버가 정한다(KST 오전 5시에 바뀐다). 화면은 서버가 준 다음 리셋 시각을
 * 보여 주고, 그 시각이 지나면 진행도를 다시 받아 버튼을 되살린다 —
 * 5시를 넘겨 켜 둔 화면이 "출석 완료"에 멈춰 있지 않게.
 */
function CheckIn({
  progress,
  onChange,
}: {
  progress: Progress;
  onChange: (value: Progress) => void;
}) {
  const { getToken } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [now, setNow] = useState(() => Date.now());
  const attendance = progress.attendance!;

  // 남은 시간 표시를 1분마다 갱신한다.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // 다음 리셋 시각이 지나면 서버에 다시 묻는다.
  useEffect(() => {
    const wait = new Date(attendance.nextResetAt).getTime() - Date.now();
    const timer = window.setTimeout(
      () => {
        void (async () => {
          const token = await getToken();
          if (!token) return;
          try {
            onChange(await fetchProgress(token));
          } catch {
            // 다음에 화면을 열 때 다시 받는다.
          }
        })();
      },
      // 자정 직후 서버와 몇 초 어긋날 수 있어 조금 늦게 묻는다.
      Math.max(wait, 0) + 2_000,
    );
    return () => window.clearTimeout(timer);
  }, [attendance.nextResetAt, getToken, onChange]);

  async function handleCheckIn() {
    if (pending || attendance.checkedInToday) return;
    setPending(true);
    setError(undefined);
    try {
      const token = await getToken();
      if (!token) throw new Error("로그인이 필요합니다.");
      const result = await checkIn(token);
      onChange({
        ...progress,
        tickets: result.tickets,
        attendance: result.attendance,
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "출석하지 못했어요.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="flex items-center gap-3 rounded-3xl border border-ink/10 bg-card px-4 py-3.5">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-full bg-ink/[0.06] text-ink"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
          <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
          <path d="m9 14.8 2 2 4-4" />
        </svg>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">
          {attendance.streak > 0
            ? `${attendance.streak}일 연속 출석`
            : "오늘 첫 출석"}
        </p>
        <p className="text-xs tabular-nums text-ink/45">
          {error
            ? error
            : attendance.checkedInToday
              ? againLabel(attendance.nextResetAt, now)
              : `하루 한 번, 누르면 티켓 ${attendance.reward}장`}
        </p>
      </div>
      <button
        type="button"
        disabled={attendance.checkedInToday || pending}
        onClick={() => void handleCheckIn()}
        className={cn(
          "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition",
          attendance.checkedInToday
            ? "border border-ink/15 text-ink/40"
            : "bg-ink text-cream hover:bg-ink/85 disabled:opacity-60",
        )}
      >
        {attendance.checkedInToday
          ? "완료"
          : pending
            ? "출석 중…"
            : `${attendance.reward}장 받기`}
      </button>
    </section>
  );
}

function Row({
  label,
  value,
  action,
}: {
  label: string;
  value: string;
  action?: React.ReactNode;
}) {
  // 미니멀 스킨은 글씨를 한 단계 작게.
  const minimal = useSiteSkin() === "minimal";
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <p className={minimal ? "text-sm text-ink" : "text-[15px] text-ink"}>
          {label}
        </p>
        <p
          className={cn(
            "mt-0.5 truncate",
            minimal ? "text-xs text-umber/45" : "text-[13px] text-ink/50",
          )}
        >
          {value}
        </p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** 앱의 프로필 카드 — 사진 · 이름, 아래 칸에 숫자 셋. 냐키가 오른쪽 위에서 내다본다. */
function ProfileCard({
  name,
  email,
  photo,
  books,
  words,
  streak,
}: {
  name: string;
  email: string;
  photo?: string;
  books: number;
  words: number;
  /** 연속 출석. 아직 모르면 undefined */
  streak?: number;
}) {
  const nyaki = useNyakiImage();
  const stats = [
    { label: "단어장", value: books },
    { label: "모은 단어", value: words },
    { label: "연속 출석", value: streak, unit: "일" },
  ];
  return (
    <section className="card-lift relative overflow-hidden rounded-3xl border border-ink/10 bg-card p-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={nyaki("normal")}
        alt=""
        width={900}
        height={1206}
        className="pointer-events-none absolute -right-1 -top-1 w-[30%] max-w-[118px]"
      />
      <div className="relative flex items-center gap-3 pr-[30%] pt-1">
        <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-cream text-lg font-semibold text-ink/40 ring-2 ring-cream">
          {photo ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={photo} alt="" className="size-full object-cover" />
          ) : (
            name.charAt(0).toUpperCase()
          )}
        </div>
        <div className="min-w-0">
          <p className="truncate font-display text-[21px] leading-snug text-ink">
            {name}
          </p>
          <p className="mt-0.5 truncate text-xs text-ink/50">{email}</p>
        </div>
      </div>
      <dl className="relative mt-5 grid grid-cols-3 divide-x divide-ink/10 rounded-2xl bg-cream py-3 text-center">
        {stats.map((stat) => (
          <div key={stat.label}>
            <dt className="text-[11px] text-ink/45">{stat.label}</dt>
            <dd className="mt-0.5 font-display text-[22px] leading-tight tabular-nums text-ink">
              {stat.value ?? "–"}
              {stat.value !== undefined && stat.unit ? (
                <span className="ml-0.5 font-sans text-xs font-medium text-ink/60">
                  {stat.unit}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** 앱의 계정 줄 — 줄 전체가 버튼이고 오른쪽에 꺾쇠. */
function MenuRow({
  label,
  hint,
  danger = false,
  onClick,
}: {
  label: string;
  hint?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-4 py-3.5 text-left"
    >
      <span className="min-w-0">
        <span
          className={cn("block text-sm", danger ? "text-red-600" : "text-ink")}
        >
          {label}
        </span>
        {hint ? (
          <span className="mt-0.5 block text-xs text-umber/45">{hint}</span>
        ) : null}
      </span>
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className="size-4 shrink-0 text-ink/30"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 5l7 7-7 7" />
      </svg>
    </button>
  );
}

/**
 * 오늘의 티켓(출석 · Todo · 남은 티켓) — 브라우저 마이페이지에만. 첫 화면에서 옮겨 왔다.
 * 자료(useToday)는 이 칸이 그려질 때만 받는다 — 할 일을 다 해 조용히 들어간 티켓의 움직임은
 * 계정에 한 번뿐이라, 보여 주지 않는 화면(앱 모드)이 먼저 가져가면 안 된다.
 * 남은 티켓이 바뀌면 위 'AI 티켓' 숫자도 맞춘다.
 */
function WebTodayTickets({
  skin,
  onTicketsLeft,
}: {
  skin: "nyaki" | "minimal";
  onTicketsLeft: (left: number) => void;
}) {
  const { daily } = useToday(0);
  const left = daily?.tickets.left;
  useEffect(() => {
    if (left !== undefined) onTicketsLeft(left);
  }, [left, onTicketsLeft]);
  return daily ? <TodayTickets data={daily} skin={skin} /> : null;
}

export default function MyPage() {
  const router = useRouter();
  const { user, signOutUser } = useAuth();
  const { wordBooks } = useVocab();
  // 아래 하루 한도 칸이 받아온 진행도. 재화 잔액을 같이 보여준다.
  const [progress, setProgress] = useState<Progress>();
  // 오늘의 티켓에서 출석 · 쓰다듬기로 바뀐 남은 티켓(브라우저 화면)
  const [ticketsLeft, setTicketsLeft] = useState<number | null>(null);

  const wordCount = wordBooks.reduce(
    (sum, book) => sum + bookMeta(book).count,
    0,
  );
  const appMode = useAppMode();
  // 브라우저 화면의 머리글 · 칸 모양(SECTION_LABEL · SECTION_BOX)과 이름 글씨를 스킨에 맞춘다.
  const skin = useSiteSkin();

  if (appMode) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-5 pb-10 pt-5 break-keep">
        <ProfileCard
          name={user?.displayName ?? "이름 없음"}
          email={user?.email ?? "—"}
          photo={user?.photoURL ?? undefined}
          books={wordBooks.length}
          words={wordCount}
          streak={progress?.attendance?.streak}
        />
        {progress?.attendance ? (
          <CheckIn progress={progress} onChange={setProgress} />
        ) : null}
        <DailyLimits onProgress={setProgress} />
        <Group label="화면">
          <Field title="테마" hint="시스템을 고르면 폰 설정을 따라갑니다">
            <ThemePicker />
          </Field>
          <Field
            title="화면 스킨"
            hint="미니멀은 명조와 가는 선으로 노트처럼, 냐키는 둥근 카드와 둥근 글씨로"
          >
            <SiteSkinPicker />
          </Field>
          <MenuRow
            label="상점"
            hint="냐키 옷 바꾸기"
            onClick={() => router.push("/shop")}
          />
        </Group>
        <Group label="계정">
          <MenuRow label="로그아웃" onClick={() => void signOutUser()} />
          <MenuRow
            label="회원 탈퇴"
            hint="모든 단어장이 삭제됩니다"
            danger
            onClick={() => router.push("/my/withdraw")}
          />
        </Group>
        {/* 앱에는 푸터가 없다 — 약관 · 방침으로 가는 길을 여기 둔다. */}
        <nav className="flex justify-center gap-4 pt-2 text-xs text-ink/40">
          <Link href="/terms" className="transition hover:text-ink">
            이용약관
          </Link>
          <Link href="/privacy" className="transition hover:text-ink">
            개인정보처리방침
          </Link>
          <a
            href="https://blog.naver.com/doidev"
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:text-ink"
          >
            블로그
          </a>
        </nav>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-8 py-14 lg:px-12">
      <PageHeader title="마이페이지" />

      <div className="mb-10 flex items-center gap-4">
        <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-subtle text-lg font-semibold text-ink/40">
          {user?.photoURL ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={user.photoURL}
              alt=""
              className="size-full object-cover"
            />
          ) : (
            (user?.displayName ?? user?.email ?? "?").charAt(0).toUpperCase()
          )}
        </div>
        <div className="min-w-0">
          <p
            className={
              skin === "minimal"
                ? "truncate text-sm font-medium text-ink"
                : "truncate font-display text-[21px] leading-snug text-ink"
            }
          >
            {user?.displayName ?? "이름 없음"}
          </p>
          <p
            className={
              skin === "minimal"
                ? "mt-0.5 truncate text-xs text-umber/45"
                : "mt-0.5 truncate text-[13px] text-ink/50"
            }
          >
            {user?.email ?? "—"}
          </p>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-4">
        <Stat label="단어장" value={`${wordBooks.length}`} />
        <Stat label="모은 단어" value={`${wordCount}`} />
        <Stat
          label="AI 티켓"
          value={
            ticketsLeft !== null
              ? `${ticketsLeft}`
              : progress?.tickets
                ? `${progress.tickets.left}`
                : "–"
          }
        />
      </div>

      <div className="mb-12">
        <WebTodayTickets skin={skin} onTicketsLeft={setTicketsLeft} />
      </div>

      <DailyLimits onProgress={setProgress} />

      <section className="mb-12">
        <p className={SECTION_LABEL[skin]}>화면</p>
        <div className={SECTION_BOX[skin]}>
          <Field
            title="테마"
            hint="시스템을 고르면 폰 · 컴퓨터 설정을 따라갑니다"
          >
            <ThemePicker />
          </Field>
          <Field
            title="화면 스킨"
            hint="미니멀은 명조와 가는 선으로 노트처럼, 냐키는 둥근 카드와 둥근 글씨로"
          >
            <SiteSkinPicker />
          </Field>
          <Field
            title="티켓 효과"
            hint="티켓을 쓸 때는 찢어지고, 받을 때는 가운데에서 날아와요. 끄면 남은 장수만 바뀌어요"
            inline
          >
            <TicketBurstToggle />
          </Field>
        </div>
      </section>

      <section id="graph" className="mb-12 scroll-mt-24">
        <p className={SECTION_LABEL[skin]}>대시보드 그래프</p>
        <div className={SECTION_BOX[skin]}>
          <ChartSettings />
        </div>
      </section>

      <section>
        <p className={SECTION_LABEL[skin]}>계정</p>
        <div className={SECTION_BOX[skin]}>
          <Row
            label="로그아웃"
            value="이 기기에서 로그아웃합니다"
            action={
              <SubtleButton
                className="py-1.5 text-xs"
                onClick={() => void signOutUser()}
              >
                로그아웃
              </SubtleButton>
            }
          />
          <Row
            label="회원 탈퇴"
            value="모든 단어장이 삭제됩니다"
            action={
              <SubtleButton
                className="py-1.5 text-xs"
                onClick={() => router.push("/my/withdraw")}
              >
                탈퇴
              </SubtleButton>
            }
          />
        </div>
      </section>
    </main>
  );
}
