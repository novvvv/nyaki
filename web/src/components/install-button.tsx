"use client";

import { useState } from "react";

import { promptInstall, useInstallState } from "@/lib/pwa";
import { cn } from "@/lib/utils";

/**
 * "앱 다운로드" — 이 사이트를 홈 화면 · 컴퓨터에 앱으로 설치한다.
 * 브라우저가 설치 창을 줄 수 있으면 바로 띄우고, 아니면 방법을 알려 준다.
 * 이미 앱으로 열었다면 그리지 않는다.
 */
export function InstallButton({ className }: { className?: string }) {
  const state = useInstallState();
  const [hint, setHint] = useState<string>();

  if (state === "installed" || state === "unknown") return null;

  async function handleClick() {
    if (await promptInstall()) {
      setHint(undefined);
      return;
    }
    setHint(
      state === "ios"
        ? "Safari 아래쪽 공유 버튼 → ‘홈 화면에 추가’를 눌러 주세요."
        : "브라우저 주소창의 설치 아이콘이나 메뉴(⋮) → ‘앱 설치’를 눌러 주세요.",
    );
  }

  return (
    <div
      className={cn("flex flex-col items-center gap-2 text-center", className)}
    >
      <button
        type="button"
        onClick={() => void handleClick()}
        className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[15px] font-medium text-cream transition-[background-color,transform] hover:bg-ink/85 active:scale-[0.98]"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-4"
        >
          <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" />
        </svg>
        앱 다운로드
      </button>
      {hint ? (
        <p className="max-w-[280px] text-[13px] leading-relaxed text-ink/55">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
