"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { useAuth } from "@/components/auth-provider";
import { delay, Reveal } from "@/components/land-motion";
import {
  CheckMark,
  FactList,
  MkButton,
  SectionHead,
  SoonBadge,
  START_HREF,
} from "@/components/marketing";
import { isIOS, promptInstall, useInstallState } from "@/lib/pwa";
import { cn } from "@/lib/utils";

/**
 * 앱 다운로드(/download) — 냐키 웹을 홈 화면 · 컴퓨터에 앱으로 설치하는 법.
 * 따로 만든 앱이 아니라 이 사이트를 설치한다(manifest는 lib/skin-icons.ts).
 *
 * 브라우저가 설치 창을 줄 수 있으면 "앱 설치하기"가 바로 띄우고, 아니면 지금 쓰는 기기의
 * 설치 방법 칸으로 내려가 잠깐 테두리를 칠한다. 기기 판별은 화면이 뜬 뒤에만 한다.
 * 그림은 앱 모드로 찍은 실제 화면이다(public/screens/app-*.webp).
 */

type Platform = "ios" | "android" | "desktop" | "mac-safari";

const GUIDES: {
  id: Platform;
  device: string;
  browser: string;
  steps: ReactNode[];
  note?: string;
}[] = [
  {
    id: "ios",
    device: "아이폰 · 아이패드",
    browser: "Safari",
    steps: [
      "Safari에서 nyaki.kr을 열어요.",
      <>
        아래쪽 <ShareIcon /> 공유 단추를 눌러요.
      </>,
      "‘홈 화면에 추가’를 누르고 ‘추가’를 눌러요.",
    ],
  },
  {
    id: "android",
    device: "안드로이드",
    browser: "Chrome",
    steps: [
      "Chrome에서 nyaki.kr을 열어요.",
      "오른쪽 위 ⋮ 메뉴를 눌러요.",
      "‘앱 설치’나 ‘홈 화면에 추가’를 눌러요.",
    ],
  },
  {
    id: "desktop",
    device: "윈도우 · 맥",
    browser: "Chrome · Edge",
    steps: [
      "Chrome이나 Edge에서 nyaki.kr을 열어요.",
      "주소창 오른쪽의 설치 아이콘을 눌러요.",
      "‘설치’를 누르면 앱 목록에 냐키가 생겨요.",
    ],
  },
  {
    id: "mac-safari",
    device: "맥",
    browser: "Safari",
    steps: [
      "Safari에서 nyaki.kr을 열어요.",
      "메뉴 막대의 파일 → ‘Dock에 추가’를 눌러요.",
      "‘추가’를 누르면 Dock에 냐키가 생겨요.",
    ],
    note: "macOS 14 이상",
  },
];

const FACTS: string[] = [
  "앱과 웹은 같은 계정이에요. 어디서 담아도 같은 단어장이 보여요.",
  "새 버전은 저절로 받아져요. 따로 업데이트할 필요가 없어요.",
  "앱으로 열면 아래에 오늘 · 단어장 · 테스트 · 통계 · 마이 탭이 생겨요.",
  "지우려면 아이콘을 길게 눌러 삭제하세요. 단어장은 계정에 그대로 남아요.",
];

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (isIOS()) return "ios";
  if (/android/i.test(ua)) return "android";
  const safari =
    /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox/.test(ua);
  if (/Macintosh/.test(ua) && safari) return "mac-safari";
  return "desktop";
}

// 기기는 페이지를 보는 동안 바뀌지 않는다 — 구독할 일이 없다.
const noSubscribe = () => () => {};

function usePlatform(): Platform | null {
  return useSyncExternalStore(noSubscribe, detectPlatform, () => null);
}

export function DownloadView() {
  const { user } = useAuth();
  const platform = usePlatform();
  const state = useInstallState();
  const [flash, setFlash] = useState<Platform | null>(null);

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 1800);
    return () => window.clearTimeout(timer);
  }, [flash]);

  async function install() {
    if (await promptInstall()) return;
    const target = platform ?? "desktop";
    document
      .getElementById(`guide-${target}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    setFlash(target);
  }

  return (
    <main className="mx-auto w-full max-w-6xl break-keep px-5 pb-28 pt-14 sm:px-6 sm:pt-20 app:pb-16 app:pt-8">
      <header className="grid items-center gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
        <div className="text-center lg:text-left">
          <p
            className="land-rise text-[15px] font-medium text-[var(--mk-sub)]"
            style={delay(0)}
          >
            앱 다운로드
          </p>
          <h1
            className="mk-title land-rise mt-3 text-balance text-[40px] leading-[1.15] sm:text-[56px]"
            style={delay(80)}
          >
            홈 화면에서
            <br />
            바로 여는 냐키
          </h1>
          <p
            className="land-rise mx-auto mt-5 max-w-md text-pretty text-[17px] leading-[1.7] text-[var(--mk-sub)] sm:text-[19px] lg:mx-0"
            style={delay(160)}
          >
            앱 스토어를 거치지 않고 이 사이트를 그대로 설치해요. 폰은 홈 화면에,
            컴퓨터는 앱 목록에 냐키가 생겨요.
          </p>
          <div
            className="land-rise mt-9 flex flex-wrap items-center justify-center gap-3 lg:justify-start"
            style={delay(240)}
          >
            {state === "installed" ? (
              <p className="inline-flex h-[52px] items-center gap-2 rounded-full bg-[var(--mk-chip)] px-6 text-[16px] text-[var(--mk-ink)]">
                <CheckMark className="mt-0" />
                이미 앱으로 쓰고 있어요
              </p>
            ) : (
              <button
                type="button"
                onClick={() => void install()}
                className="inline-flex h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[var(--mk-ink)] px-7 text-[16px] font-medium text-[var(--mk-bg)] transition-[background-color,transform] duration-200 hover:bg-[var(--mk-ink-hover)] active:scale-[0.98]"
              >
                <DownloadIcon />앱 설치하기
              </button>
            )}
            <MkButton
              href={user ? "/dashboard" : START_HREF}
              size="lg"
              variant="ghost"
            >
              웹에서 바로 쓰기
            </MkButton>
          </div>
          <p
            className="land-rise mt-4 text-[13px] text-[var(--mk-faint)]"
            style={delay(300)}
          >
            무료 · 아이폰 · 안드로이드 · 윈도우 · 맥
          </p>
        </div>

        <div
          className="land-rise mx-auto flex w-full max-w-[460px] items-start justify-center gap-4 sm:gap-6"
          style={delay(380)}
        >
          <Phone
            src="/screens/app-today.webp"
            alt="앱으로 연 냐키의 오늘 화면. 이번 주 기록과 오늘 복습할 카드 11장"
          />
          <Phone
            src="/screens/app-review.webp"
            alt="앱으로 연 냐키의 테스트 화면. 단어 카드 아래에 모름 · 외움 단추"
            className="mt-12 sm:mt-16"
          />
        </div>
      </header>

      <section aria-labelledby="guide-title" className="pt-28 sm:pt-36">
        <Reveal>
          <SectionHead
            id="guide-title"
            tag="설치 방법"
            title={"쓰는 기기에서 세\u00a0번만 누르세요"}
            center
          />
        </Reveal>
        <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {GUIDES.map((guide, index) => {
            const mine = guide.id === platform;
            return (
              <li
                key={guide.id}
                id={`guide-${guide.id}`}
                className="scroll-mt-28"
              >
                <Reveal wait={index * 80} className="h-full">
                  <article
                    className={cn(
                      "flex h-full flex-col rounded-[24px] border bg-[var(--mk-card)] p-6 transition-[border-color,box-shadow] duration-500",
                      mine
                        ? "border-[var(--mk-line-strong)]"
                        : "border-[var(--mk-line)]",
                      flash === guide.id &&
                        "border-[var(--mk-ink)] ring-3 ring-[color:var(--mk-mark)]",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="mk-title text-[22px] leading-tight">
                          {guide.device}
                        </h3>
                        <p className="mt-1 text-[14px] text-[var(--mk-sub)]">
                          {guide.browser}
                          {guide.note ? ` · ${guide.note}` : ""}
                        </p>
                      </div>
                      {mine ? (
                        <span className="shrink-0 rounded-full bg-[var(--mk-mark)] px-2.5 py-1 text-[12px] font-medium text-[var(--mk-ink)]">
                          지금 기기
                        </span>
                      ) : null}
                    </div>
                    <ol className="mt-6 flex flex-col gap-3.5">
                      {guide.steps.map((step, stepIndex) => (
                        <li
                          key={stepIndex}
                          className="flex items-start gap-3 text-[15px] leading-[1.6]"
                        >
                          <span className="mk-title mt-px grid size-6 shrink-0 place-items-center rounded-full bg-[var(--mk-chip)] text-[13px]">
                            {stepIndex + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </article>
                </Reveal>
              </li>
            );
          })}
        </ul>
      </section>

      <section
        aria-labelledby="facts-title"
        className="grid gap-6 pt-28 sm:pt-36 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
      >
        <Reveal className="h-full">
          <div className="h-full rounded-[32px] bg-[var(--mk-soft)] px-6 py-10 sm:px-10">
            <SectionHead id="facts-title" title="알아 두면 좋은 것" />
            <FactList items={FACTS} />
          </div>
        </Reveal>
        <Reveal wait={100} className="h-full">
          <div className="flex h-full flex-col rounded-[32px] border border-[var(--mk-line)] bg-[var(--mk-card)] px-6 py-10 sm:px-10">
            <p className="flex items-center gap-2 text-[15px] font-medium text-[var(--mk-sub)]">
              맥 앱
              <SoonBadge />
            </p>
            <h2 className="mk-title mt-3 text-[30px] leading-[1.2]">
              화면 속 일본어는
              <br />맥 냐키가 읽어요
            </h2>
            <p className="mt-4 text-[16px] leading-[1.7] text-[var(--mk-sub)]">
              드래그한 곳의 글자를 읽고 한국어로 옮겨요. 마음에 드는 단어는 바로
              단어장에 넣어요.
            </p>
            <div className="mt-auto pt-8">
              <MkButton href="/mac" variant="ghost">
                맥 앱 보기
              </MkButton>
            </div>
          </div>
        </Reveal>
      </section>
    </main>
  );
}

/** 폰 틀 — 앱으로 찍은 화면을 넣는다. */
function Phone({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mk-frame w-1/2 max-w-[214px] rounded-[38px] border border-[var(--mk-line-strong)] bg-[var(--mk-card)] p-[7px]",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        width={780}
        height={1688}
        decoding="async"
        className="block h-auto w-full rounded-[31px]"
      />
    </div>
  );
}

function DownloadIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[18px]"
    >
      <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" />
    </svg>
  );
}

/** iOS 공유 단추 모양 — 네모에서 위로 나가는 화살표. */
function ShareIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      role="img"
      aria-label="공유"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="inline size-[1.15em] align-[-0.2em]"
    >
      <path d="M12 3.5v11M8 7.5l4-4 4 4" />
      <path d="M8.5 10.5H7a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5a2 2 0 0 0-2-2h-1.5" />
    </svg>
  );
}
