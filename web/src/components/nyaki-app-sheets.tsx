"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { useAuth } from "@/components/auth-provider";
import { setSiteSkin, SITE_SKINS, useSiteSkin } from "@/lib/site-skin";
import { loadTheme, saveTheme, type Theme } from "@/lib/theme";

/**
 * 휴대폰 냐키(/app)의 시트 — 맥 냐키처럼 채팅을 덮는 화면(단어장에 추가 · 기록 · 설정).
 * 머리말 왼쪽 ‹(또는 휴대폰 뒤로 가기 · Esc)로 닫으면 보던 채팅이 그대로 있다.
 * site면 안에 넣는 웹 화면(단어 추가 폼 · 대시보드)이 웹과 같아 보이게 사이트 바탕 · 글꼴을 쓴다.
 */
export function AppSheet({
  title,
  site = false,
  onClose,
  children,
}: {
  title: string;
  site?: boolean;
  onClose: () => void;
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
        <span aria-hidden />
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

/** 기록 모두 지우기는 한 번 더 눌러야 — 3초 안에. */
const ARM_MS = 3000;

/**
 * 설정 시트 — 화면(스킨 · 밝기, 이 기기에만 남는다), 기록(맥과 같이 보는 채팅 기록 지우기),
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
  const { user, signOutUser } = useAuth();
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
            onClick={() => void signOutUser()}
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
