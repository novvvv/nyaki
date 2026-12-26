import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";

import { Reveal } from "@/components/land-motion";
import {
  MacCaptureDemo,
  ScreenPermissionDemo,
} from "@/components/landing-demos";
import {
  FactList,
  Keys,
  MkButton,
  SectionHead,
  SoonBadge,
  START_HREF,
} from "@/components/marketing";

export const metadata: Metadata = { title: "맥 냐키 · Nyaki" };

/**
 * 맥 냐키 앱 소개 · 쓰는 법 — 앱 동작은 desktop/README.md와 맞춘다(단축키 · 설정 이름 · 권한 경로).
 * 맨 위 장면(만화 말풍선을 드래그해서 읽고 단어장에 넣기)은 landing-demos.tsx가 그리고,
 * 쓰는 법 네 단계의 그림은 맥 앱을 실제로 찍은 화면이다(public/mac). 아직 내려받을 수 없어서
 * 다운로드는 "준비 중"으로 둔다. 움직임은 globals.css의 land-* · mk-*이고, 동작 줄이기를 켜면
 * 멈춰 보인다. 화면 녹화 허용은 사람들이 가장 많이 막히는 곳이라 단계와 설정 화면 그림
 * (ScreenPermissionDemo)을 같이 둔다.
 */

/** land-rise가 시작되는 때 — land-motion의 delay()는 클라이언트 쪽 함수라 여기서 따로 만든다. */
function rise(ms: number): CSSProperties {
  return { "--land-delay": `${ms}ms` } as CSSProperties;
}

const STEPS: {
  title: string;
  body: ReactNode;
  shot: { src: string; width: number; height: number; alt: string };
}[] = [
  {
    title: "냐키 누르기",
    body: "앱을 켜면 화면 오른쪽 아래에 냐키가 나와요. 누르면 채팅 창이 열리고, 끌어서 자리를 옮길 수 있어요.",
    shot: {
      src: "/mac/hint.webp",
      width: 1000,
      height: 620,
      alt: "화면 오른쪽 아래의 냐키와 말풍선 '나를 누르면 채팅이 열린다냥'",
    },
  },
  {
    title: "읽을 곳 드래그",
    body: (
      <>
        <Keys keys={["⌘", "⇧", "2"]} />를 누르거나 채팅 아래 캡처를 누르세요.
        화면이 어두워지면 읽을 곳을 드래그하면 돼요. 그만두려면 Esc를 누르세요.
      </>
    ),
    shot: {
      src: "/mac/select.webp",
      width: 1200,
      height: 1200,
      alt: "어두워진 화면에서 세로쓰기 소설의 한 줄을 드래그로 고른 모습",
    },
  },
  {
    title: "읽기와 번역 보기",
    body: "냐키가 읽은 글자와 번역을 채팅으로 보내 줘요. 원문이나 번역을 바로 복사할 수 있고, 파파고 · DeepL · 구글 번역으로 열어 볼 수도 있어요.",
    shot: {
      src: "/mac/chat.webp",
      width: 800,
      height: 1560,
      alt: "냐키 채팅. 고른 화면 아래에 원문 吾輩は猫である。名前はまだ無い。와 번역 '나는 고양이다. 이름은 아직 없다.'",
    },
  },
  {
    title: "단어장에 넣기",
    body: "단어장에 추가를 누르면 입력 칸이 열려요. 고칠 곳을 고치고 추가하면 nyaki.kr 단어장에 들어가요. 고른 화면은 카드 사진으로 같이 넣을 수 있어요.",
    shot: {
      src: "/mac/form.webp",
      width: 820,
      height: 1420,
      alt: "단어장에 추가 창. 단어장 '소설에서 만난 단어', 단어 名前, 의미 이름, 발음 なまえ, 예문이 채워져 있다",
    },
  },
];

const SETUP: {
  title: string;
  body: string;
  steps?: ReactNode[];
  /** 단계 아래 옅은 상자 — 놓치기 쉬운 것 */
  note?: ReactNode;
  demo?: boolean;
}[] = [
  {
    title: "화면 녹화 허용",
    body: "고른 곳을 찍으려면 필요해요. 처음 한 번만 하면 돼요.",
    steps: [
      <>
        냐키 채팅의 <b className="font-medium">설정 열기</b>를 누르거나, 시스템
        설정 &gt; 개인정보 보호 및 보안 &gt; 화면 및 시스템 오디오 녹화(이전
        macOS는 화면 기록)로 가요.
      </>,
      <>
        목록에서 <b className="font-medium">냐키</b> 스위치를 켜요. 목록에
        없으면 아래 <b className="font-medium">+</b>를 누르고 응용 프로그램에서
        냐키를 골라요. 영어 &lsquo;nyaki&rsquo;로 검색하면 나오지 않아요.
      </>,
      <>
        <b className="font-medium text-[var(--mk-ink)]">냐키를 다시 켜요.</b>{" "}
        맥이 묻는 창이 뜨면 <b className="font-medium">종료 후 다시 열기</b>를
        눌러요. 안 뜨면 냐키 채팅의{" "}
        <b className="font-medium">냐키 다시 켜기</b>를 누르거나, 메뉴 막대
        고양이 아이콘에서 <b className="font-medium">냐키 끝내기</b>를 누른 뒤
        다시 켜요.
      </>,
    ],
    note: (
      <>
        다시 켜기 전에는 스위치를 켜도 계속 &lsquo;화면을 볼 수 없다&rsquo;고
        나와요. 냐키는 Dock에 없어서 강제 종료(⌥⌘Esc) 목록에도 나오지 않아요.
      </>
    ),
    demo: true,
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
  "설정(톱니)에서 고른 화면을 카드 사진으로 넣을지, 읽은 글자를 예문으로 넣을지 정할 수 있어요.",
  "채팅 기록은 맥에 최근 100줄까지 저장돼요.",
  "메뉴 막대에서 캐릭터를 냐키나 냥키로 바꿀 수 있어요.",
  "새로 설치한 뒤에 다시 화면을 볼 수 없다고 하면, 화면 녹화 목록에서 냐키를 −로 지우고 다시 넣어 주세요.",
];

export default function MacPage() {
  return (
    <main className="mx-auto w-full max-w-6xl break-keep px-5 pb-28 pt-14 sm:px-6 sm:pt-20 app:pb-16 app:pt-8">
      <header className="text-center">
        <p
          className="land-rise flex items-center justify-center gap-2 text-[15px] font-medium text-[var(--mk-sub)]"
          style={rise(0)}
        >
          맥 앱
          <SoonBadge />
        </p>
        <h1
          className="mk-title land-rise mt-3 text-balance text-[40px] leading-[1.15] sm:text-[60px]"
          style={rise(80)}
        >
          화면 속 일본어,
          <br />
          드래그하면 냐키가 읽어요
        </h1>
        <p
          className="land-rise mx-auto mt-5 max-w-xl text-pretty text-[17px] leading-[1.7] text-[var(--mk-sub)] sm:text-[19px]"
          style={rise(160)}
        >
          게임, 애니 자막, 웹툰, 세로쓰기 소설. 맥 화면에 보이는 일본어를 골라
          읽고 한국어로 옮겨요. 마음에 드는 단어는 그대로 단어장에 넣어요.
        </p>
        <div
          className="land-rise mt-9 flex flex-wrap items-center justify-center gap-3"
          style={rise(240)}
        >
          <span
            aria-disabled
            className="inline-flex h-[52px] cursor-not-allowed items-center rounded-full border border-dashed border-[var(--mk-line-strong)] px-7 text-[16px] text-[var(--mk-sub)]"
          >
            다운로드 준비 중
          </span>
          <MkButton href={START_HREF} size="lg" variant="ghost">
            웹 냐키 먼저 쓰기
          </MkButton>
        </div>
        <p
          className="land-rise mt-4 text-[13px] text-[var(--mk-faint)]"
          style={rise(300)}
        >
          무료 · macOS 13 이상 · 번역은 macOS 15 이상
        </p>
      </header>

      <div
        className="land-rise mx-auto mt-16 max-w-[1040px] sm:mt-20"
        style={rise(380)}
      >
        <MacCaptureDemo />
      </div>

      <section aria-labelledby="steps-title" className="pt-28 sm:pt-36">
        <Reveal>
          <SectionHead
            id="steps-title"
            tag="쓰는 법"
            title="누르고, 드래그하고, 담기"
            center
          />
        </Reveal>
        <ol className="mt-14 grid gap-6 md:grid-cols-2">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Reveal wait={(index % 2) * 100}>
                <article className="h-full rounded-[28px] border border-[var(--mk-line)] bg-[var(--mk-card)] p-3">
                  {/* 4:3 칸 — 줄 높이를 minmax(0,1fr)로 묶어야 세로로 긴 그림도 칸 높이에 맞춰 줄어든다. */}
                  <div className="grid aspect-[4/3] grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center overflow-hidden rounded-[20px] bg-[var(--mk-soft)] p-5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={step.shot.src}
                      alt={step.shot.alt}
                      width={step.shot.width}
                      height={step.shot.height}
                      loading="lazy"
                      decoding="async"
                      className="mk-frame max-h-full w-auto max-w-full rounded-[12px] object-contain"
                    />
                  </div>
                  <div className="px-4 pb-4 pt-6">
                    <h3 className="mk-title flex items-center gap-2.5 text-[24px] leading-tight">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--mk-ink)] text-[16px] text-[var(--mk-bg)]">
                        {index + 1}
                      </span>
                      {step.title}
                    </h3>
                    <p className="mt-3 text-[15px] leading-[1.75] text-[var(--mk-sub)]">
                      {step.body}
                    </p>
                  </div>
                </article>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      <section
        id="setup"
        aria-labelledby="setup-title"
        className="grid scroll-mt-24 gap-12 pt-28 sm:pt-36 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16"
      >
        <Reveal>
          <SectionHead
            id="setup-title"
            tag="처음 한 번만"
            title="켜기 전에 준비할 것"
          >
            <p>
              맥 설정 두 가지와 로그인 하나예요. 냐키가 필요할 때 알려 줘요.
            </p>
          </SectionHead>
        </Reveal>
        <ol className="flex flex-col gap-4">
          {SETUP.map((item, index) => (
            <li key={item.title}>
              <Reveal wait={index * 80}>
                <div className="rounded-[24px] border border-[var(--mk-line)] bg-[var(--mk-card)] px-6 py-5">
                  <h3 className="flex items-center gap-2.5 text-[17px] font-medium">
                    <span className="mk-title grid size-7 shrink-0 place-items-center rounded-full bg-[var(--mk-chip)] text-[15px]">
                      {index + 1}
                    </span>
                    {item.title}
                  </h3>
                  <p className="mt-2 pl-[38px] text-[15px] leading-[1.75] text-[var(--mk-sub)]">
                    {item.body}
                  </p>
                  {item.steps && (
                    <ol className="mt-3 flex flex-col gap-2 pl-[38px] text-[15px] leading-[1.75] text-[var(--mk-sub)]">
                      {item.steps.map((step, stepIndex) => (
                        <li key={stepIndex} className="flex gap-2">
                          <span className="shrink-0 text-[var(--mk-ink)]">
                            {stepIndex + 1}.
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {item.note && (
                    <p className="mt-3 rounded-[14px] bg-[var(--mk-chip)] px-4 py-3 text-[14px] leading-[1.7] text-[var(--mk-ink)] sm:ml-[38px]">
                      {item.note}
                    </p>
                  )}
                  {item.demo && (
                    <ScreenPermissionDemo className="mt-5 sm:ml-[38px]" />
                  )}
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="tips-title" className="pt-28 sm:pt-36">
        <Reveal>
          <div className="rounded-[32px] bg-[var(--mk-soft)] px-6 py-12 sm:px-12">
            <SectionHead id="tips-title" title="알아 두면 좋은 것" />
            <FactList items={TIPS} />
          </div>
        </Reveal>
      </section>
    </main>
  );
}
