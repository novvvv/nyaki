import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { Reveal } from "@/components/land-motion";
import { NyakiFace } from "@/components/nyaki-face";

export const metadata: Metadata = { title: "맥 냐키 · Nyaki" };

/**
 * 맥 냐키 앱 소개 · 쓰는 법 — 앱 동작은 desktop/README.md와 맞춘다(단축키 · 설정 이름 · 권한 경로).
 * 아직 내려받을 수 없어서 다운로드는 "준비 중"으로 둔다.
 * 움직임은 globals.css의 land-* · mac-* 규칙이고, 동작 줄이기를 켜면 멈춰 보인다.
 */

/** land-rise가 시작되는 때 — land-motion의 delay()는 클라이언트 쪽 함수라 여기서 따로 만든다. */
function rise(ms: number): CSSProperties {
  return { "--land-delay": `${ms}ms` } as CSSProperties;
}
function popAt(ms: number): CSSProperties {
  return { "--land-pop-delay": `${ms}ms` } as CSSProperties;
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="inline-flex gap-1 align-middle">
      {keys.map((key) => (
        <kbd
          key={key}
          className="inline-flex h-7 min-w-7 items-center justify-center rounded-[7px] border border-ink/20 bg-card px-1.5 font-sans text-sm text-ink"
          style={{ boxShadow: "0 1.5px 0 rgba(17,17,17,0.18)" }}
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}

/** 화면 한 장 — 자막을 드래그로 고르면 냐키가 읽고 옮겨 준다. */
function ScreenMock() {
  return (
    <Reveal className="w-full max-w-md justify-self-center md:justify-self-end">
      <figure className="overflow-hidden rounded-[22px] border border-ink/10 bg-subtle">
        <figcaption className="sr-only">
          화면의 자막을 드래그로 고르면 냐키가 읽은 글자와 번역을 보내 주는 모습
        </figcaption>
        <div aria-hidden>
          {/* 창 머리 */}
          <div className="flex gap-1.5 px-4 py-3">
            <span className="size-2.5 rounded-full bg-ink/15" />
            <span className="size-2.5 rounded-full bg-ink/15" />
            <span className="size-2.5 rounded-full bg-ink/15" />
          </div>
          {/* 영상 · 자막 */}
          <div className="relative mx-4 flex h-40 items-end justify-center rounded-[14px] bg-ink/[0.08] pb-5">
            <span
              lang="ja"
              className="mac-select relative rounded-[6px] px-3 py-1.5 text-[15px] text-ink"
            >
              雨が降りそうだね。
            </span>
          </div>
          {/* 냐키 답 */}
          <div className="space-y-2 px-4 pb-4 pt-4">
            <div className="flex justify-end">
              <span
                className="land-pop land-bubble land-bubble-me bg-ink px-3 py-1.5 text-sm text-cream"
                style={popAt(300)}
              >
                이 부분 읽어 줘
              </span>
            </div>
            <div className="flex items-end gap-2">
              <NyakiFace className="size-8 ring-1 ring-ink/10" />
              <div className="space-y-1.5">
                <p
                  lang="ja"
                  className="land-pop land-bubble land-bubble-nyaki border border-ink/10 bg-cream px-3 py-1.5 text-[15px] text-ink"
                  style={popAt(900)}
                >
                  雨が降りそうだね。
                </p>
                <p
                  className="land-pop land-bubble border border-ink/10 bg-cream px-3 py-1.5 text-sm text-ink"
                  style={popAt(1300)}
                >
                  비가 올 것 같네.
                </p>
              </div>
            </div>
          </div>
        </div>
      </figure>
    </Reveal>
  );
}

const CAN_DO: { title: string; body: string }[] = [
  {
    title: "화면 글자 읽기",
    body: "자막이나 웹페이지처럼 화면에 보이는 글자를 골라서 읽어요. 가로쓰기와 세로쓰기 모두 돼요.",
  },
  {
    title: "한국어 번역",
    body: "읽은 글자를 맥 안에서 바로 한국어로 옮겨요. 파파고, DeepL, 구글 번역으로 열어 볼 수도 있어요.",
  },
  {
    title: "단어장에 추가",
    body: "웹과 같은 입력 칸으로 단어를 넣어요. 고른 화면을 카드 사진으로 같이 넣을 수 있어요.",
  },
];

const STEPS: { title: string; body: ReactNode }[] = [
  {
    title: "냐키 누르기",
    body: "앱을 켜면 화면 오른쪽 아래에 냐키가 나와요. 누르면 채팅 창이 열리고, 끌어서 자리를 옮길 수 있어요.",
  },
  {
    title: "읽을 곳 고르기",
    body: (
      <>
        <Keys keys={["⌘", "⇧", "2"]} />를 누르거나 채팅 아래 캡처를 누르세요.
        화면이 어두워지면 읽을 곳을 드래그하면 돼요. 그만두려면 Esc를 누르세요.
      </>
    ),
  },
  {
    title: "읽기와 번역 보기",
    body: "냐키가 읽은 글자와 번역을 채팅으로 보내 줘요. 원문이나 번역을 바로 복사할 수 있어요.",
  },
  {
    title: "단어장에 넣기",
    body: "단어장에 추가를 누르면 입력 칸이 열려요. 필요한 곳을 고치고 추가하면 nyaki.kr 단어장에 들어가요.",
  },
];

const SETUP: { title: string; body: string }[] = [
  {
    title: "화면 녹화 허용",
    body: "시스템 설정 > 개인정보 보호 및 보안 > 화면 및 시스템 오디오 녹화(이전 macOS는 화면 기록)에서 냐키를 켜 주세요. 고른 곳을 찍으려면 필요해요.",
  },
  {
    title: "번역 언어 받기",
    body: "시스템 설정 > 일반 > 언어 및 지역 > 맨 아래 번역 언어에서 일본어와 한국어를 받아 주세요. 없으면 냐키가 채팅에서 알려 줘요.",
  },
  {
    title: "웹 냐키 계정으로 로그인",
    body: "메뉴 막대의 고양이 아이콘에서 로그인을 누르고 브라우저에서 로그인하면 연결돼요. 단어장에 넣으려면 필요해요.",
  },
];

const TIPS: string[] = [
  "캡처 없이 단어만 넣을 때는 채팅 아래 단어 단추나 메뉴 막대의 단어 추가를 쓰세요.",
  "설정(톱니)에서 고른 화면을 카드 사진으로, 읽은 글자를 예문으로 넣을지 정할 수 있어요.",
  "채팅 기록은 이 맥에만 남아요. 최근 100줄까지예요.",
  "메뉴 막대에서 캐릭터를 냐키나 냥키로 바꿀 수 있어요.",
];

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="text-[1.6rem] font-semibold leading-snug tracking-[-0.01em] text-ink sm:text-[1.9rem]"
    >
      {children}
    </h2>
  );
}

export default function MacPage() {
  return (
    <main className="mx-auto w-full max-w-5xl overflow-x-clip break-keep px-6 pb-24 text-[15px] app:px-5 app:pb-12">
      {/* 첫 화면 */}
      <section className="grid items-center gap-12 pb-16 pt-10 md:grid-cols-2 md:pt-16">
        <div>
          <p
            className="land-rise inline-block rounded-full border border-ink/15 px-3 py-1 text-sm text-ink/70"
            style={rise(0)}
          >
            macOS 앱 · 무료
          </p>
          <h1
            className="land-rise mt-5 text-[2.2rem] font-semibold leading-tight text-ink sm:text-[2.8rem]"
            style={rise(60)}
          >
            맥 냐키
          </h1>
          <p
            className="land-rise mt-4 max-w-md text-[17px] leading-relaxed text-ink/75"
            style={rise(120)}
          >
            화면에 보이는 일본어를 읽고 한국어로 옮겨 주는 맥 앱이에요. 마음에
            드는 단어는 nyaki.kr 단어장에 바로 넣을 수 있어요.
          </p>
          <div
            className="land-rise mt-7 flex flex-wrap items-center gap-x-4 gap-y-3"
            style={rise(180)}
          >
            <button
              type="button"
              disabled
              className="inline-flex h-11 items-center rounded-full bg-ink/80 px-6 text-[15px] text-cream"
            >
              다운로드 준비 중
            </button>
            <span className="text-sm text-ink/60">
              macOS 13 이상 · 번역은 macOS 15 이상
            </span>
          </div>
        </div>
        <ScreenMock />
      </section>

      {/* 할 수 있는 것 */}
      <section aria-labelledby="can-do" className="border-t border-taupe pt-16">
        <Reveal>
          <SectionTitle id="can-do">할 수 있는 것</SectionTitle>
        </Reveal>
        <ul className="mt-8 grid gap-8 md:grid-cols-3 md:gap-10">
          {CAN_DO.map((item, index) => (
            <li key={item.title}>
              <Reveal wait={index * 100}>
                <h3 className="text-lg font-semibold text-ink">{item.title}</h3>
                <p className="mt-2 leading-relaxed text-ink/75">{item.body}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </section>

      {/* 쓰는 법 */}
      <section
        aria-labelledby="how"
        className="mt-20 border-t border-taupe pt-16"
      >
        <Reveal>
          <SectionTitle id="how">쓰는 법</SectionTitle>
        </Reveal>
        <ol className="mt-8 grid gap-5 sm:grid-cols-2">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Reveal
                wait={index * 90}
                className="h-full rounded-[20px] border border-ink/[0.12] bg-card p-6"
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-ink text-sm font-semibold text-cream">
                  {index + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-ink">
                  {step.title}
                </h3>
                <p className="mt-2 leading-[1.8] text-ink/75">{step.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      {/* 처음 한 번 */}
      <section
        aria-labelledby="setup"
        className="mt-20 border-t border-taupe pt-16"
      >
        <div className="grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-12">
          <Reveal>
            <SectionTitle id="setup">처음 한 번 할 일</SectionTitle>
            <p className="mt-3 text-ink/65">
              한 번만 해 두면 다음부터는 바로 쓸 수 있어요.
            </p>
          </Reveal>
          <Reveal wait={120}>
            <ul className="border-t border-ink/15">
              {SETUP.map((item) => (
                <li key={item.title} className="border-b border-ink/15 py-5">
                  <h3 className="text-base font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 leading-relaxed text-ink/75">
                    {item.body}
                  </p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* 알아 두면 좋은 것 · 요금 */}
      <section
        aria-labelledby="tips"
        className="mt-20 border-t border-taupe pt-16"
      >
        <div className="grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-12">
          <Reveal>
            <SectionTitle id="tips">알아 두면 좋은 것</SectionTitle>
          </Reveal>
          <Reveal wait={120}>
            <ul className="space-y-3 leading-relaxed text-ink/75">
              {TIPS.map((tip) => (
                <li key={tip} className="flex gap-3">
                  <span
                    aria-hidden
                    className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-ink/40"
                  />
                  {tip}
                </li>
              ))}
              <li className="flex gap-3">
                <span
                  aria-hidden
                  className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-ink/40"
                />
                <span>
                  맥 앱은 무료예요. 냐키와 채팅은 Pro에서 쓸 수 있어요(준비 중).{" "}
                  <Link
                    href="/pricing"
                    className="text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
                  >
                    요금제 보기
                  </Link>
                </span>
              </li>
            </ul>
          </Reveal>
        </div>
      </section>
    </main>
  );
}
