"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { useAuth } from "@/components/auth-provider";
import {
  deletePushSubscription,
  getPushKey,
  getPushSubscription,
  savePushSubscription,
  type PushMode,
} from "@/lib/api-client";
import {
  clampReviewSize,
  REVIEW_SIZE_MAX,
  REVIEW_SIZE_MIN,
  REVIEW_SIZE_PICKS,
  saveReviewPrefs,
  useReviewPrefs,
} from "@/lib/phone-review";
import {
  cleanTimes,
  currentSubscription,
  DEFAULT_TIMES,
  everyLabel,
  MAX_TIMES,
  newTime,
  PushDenied,
  pushBlocked,
  pushSupport,
  subscribePush,
  subscriptionParts,
  timeLabel,
} from "@/lib/push";
import { setSiteSkin, SITE_SKINS, useSiteSkin } from "@/lib/site-skin";
import { loadTheme, saveTheme, type Theme } from "@/lib/theme";

/**
 * 휴대폰 냐키(/app)의 시트 — 맥 냐키처럼 채팅을 덮는 화면(단어장에 추가 · 기록 · 설정).
 * 머리말 왼쪽 ‹(또는 휴대폰 뒤로 가기 · Esc)로 닫으면 보던 채팅이 그대로 있다.
 * site면 안에 넣는 웹 화면(단어 추가 폼)이 웹과 같아 보이게 사이트 바탕 · 글꼴을 쓴다.
 */
export function AppSheet({
  title,
  site = false,
  onClose,
  action,
  children,
}: {
  title: string;
  site?: boolean;
  onClose: () => void;
  /** 머리말 오른쪽 단추(단어장의 + 새로 만들기 등). 없으면 비워 둔다. */
  action?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <section
      className={site ? "nyk-sheet site" : "nyk-sheet"}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <header className="nyk-sheet-head">
        <button
          type="button"
          className="nyk-round"
          aria-label="채팅으로 돌아가기"
          title="닫기"
          onClick={onClose}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M14.5 5.5 8 12l6.5 6.5" />
          </svg>
        </button>
        <h2 className="nyk-sheet-title">{title}</h2>
        {action ?? <span aria-hidden />}
      </header>
      <div className="nyk-sheet-body">{children}</div>
    </section>
  );
}

const THEMES: readonly { value: Theme; label: string }[] = [
  { value: "system", label: "시스템" },
  { value: "light", label: "라이트" },
  { value: "dark", label: "다크" },
];

/** 같은 줄에 고르기 단추 — 맥 설정의 칸 단추처럼. */
function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="nyk-choice" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={value === option.value ? "on" : undefined}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="nyk-group">
      <h3 className="nyk-group-title">{title}</h3>
      <div className="nyk-group-card">{children}</div>
    </section>
  );
}

/** 켜기 · 끄기 스위치 — 맥 설정의 스위치처럼. */
function Switch({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="nyk-switch"
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span aria-hidden />
    </button>
  );
}

/** 한 번에 볼 카드 — 5 · 10 · 20장, 그 밖의 수는 [직접]에서 적는다. */
const SIZE_OPTIONS = [
  ...REVIEW_SIZE_PICKS.map((size) => ({
    value: String(size),
    label: `${size}장`,
  })),
  { value: "direct", label: "직접" },
] as const;

/** 복습 — 한 번에 볼 카드 · 랜덤 섞기 · 예문 먼저 보기 · 사진을 카드 배경으로(맥 냐키 설정과 같다, 이 기기에 남는다). */
function ReviewOptions() {
  const prefs = useReviewPrefs();
  const picked = (REVIEW_SIZE_PICKS as readonly number[]).includes(prefs.size);
  // [직접]을 눌렀는지 — 5 · 10 · 20이 아닌 수면 처음부터 칸이 열려 있다.
  const [direct, setDirect] = useState(!picked);
  const showField = direct || !picked;
  // 적는 동안은 칸 글자만 — 칸을 벗어나거나 Enter를 누르면 1~200 안의 정수로 맞춰 남긴다.
  const [draft, setDraft] = useState<string | null>(null);

  function commitSize() {
    if (draft === null) return;
    const size = clampReviewSize(draft) ?? prefs.size;
    setDraft(null);
    if (size !== prefs.size) saveReviewPrefs({ size });
  }

  function choose(value: string) {
    if (value === "direct") {
      setDirect(true);
      return;
    }
    setDirect(false);
    setDraft(null);
    const size = Number(value);
    if (size !== prefs.size) saveReviewPrefs({ size });
  }

  return (
    <>
      <div className="nyk-setting">
        <span className="nyk-setting-label">한 번에 볼 카드</span>
        <Choice
          label="한 번에 볼 카드"
          options={SIZE_OPTIONS}
          value={showField ? "direct" : String(prefs.size)}
          onChange={choose}
        />
      </div>
      {showField ? (
        <div className="nyk-setting">
          <label className="nyk-setting-label" htmlFor="nyk-review-size">
            직접 적기
          </label>
          <span className="nyk-number">
            <input
              id="nyk-review-size"
              type="number"
              inputMode="numeric"
              min={REVIEW_SIZE_MIN}
              max={REVIEW_SIZE_MAX}
              value={draft ?? String(prefs.size)}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commitSize}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
            장
          </span>
        </div>
      ) : null}
      <p className="nyk-setting-help">
        5 · 10 · 20장 중에 고르거나 직접 적어 달라냥(200장까지). 다 보면 더
        하기로 이어서 볼 수 있다냥.
      </p>
      <div className="nyk-setting">
        <span className="nyk-setting-label">랜덤 섞기</span>
        <Switch
          label="랜덤 섞기"
          checked={prefs.shuffle}
          onChange={(shuffle) => saveReviewPrefs({ shuffle })}
        />
      </div>
      <p className="nyk-setting-help">
        오늘 복습할 단어 중에서 무작위로 고른다냥. 끄면 오래 밀린 순서대로
        나온다냥.
      </p>
      <div className="nyk-setting">
        <span className="nyk-setting-label">예문 먼저 보기</span>
        <Switch
          label="예문 먼저 보기"
          checked={prefs.exampleFront}
          onChange={(exampleFront) => saveReviewPrefs({ exampleFront })}
        />
      </div>
      <p className="nyk-setting-help">
        카드 앞면에 예문을 같이 보여 주겠다냥. 예문 뜻은 뒤집으면 보인다냥.
      </p>
      <div className="nyk-setting">
        <span className="nyk-setting-label">사진을 카드 배경으로</span>
        <Switch
          label="사진을 카드 배경으로"
          checked={prefs.photoBg}
          onChange={(photoBg) => saveReviewPrefs({ photoBg })}
        />
      </div>
      <p className="nyk-setting-help">
        사진이 있는 카드는 사진을 카드 전체에 깐다냥. 끄면 뒤집었을 때 뜻 아래에
        작게 보인다냥.
      </p>
    </>
  );
}

const DEFAULT_EVERY = 180;
const MIN_EVERY = 5;
const MAX_EVERY = 1440;

const REMIND = {
  help: "복습할 단어가 있으면 정한 때에 알려 주겠다냥. 웹 테스트와 같은 단어다냥.",
  timesHelp:
    "매일 그 시각에 복습할 단어가 있으면 알려 주겠다냥. 4개까지 넣을 수 있다냥.",
  everyHelp: "분 단위로 적어 달라냥(5분~1440분).",
  quietHelp: "밤 11시부터 아침 8시까지는 조용히 있겠다냥.",
  install:
    "아이폰은 홈 화면에 설치한 냐키에서만 알림을 받을 수 있다냥. 사파리 공유 → 홈 화면에 추가로 설치하고 거기서 켜 달라냥.",
  unsupported: "이 브라우저는 알림을 받을 수 없다냥.",
  notReady: "아직 알림을 보낼 준비가 안 됐다냥. 조금만 기다려 달라냥.",
  loadFailed: "알림 설정을 못 불러왔다냥. 조금 있다가 다시 열어 달라냥.",
  denied:
    "알림이 막혀 있다냥. 휴대폰 설정에서 냐키(또는 브라우저) 알림을 허용해 달라냥.",
  failed: "알림 설정을 못 바꿨다냥. 조금 있다가 다시 해 달라냥.",
  range: "5분에서 1440분 사이로 적어 달라냥.",
} as const;

type ReminderView =
  | { state: "loading" | "install" | "unsupported" | "notReady" | "loadFailed" }
  | { state: "ready"; publicKey: string };

function firstView(): ReminderView {
  const support = pushSupport();
  return support === "ok" ? { state: "loading" } : { state: support };
}

/** 이 기기의 알림을 서버와 브라우저 둘 다에서 끈다. */
async function forgetDevice(getToken: () => Promise<string | null>) {
  const subscription = await currentSubscription();
  if (!subscription) return;
  const token = await getToken();
  if (token) await deletePushSubscription(token, subscription.endpoint);
  await subscription.unsubscribe();
}

/** 알리는 때 — 맥 냐키 설정과 같은 두 방식 */
const REMIND_MODES: readonly { value: PushMode; label: string }[] = [
  { value: "times", label: "정한 시각" },
  { value: "every", label: "간격마다" },
];

interface ReminderPlan {
  mode: PushMode;
  times: string[];
  every: number;
  quiet: boolean;
}

/**
 * 복습 알림(웹 푸시) — 맥 냐키 설정의 '복습 알림'과 같다: 켜기, 알리는 때(정한 시각 — 처음엔 오후 6시,
 * 4개까지 더한다 · 간격마다 — 분, 밤에는 쉬기).
 * 알림은 서버가 보낸다(api/app/push) — 냐키를 닫아 둬도 온다. 이 기기에만 해당하고, 시각은 이 기기 시간대다.
 */
function ReviewReminder() {
  const { getToken } = useAuth();
  const [view, setView] = useState<ReminderView>(firstView);
  const [enabled, setEnabled] = useState(false);
  const [plan, setPlan] = useState<ReminderPlan>({
    mode: "times",
    times: [...DEFAULT_TIMES],
    every: DEFAULT_EVERY,
    quiet: true,
  });
  const [draft, setDraft] = useState(String(DEFAULT_EVERY));
  // 시각 칸에 적는 중인 값 — 칸을 벗어나면 맞춰 저장한다(휠을 돌릴 때마다 보내지 않게).
  const [timeDrafts, setTimeDrafts] = useState<string[]>([...DEFAULT_TIMES]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  function show(next: ReminderPlan) {
    setPlan(next);
    setDraft(String(next.every));
    setTimeDrafts(next.times);
  }

  useEffect(() => {
    if (pushSupport() !== "ok") return;
    let alive = true;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("로그인이 필요해요.");
        const key = await getPushKey(token);
        if (!key.enabled) {
          if (alive) setView({ state: "notReady" });
          return;
        }
        const existing = await currentSubscription();
        const settings = existing
          ? await getPushSubscription(token, existing.endpoint)
          : null;
        if (!alive) return;
        if (settings?.enabled) {
          setEnabled(true);
          show({
            mode: settings.mode,
            times: settings.times,
            every: settings.everyMinutes,
            quiet: settings.quiet,
          });
        }
        setView({ state: "ready", publicKey: key.publicKey });
      } catch {
        if (alive) setView({ state: "loadFailed" });
      }
    })();
    return () => {
      alive = false;
    };
  }, [getToken]);

  async function save(
    next: ReminderPlan,
    subscription: PushSubscription | null,
  ) {
    const token = await getToken();
    if (!subscription || !token) throw new Error("알림을 다시 켜 주세요.");
    const saved = await savePushSubscription(token, {
      ...subscriptionParts(subscription),
      mode: next.mode,
      times: next.times,
      everyMinutes: next.every,
      quiet: next.quiet,
    });
    setEnabled(saved.enabled);
    show({
      mode: saved.mode,
      times: saved.times,
      every: saved.everyMinutes,
      quiet: saved.quiet,
    });
  }

  async function turnOn(publicKey: string) {
    setBusy(true);
    setNote(null);
    try {
      // 허락 창은 누른 그 순간에 — 이것부터 부른다
      const subscription = await subscribePush(publicKey);
      await save(plan, subscription);
    } catch (error) {
      setNote(error instanceof PushDenied ? REMIND.denied : REMIND.failed);
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setNote(null);
    try {
      await forgetDevice(getToken);
      setEnabled(false);
    } catch {
      setNote(REMIND.failed);
    } finally {
      setBusy(false);
    }
  }

  async function change(patch: Partial<ReminderPlan>) {
    const next = { ...plan, ...patch };
    setNote(null);
    show(next);
    if (!enabled) return;
    setBusy(true);
    try {
      await save(next, await currentSubscription());
    } catch {
      setNote(REMIND.failed);
    } finally {
      setBusy(false);
    }
  }

  function commitDraft() {
    const value = Math.round(Number(draft));
    if (
      !draft.trim() ||
      !Number.isFinite(value) ||
      value < MIN_EVERY ||
      value > MAX_EVERY
    ) {
      setDraft(String(plan.every));
      setNote(REMIND.range);
      return;
    }
    setDraft(String(value));
    if (value !== plan.every) void change({ every: value });
  }

  /** 시각 칸을 벗어나면 — 비웠으면 원래대로, 바뀌었으면 이른 순으로 맞춰 저장한다. */
  function commitTimes() {
    if (timeDrafts.some((value) => !value)) {
      setTimeDrafts(plan.times);
      return;
    }
    const next = cleanTimes(timeDrafts);
    if (next.join() === plan.times.join()) {
      setTimeDrafts(plan.times);
      return;
    }
    void change({ times: next });
  }

  if (view.state !== "ready") {
    const text = view.state === "loading" ? "불러오는 중…" : REMIND[view.state];
    return <p className="nyk-setting-help">{text}</p>;
  }

  const blocked = !enabled && pushBlocked();
  return (
    <>
      <div className="nyk-setting">
        <span className="nyk-setting-label">복습 알림</span>
        <Switch
          label="복습 알림"
          checked={enabled}
          disabled={busy}
          onChange={(on) => void (on ? turnOn(view.publicKey) : turnOff())}
        />
      </div>
      <p className={blocked ? "nyk-setting-help warn" : "nyk-setting-help"}>
        {blocked ? REMIND.denied : REMIND.help}
      </p>
      {enabled ? (
        <>
          <div className="nyk-setting">
            <span className="nyk-setting-label">알리는 때</span>
            <Choice
              label="알리는 때"
              options={REMIND_MODES}
              value={plan.mode}
              onChange={(mode) => {
                if (!busy && mode !== plan.mode) void change({ mode });
              }}
            />
          </div>
          {plan.mode === "times" ? (
            <>
              <div className="nyk-times" role="group" aria-label="알림 시각">
                {timeDrafts.map((value, index) => (
                  <span className="nyk-time" key={index}>
                    <input
                      type="time"
                      value={value}
                      disabled={busy}
                      aria-label={`알림 시각 ${index + 1}`}
                      onChange={(event) =>
                        setTimeDrafts((prev) =>
                          prev.map((old, at) =>
                            at === index ? event.target.value : old,
                          ),
                        )
                      }
                      onBlur={commitTimes}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") event.currentTarget.blur();
                      }}
                    />
                    {plan.times.length > 1 ? (
                      <button
                        type="button"
                        aria-label={`${timeLabel(plan.times[index] ?? value)} 빼기`}
                        disabled={busy}
                        onClick={() =>
                          void change({
                            times: plan.times.filter((_, at) => at !== index),
                          })
                        }
                      >
                        ×
                      </button>
                    ) : null}
                  </span>
                ))}
                {plan.times.length < MAX_TIMES ? (
                  <button
                    type="button"
                    className="nyk-time-add"
                    disabled={busy}
                    onClick={() =>
                      void change({
                        times: cleanTimes([...plan.times, newTime(plan.times)]),
                      })
                    }
                  >
                    + 시각 추가
                  </button>
                ) : null}
              </div>
              <p className="nyk-setting-help">{REMIND.timesHelp}</p>
            </>
          ) : (
            <>
              <div className="nyk-setting">
                <label className="nyk-setting-label" htmlFor="nyk-remind-every">
                  알림 간격
                </label>
                <span className="nyk-number">
                  <input
                    id="nyk-remind-every"
                    type="number"
                    inputMode="numeric"
                    min={MIN_EVERY}
                    max={MAX_EVERY}
                    value={draft}
                    disabled={busy}
                    onChange={(event) => setDraft(event.target.value)}
                    onBlur={commitDraft}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.currentTarget.blur();
                    }}
                  />
                  분
                </span>
              </div>
              <p className="nyk-setting-help">
                {REMIND.everyHelp} 지금은 {everyLabel(plan.every)}마다다냥.
              </p>
              <div className="nyk-setting">
                <span className="nyk-setting-label">밤에는 쉬기</span>
                <Switch
                  label="밤에는 쉬기"
                  checked={plan.quiet}
                  disabled={busy}
                  onChange={(on) => void change({ quiet: on })}
                />
              </div>
              <p className="nyk-setting-help">{REMIND.quietHelp}</p>
            </>
          )}
        </>
      ) : null}
      {note ? <p className="nyk-setting-help warn">{note}</p> : null}
    </>
  );
}

/** 로그아웃 전에 이 기기 알림을 끈다 — 기다리는 건 3초까지. */
const FORGET_MS = 3000;

/** 기록 모두 지우기는 한 번 더 눌러야 — 3초 안에. */
const ARM_MS = 3000;

/**
 * 설정 시트 — 화면(스킨 · 밝기, 이 기기에만 남는다), 복습(카드 수 · 랜덤 섞기 · 사진 배경, 이 기기),
 * 복습 알림(웹 푸시, 이 기기),
 * 기록(맥과 같이 보는 채팅 기록 지우기),
 * 계정(로그아웃), 그 밖의 설정은 마이페이지로. 말투는 냐키 냥체.
 */
export function SettingsSheet({
  onClose,
  onClear,
}: {
  onClose: () => void;
  /** 기록을 모두 지운다 — 됐으면 true */
  onClear: () => Promise<boolean>;
}) {
  const { user, signOutUser, getToken } = useAuth();
  const skin = useSiteSkin();
  // 처음 값으로 읽는다 — 이펙트에서 읽으면 시스템이 한 프레임 보인다(마이페이지와 같다).
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [armedAt, setArmedAt] = useState(0);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState(false);
  const armed = armedAt > 0;

  useEffect(() => {
    if (!armedAt) return;
    const timer = setTimeout(() => setArmedAt(0), ARM_MS);
    return () => clearTimeout(timer);
  }, [armedAt]);

  async function logout() {
    // 로그아웃한 기기에 그 계정의 복습 알림이 계속 오지 않게
    await Promise.race([
      forgetDevice(getToken).catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, FORGET_MS)),
    ]);
    await signOutUser();
  }

  async function clear() {
    if (!armed) {
      setArmedAt(Date.now());
      setClearError(false);
      return;
    }
    setArmedAt(0);
    setClearing(true);
    const ok = await onClear();
    setClearing(false);
    if (ok) onClose();
    else setClearError(true);
  }

  return (
    <AppSheet title="설정" onClose={onClose}>
      <div className="nyk-settings">
        <Group title="화면">
          <div className="nyk-setting">
            <span className="nyk-setting-label">스킨</span>
            <Choice
              label="스킨"
              options={SITE_SKINS}
              value={skin}
              onChange={(value) => setSiteSkin(value)}
            />
          </div>
          <div className="nyk-setting">
            <span className="nyk-setting-label">밝기</span>
            <Choice
              label="밝기"
              options={THEMES}
              value={theme}
              onChange={(value) => {
                setTheme(value);
                saveTheme(value);
              }}
            />
          </div>
          <p className="nyk-setting-help">
            이 기기에만 남는다냥. 시스템은 휴대폰의 라이트 · 다크 설정을
            따라간다냥.
          </p>
        </Group>

        <Group title="복습">
          <ReviewOptions />
        </Group>

        <Group title="복습 알림">
          <ReviewReminder />
        </Group>

        <Group title="기록">
          <p className={armed ? "nyk-setting-help warn" : "nyk-setting-help"}>
            {armed
              ? "한 번 더 누르면 기록을 다 지운다냥. 맥 냐키에서도 사라진다냥."
              : "채팅 기록은 냐키 계정에 남는다냥. 맥 냐키에서도 보인다냥. 최근 200줄까지다냥."}
          </p>
          {clearError ? (
            <p className="nyk-setting-help warn">
              기록을 못 지웠다냥. 조금 있다가 다시 해 달라냥.
            </p>
          ) : null}
          <button
            type="button"
            className={armed ? "nyk-setting-button warn" : "nyk-setting-button"}
            disabled={clearing}
            onClick={() => void clear()}
          >
            {clearing ? "지우는 중…" : "기록 모두 지우기"}
          </button>
        </Group>

        <Group title="계정">
          <p className="nyk-setting-help">
            {user?.email ?? "웹 냐키 계정"}으로 로그인돼 있다냥.
          </p>
          <button
            type="button"
            className="nyk-setting-button"
            onClick={() => void logout()}
          >
            로그아웃
          </button>
        </Group>

        <Group title="더 보기">
          <nav className="nyk-links" aria-label="웹 화면">
            <Link href="/word-books">단어장</Link>
            <Link href="/my">마이페이지 · 모든 설정</Link>
            <Link href="/pricing">요금제</Link>
          </nav>
        </Group>
      </div>
    </AppSheet>
  );
}
