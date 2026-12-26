"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";

import { useInView } from "@/components/land-motion";
import { CatPic } from "@/components/marketing";
import { CatHead } from "@/components/nyaki-face";
import { cn } from "@/lib/utils";

/**
 * 소개 쪽의 움직이는 장면 — 맥 앱으로 말풍선 읽기, 냐키 해설 채팅, 단어 채우기, 입양권 · AI 티켓.
 * 모두 지어낸 예시라(실제 화면은 public/screens · public/mac) 읽기 도구에는 장면마다 한 문장
 * 설명(aria-label)만 준다. 화면에 들어오면 돌기 시작하고, 동작 줄이기를 켜면 다 끝난 모습에서
 * 멈춰 있다. 움직임 규칙은 globals.css의 mk-*.
 */

const REDUCED = "(prefers-reduced-motion: reduce)";

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** 동작 줄이기를 켰는지. */
export function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

/**
 * 장면 차례 — steps[i]ms 동안 i번 장면에 머물다 다음으로, 끝나면 처음부터 다시.
 * 화면에 들어와야 돌기 시작한다. 동작 줄이기를 켰으면 last 장면에 멈춘다.
 */
function useScene<T extends Element>(steps: readonly number[], last: number) {
  const [ref, inView] = useInView<T>(0.3);
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    if (!inView || reduced) return;
    const timer = window.setTimeout(
      () => setPhase((current) => (current + 1) % steps.length),
      steps[phase],
    );
    return () => window.clearTimeout(timer);
  }, [inView, reduced, phase, steps]);
  return { ref, phase: reduced ? last : phase, reduced };
}

/** 채팅 한 줄 — 나올 때 높이가 0에서 펼쳐지며 위 줄들을 부드럽게 밀어 올린다. */
function Appear({
  show,
  children,
  className,
}: {
  show: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
        show ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div className={className}>{children}</div>
      </div>
    </div>
  );
}

/** 채팅 칸 위쪽을 흐리게 — 새 줄에 밀려 올라간 줄이 칼로 자른 듯 잘리지 않고 흐려지며 사라진다. */
function fadeTop(size: string): CSSProperties {
  const mask = `linear-gradient(to bottom, transparent, #000 ${size})`;
  return { maskImage: mask, WebkitMaskImage: mask };
}

/** 냐키가 쓰는 중 — 점 셋이 차례로 통통. */
function Dots({ className }: { className?: string }) {
  return (
    <span
      className={cn("mk-dots inline-flex items-center gap-[0.3em]", className)}
    >
      <i />
      <i />
      <i />
    </span>
  );
}

/* ── 맥 앱 장면 ──────────────────────────────────────────────────────────────
   만화 창에서 ⌘⇧2 → 화면이 어두워지고 말풍선을 드래그 → 냐키 채팅이 열려 원문 · 번역 →
   "단어장에 추가"를 누르면 저장. 장면 속 크기는 --u(globals.css의 .mk-scene-stage)의 배수다. */

/** 장면 속 길이 — --u의 n배. */
const u = (n: number) => `calc(var(--u) * ${n})`;

// 0 쉬는 중 · 1 ⌘⇧2 · 2 어두워짐 · 3 드래그 · 4 찰칵, 채팅 열림 · 5 내 메시지 · 6 쓰는 중
// 7 읽어 왔다냥 · 8 원문 · 9 번역 · 10 단추들 · 11 커서가 단추로 · 12 저장 · 13 사라짐
const MAC_STEPS = [
  1200, 1000, 450, 1150, 550, 750, 1000, 650, 700, 800, 900, 1000, 3300, 700,
] as const;
const MAC_LAST = 12;

const MAC_CAPTIONS = [
  "⌘⇧2 누르기",
  "말풍선 드래그",
  "읽고 옮기기",
  "단어장에 추가",
] as const;

function captionAt(phase: number) {
  if (phase <= 2) return 0;
  if (phase === 3) return 1;
  if (phase <= 9) return 2;
  return 3;
}

type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
  pw: number;
  ph: number;
};
type Geo = { box: Box; add: { x: number; y: number } | null; narrow: boolean };

/** 커서 자리(장면 폭 · 높이의 %)와 모양 — 장면 차례에 따라. */
function cursorAt(phase: number, geo: Geo) {
  const { box } = geo;
  const right = box.x + box.w;
  const bottom = box.y + box.h;
  if (phase <= 1)
    return { x: box.x - 4, y: box.y + box.h * 0.6, cross: false, ms: 0 };
  if (phase === 2) return { x: box.x, y: box.y, cross: true, ms: 350 };
  if (phase === 3) return { x: right, y: bottom, cross: true, ms: 1050 };
  if (phase <= 10)
    return { x: box.x + box.w * 0.2, y: bottom + 3, cross: false, ms: 600 };
  return {
    x: geo.add?.x ?? right,
    y: geo.add?.y ?? bottom,
    cross: false,
    ms: 850,
  };
}

export function MacCaptureDemo({ className }: { className?: string }) {
  const { ref, phase, reduced } = useScene<HTMLElement>(MAC_STEPS, MAC_LAST);
  const stageRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<SVGEllipseElement>(null);
  const addRef = useRef<HTMLSpanElement>(null);
  const [geo, setGeo] = useState<Geo | null>(null);

  // 말풍선 · 단추 자리를 장면 기준 %로 잰다 — 선택 상자와 커서가 이 자리로 간다.
  const measure = useCallback(() => {
    const stage = stageRef.current;
    const bubble = bubbleRef.current;
    if (!stage || !bubble) return;
    const s = stage.getBoundingClientRect();
    if (!s.width || !s.height) return;
    const b = bubble.getBoundingClientRect();
    const pad = Math.max(4, s.width * 0.008);
    const px = (value: number) => (value / s.width) * 100;
    const py = (value: number) => (value / s.height) * 100;
    const add = addRef.current?.getBoundingClientRect();
    setGeo({
      narrow: s.width < 720,
      box: {
        x: px(b.left - pad - s.left),
        y: py(b.top - pad - s.top),
        w: px(b.width + pad * 2),
        h: py(b.height + pad * 2),
        pw: Math.round(b.width + pad * 2),
        ph: Math.round(b.height + pad * 2),
      },
      add:
        add && add.width > 0
          ? {
              x: px(add.left + add.width / 2 - s.left),
              y: py(add.top + add.height / 2 - s.top),
            }
          : null,
    });
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(stage);
    return () => observer.disconnect();
  }, [measure]);

  // 좁은 장면(만화를 폭에 맞춰 위쪽만 보임)으로 바뀌면 말풍선 자리가 달라진다 — 다시 잰다.
  // 단추 자리는 채팅 줄이 다 나온 뒤(11번 장면)에 잰다.
  const narrow = geo?.narrow ?? false;
  useEffect(() => {
    const frame = window.requestAnimationFrame(measure);
    return () => window.cancelAnimationFrame(frame);
  }, [narrow, measure]);
  useEffect(() => {
    if (phase !== 11) return;
    const frame = window.requestAnimationFrame(measure);
    return () => window.cancelAnimationFrame(frame);
  }, [phase, measure]);

  const chatOpen = phase >= 4 && phase <= 12;
  const caption = captionAt(phase);

  return (
    <figure ref={ref} className={cn("mk-scene", className)}>
      <div
        ref={stageRef}
        role="img"
        aria-label="맥 앱 예시: ⌘⇧2를 누르고 만화 말풍선 雨、降りそうだね를 드래그하면, 냐키 채팅에 원문과 번역 '비가 올 것 같네.'가 오고, 단어장에 추가를 누르면 단어장에 들어간다."
        className="mk-scene-stage mk-frame relative w-full select-none overflow-hidden rounded-[20px] border border-[var(--mk-line)]"
        style={{
          background: "linear-gradient(160deg, #ecebe6 0%, #dcd9d1 100%)",
          color: "#1d1c1a",
        }}
      >
        <MenuBar />

        {/* 만화 창 */}
        <div
          aria-hidden
          className="mk-scene-viewer mk-win absolute z-10 flex flex-col overflow-hidden border border-black/10 bg-[#f4f3f0]"
          style={{ borderRadius: u(1.2) }}
        >
          <div
            className="relative flex shrink-0 items-center border-b border-black/[0.07] bg-[#ebe9e4]"
            style={{ height: u(2.8), gap: u(0.55), padding: `0 ${u(1.1)}` }}
          >
            {[0, 1, 2].map((dot) => (
              <i
                key={dot}
                className="rounded-full bg-black/15"
                style={{ width: u(0.9), height: u(0.9) }}
              />
            ))}
            <span
              lang="ja"
              className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[#6f6c66]"
              style={{ fontSize: u(1) }}
            >
              雨の日 · 3화
            </span>
          </div>
          <div className="relative min-h-0 flex-1 bg-[#d9d6cf]">
            <MangaPage bubbleRef={bubbleRef} fit={narrow ? "slice" : "meet"} />
          </div>
        </div>

        <MacChat phase={phase} open={chatOpen} addRef={addRef} />

        {/* 오른쪽 아래 냐키 — 읽어 오면 웃는다 */}
        <div aria-hidden className="mk-scene-cat absolute z-10">
          <CatPic
            pose="normal"
            className={cn(
              "transition-opacity duration-300",
              phase >= 7 && phase <= 12 && "opacity-0",
            )}
          />
          <CatPic
            pose="happy"
            className={cn(
              "absolute inset-0 transition-opacity duration-300",
              !(phase >= 7 && phase <= 12) && "opacity-0",
            )}
          />
        </div>

        {/* ⌘ ⇧ 2 — 키가 차례로 눌린다 */}
        <div
          aria-hidden
          className={cn(
            "mk-scene-keys absolute z-30 flex -translate-x-1/2 items-center transition-[opacity,translate] duration-300",
            phase === 1 || phase === 2
              ? "opacity-100"
              : "translate-y-[calc(var(--u)*0.8)] opacity-0",
          )}
          style={{
            gap: u(0.5),
            padding: `${u(0.7)} ${u(0.9)}`,
            borderRadius: u(1.2),
            background: "rgba(29, 28, 26, 0.86)",
          }}
        >
          {["⌘", "⇧", "2"].map((key, index) => (
            <kbd
              key={key}
              className={cn(
                "grid place-items-center border border-white/25 font-sans text-white",
                (phase === 1 || phase === 2) && "mk-key",
              )}
              style={{
                width: u(2.6),
                height: u(2.6),
                borderRadius: u(0.6),
                fontSize: u(1.3),
                animationDelay: `${index * 130}ms`,
              }}
            >
              {key}
            </kbd>
          ))}
        </div>

        {geo ? <Selection phase={phase} box={geo.box} /> : null}
        {geo && !reduced ? <Cursor phase={phase} geo={geo} /> : null}
      </div>

      <figcaption className="mt-5">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {MAC_CAPTIONS.map((text, index) => (
            <li
              key={text}
              aria-current={index === caption ? "step" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-full border px-3.5 py-2 text-[14px] transition-colors duration-300",
                index === caption
                  ? "border-[var(--mk-ink)] text-[var(--mk-ink)]"
                  : "border-[var(--mk-line)] text-[var(--mk-faint)]",
              )}
            >
              <span className="mk-title text-[15px] leading-none">
                {index + 1}
              </span>
              {text}
            </li>
          ))}
        </ol>
      </figcaption>
    </figure>
  );
}

/** 맨 위 메뉴 막대 — 오른쪽에 냐키 아이콘과 시계. */
function MenuBar() {
  return (
    <div
      aria-hidden
      className="absolute inset-x-0 top-0 z-[5] flex items-center bg-white/55 text-[#3a3936] backdrop-blur-sm"
      style={{
        height: u(2.4),
        gap: u(1.4),
        padding: `0 ${u(1.4)}`,
        fontSize: u(0.95),
      }}
    >
      <span className="font-semibold">만화 뷰어</span>
      <span>파일</span>
      <span>보기</span>
      <span className="ml-auto flex items-center" style={{ gap: u(1.2) }}>
        <span style={{ width: u(1.5), height: u(1.5) }}>
          <CatHead
            className="size-full text-[#1d1c1a]"
            eyeClass="fill-white stroke-white"
          />
        </span>
        <span className="tabular-nums">오후 3:12</span>
      </span>
    </div>
  );
}

/** 드래그 상자 — 상자 밖은 어둡게(큰 그림자), 안은 밝게. 다 고르면 번쩍 하고 사라진다. */
function Selection({ phase, box }: { phase: number; box: Box }) {
  const visible = phase === 2 || phase === 3;
  const sized = phase >= 3 && phase <= 4;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute z-20 transition-[width,height,opacity]"
      style={{
        left: `${box.x}%`,
        top: `${box.y}%`,
        width: sized ? `${box.w}%` : "0%",
        height: sized ? `${box.h}%` : "0%",
        opacity: visible ? 1 : 0,
        transitionDuration:
          phase === 3 ? "1000ms, 1000ms, 250ms" : "0ms, 0ms, 250ms",
        transitionTimingFunction: "cubic-bezier(0.45, 0, 0.25, 1)",
        boxShadow: "0 0 0 200vmax rgba(24, 23, 21, 0.42)",
        outline: sized ? "1.5px solid rgba(255, 255, 255, 0.95)" : "none",
      }}
    >
      {phase === 4 ? (
        <span className="mk-flash absolute inset-0 bg-white" />
      ) : null}
      <span
        className={cn(
          "absolute right-0 whitespace-nowrap bg-[#1d1c1a] tabular-nums text-white transition-opacity duration-200",
          phase === 3 ? "opacity-100 delay-700" : "opacity-0",
        )}
        style={{
          top: `calc(100% + ${u(0.6)})`,
          fontSize: u(0.9),
          padding: `${u(0.15)} ${u(0.55)}`,
          borderRadius: u(0.45),
        }}
      >
        {box.pw} × {box.ph}
      </span>
    </div>
  );
}

/** 커서 — 평소엔 화살표, 고를 때는 십자. 단추를 누르면 동그라미가 퍼진다. */
function Cursor({ phase, geo }: { phase: number; geo: Geo }) {
  const at = cursorAt(phase, geo);
  return (
    <>
      <span
        aria-hidden
        className="pointer-events-none absolute z-40 transition-[left,top,opacity]"
        style={{
          left: `${at.x}%`,
          top: `${at.y}%`,
          width: u(2.1),
          height: u(2.1),
          opacity: phase <= 11 ? 1 : 0,
          transitionDuration: `${at.ms}ms, ${at.ms}ms, 300ms`,
          transitionDelay: phase === 12 ? "0ms, 0ms, 500ms" : "0ms",
          transitionTimingFunction: "cubic-bezier(0.45, 0, 0.2, 1)",
        }}
      >
        {at.cross ? (
          <svg
            viewBox="0 0 24 24"
            className="absolute left-0 top-0 size-full -translate-x-1/2 -translate-y-1/2"
          >
            <path
              d="M12 2v20M2 12h20"
              stroke="#fff"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M12 2v20M2 12h20"
              stroke="#1d1c1a"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="absolute left-0 top-0 size-full">
            <path
              d="M2 1.5l0 18.2 5-4.6 3.3 7.4 3.3-1.5-3.2-7.2 6.9-.4z"
              fill="#1d1c1a"
              stroke="#fff"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
      {phase === 12 && geo.add ? (
        <span
          aria-hidden
          className="mk-ring pointer-events-none absolute z-30 rounded-full border-2 border-[#1d1c1a]"
          style={{
            left: `${geo.add.x}%`,
            top: `${geo.add.y}%`,
            width: u(4),
            height: u(4),
          }}
        />
      ) : null}
    </>
  );
}

/** 냐키 채팅 창 — 맥 앱 채팅과 같은 모양. 아래로 붙어서 새 줄이 오면 위 줄이 밀려 올라간다. */
function MacChat({
  phase,
  open,
  addRef,
}: {
  phase: number;
  open: boolean;
  addRef: RefObject<HTMLSpanElement | null>;
}) {
  const bubble = "bg-white text-[#1d1c1a]";
  const bubbleStyle: CSSProperties = {
    padding: `${u(0.6)} ${u(0.95)}`,
    borderRadius: u(1.3),
  };
  return (
    <div
      aria-hidden
      className={cn(
        "mk-scene-chat mk-win absolute z-10 flex origin-bottom-right flex-col overflow-hidden border border-black/[0.08] bg-[#f1f0ed] transition-[opacity,scale,translate] duration-300 ease-out",
        open
          ? "opacity-100"
          : "translate-y-[calc(var(--u)*1.5)] scale-[0.97] opacity-0",
      )}
      style={{ borderRadius: u(2.2) }}
    >
      {/* 머리 — 접기 · 이름과 플랜 · 설정 */}
      <div
        className="flex shrink-0 items-center justify-between"
        style={{ padding: `${u(1)} ${u(1)} ${u(0.5)}` }}
      >
        <RoundIcon>
          <path
            d="M6 9l6 6 6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </RoundIcon>
        <span className="text-center leading-tight">
          <span className="block font-semibold" style={{ fontSize: u(1.2) }}>
            냐키
          </span>
          <span className="block text-[#8a877f]" style={{ fontSize: u(0.8) }}>
            무료 플랜 · 업그레이드
          </span>
        </span>
        <RoundIcon>
          <circle
            cx="12"
            cy="12"
            r="3.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </RoundIcon>
      </div>

      {/* 줄들 */}
      <div
        className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden leading-[1.45]"
        style={{
          padding: `0 ${u(1)} ${u(0.6)}`,
          fontSize: u(1.08),
          ...fadeTop(u(2.4)),
        }}
      >
        <Appear show>
          <p
            className={cn("mr-auto w-fit max-w-[88%]", bubble)}
            style={bubbleStyle}
          >
            읽고 싶은 곳을 골라 주면 읽어 주겠다냥.
          </p>
        </Appear>
        <Appear show={phase >= 5} className="flex justify-end">
          <div
            className="flex w-[64%] flex-col items-end bg-[#1d1c1a] text-white"
            style={{
              marginTop: u(0.6),
              gap: u(0.45),
              padding: u(0.5),
              borderRadius: u(1.3),
              borderBottomRightRadius: u(0.4),
            }}
          >
            <span
              className="grid w-full place-items-center bg-white"
              style={{ height: u(7.5), borderRadius: u(0.8) }}
            >
              <span
                lang="ja"
                className="text-[#1d1c1a] [writing-mode:vertical-rl]"
                style={{ fontSize: u(0.95), lineHeight: 1.15 }}
              >
                雨、
                <br />
                降りそうだね
              </span>
            </span>
            <span style={{ padding: `0 ${u(0.4)} ${u(0.15)}` }}>
              이 부분 읽어 줘
            </span>
          </div>
        </Appear>
        <Appear show={phase === 6}>
          <p
            className={cn("mr-auto w-fit text-[#9a978f]", bubble)}
            style={{ ...bubbleStyle, marginTop: u(0.6) }}
          >
            <Dots />
          </p>
        </Appear>
        <Appear show={phase >= 7}>
          <p
            className={cn("mr-auto w-fit", bubble)}
            style={{ ...bubbleStyle, marginTop: u(0.6) }}
          >
            읽어 왔다냥!
          </p>
        </Appear>
        <Appear show={phase >= 8}>
          <p
            lang="ja"
            className={cn("mr-auto w-fit max-w-[92%] font-medium", bubble)}
            style={{ ...bubbleStyle, marginTop: u(0.45), fontSize: u(1.35) }}
          >
            雨、降りそうだね
          </p>
        </Appear>
        <Appear show={phase >= 9}>
          <p
            className={cn("mr-auto w-fit max-w-[92%]", bubble)}
            style={{ ...bubbleStyle, marginTop: u(0.45) }}
          >
            비가 올 것 같네.
          </p>
        </Appear>
        <Appear show={phase >= 10}>
          <div
            className="flex flex-wrap"
            style={{ gap: u(0.4), paddingTop: u(0.7) }}
          >
            <span
              ref={addRef}
              className={cn(
                "rounded-full bg-[#1d1c1a] font-semibold text-white",
                phase === 12 && "mk-press",
              )}
              style={{ padding: `${u(0.35)} ${u(0.85)}`, fontSize: u(0.92) }}
            >
              단어장에 추가
            </span>
            <span
              className="rounded-full bg-white font-semibold"
              style={{ padding: `${u(0.35)} ${u(0.85)}`, fontSize: u(0.92) }}
            >
              원문 복사
            </span>
            <span
              className="rounded-full border border-black/10 text-[#6f6c66]"
              style={{ padding: `${u(0.35)} ${u(0.85)}`, fontSize: u(0.92) }}
            >
              번역 복사
            </span>
          </div>
        </Appear>
        <Appear show={phase >= 12}>
          <div
            className={cn("mr-auto w-[86%]", bubble)}
            style={{ ...bubbleStyle, marginTop: u(0.7) }}
          >
            <p>단어장에 넣었다냥!</p>
            <div
              className="border border-black/[0.08] bg-[#f7f6f2]"
              style={{
                marginTop: u(0.5),
                padding: `${u(0.5)} ${u(0.7)}`,
                borderRadius: u(0.8),
              }}
            >
              <p className="text-[#8a877f]" style={{ fontSize: u(0.8) }}>
                애니 표현
              </p>
              <p lang="ja" className="font-medium" style={{ fontSize: u(1.1) }}>
                雨、降りそうだね
              </p>
              <p className="text-[#6f6c66]" style={{ fontSize: u(0.9) }}>
                비가 올 것 같네.
              </p>
            </div>
          </div>
        </Appear>
      </div>

      {/* 아래 칸 — 채팅은 Pro부터, + 단어 · 캡처 */}
      <div
        className="flex shrink-0 items-center rounded-full border border-black/[0.07] bg-white"
        style={{
          margin: `0 ${u(0.8)} ${u(0.8)}`,
          gap: u(0.45),
          padding: `${u(0.4)} ${u(0.4)} ${u(0.4)} ${u(0.9)}`,
        }}
      >
        <svg
          viewBox="0 0 24 24"
          style={{ width: u(1), height: u(1) }}
          className="shrink-0 text-[#9a978f]"
        >
          <rect
            x="5"
            y="10.5"
            width="14"
            height="10"
            rx="2.5"
            fill="currentColor"
          />
          <path
            d="M8 10.5V8a4 4 0 0 1 8 0v2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
          />
        </svg>
        <span
          className="min-w-0 flex-1 truncate text-[#9a978f]"
          style={{ fontSize: u(0.82) }}
        >
          냐키랑 채팅은 Pro부터 된다냥
        </span>
        <span
          className="shrink-0 rounded-full bg-[#f1f0ed] font-semibold"
          style={{ padding: `${u(0.3)} ${u(0.7)}`, fontSize: u(0.82) }}
        >
          + 단어
        </span>
        <span
          className="shrink-0 rounded-full bg-[#1d1c1a] font-semibold text-white"
          style={{ padding: `${u(0.3)} ${u(0.75)}`, fontSize: u(0.82) }}
        >
          캡처
        </span>
      </div>
    </div>
  );
}

function RoundIcon({ children }: { children: ReactNode }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full border border-black/10 bg-white text-[#6f6c66]"
      style={{ width: u(2.4), height: u(2.4) }}
    >
      <svg viewBox="0 0 24 24" style={{ width: u(1.2), height: u(1.2) }}>
        {children}
      </svg>
    </span>
  );
}

/* ── 만화 한 쪽(지어낸 그림) ─────────────────────────────────────────────────
   600×840 판에 세 칸. 1칸: 비가 올 것 같은 하늘 · "雨、降りそうだね"(드래그할 말풍선),
   2칸: 냐키 "傘は？", 3칸: 집중선 속 우산 "あるにゃ！". 넓은 장면에서는 한 쪽이 다
   보이게(meet), 좁은 장면에서는 폭에 맞춰 위쪽만(slice). */

const JA_SERIF =
  '"Hiragino Mincho ProN", "Yu Mincho", YuMincho, "Noto Serif JP", "Noto Serif KR", serif';
const SMALL_PUNCT = "、。";
const SMALL_KANA = "ぁぃぅぇぉっゃゅょァィゥェォッャュョ";

/** 세로쓰기 — 오른쪽 줄부터 왼쪽으로, 위에서 아래로 한 글자씩. 쉼표는 칸의 오른쪽 위로. */
function VText({
  x,
  y,
  size,
  lines,
}: {
  x: number;
  y: number;
  size: number;
  lines: string[];
}) {
  return (
    <text
      fontSize={size}
      fill="#1d1c1a"
      textAnchor="middle"
      dominantBaseline="central"
      style={{ fontFamily: JA_SERIF }}
    >
      {lines.flatMap((line, column) =>
        Array.from(line).map((char, row) => {
          const shift = SMALL_PUNCT.includes(char)
            ? 0.5
            : SMALL_KANA.includes(char)
              ? 0.12
              : 0;
          return (
            <tspan
              key={`${column}-${row}`}
              x={x - column * size * 1.2 + shift * size}
              y={y + row * size * 1.05 - shift * size}
            >
              {char}
            </tspan>
          );
        }),
      )}
    </text>
  );
}

/** 구름 — 먹으로 한 번, 흰 면으로 한 번, 망점으로 한 번 그려 바깥 선만 남긴다. */
const CLOUDS: [number, number, number][][] = [
  [
    [92, 96, 34],
    [138, 74, 44],
    [190, 86, 38],
    [234, 104, 28],
    [62, 116, 24],
    [160, 114, 34],
  ],
  [
    [292, 70, 28],
    [334, 54, 36],
    [376, 68, 30],
    [354, 92, 28],
  ],
];

/** 3칸 집중선 — 바깥에서 우산 쪽으로. 값은 소수 첫째 자리까지(서버 · 브라우저가 같게). */
const FOCUS_LINES = Array.from({ length: 30 }, (_, index) => {
  const angle = (index / 30) * Math.PI * 2 + (index % 2 ? 0.06 : 0);
  const inner = index % 3 === 0 ? 100 : 122;
  const round = (value: number) => Math.round(value * 10) / 10;
  return {
    x1: round(162 + Math.cos(angle) * 330),
    y1: round(636 + Math.sin(angle) * 330),
    x2: round(162 + Math.cos(angle) * inner),
    y2: round(636 + Math.sin(angle) * inner),
  };
});

function MangaPage({
  bubbleRef,
  fit,
}: {
  bubbleRef: RefObject<SVGEllipseElement | null>;
  fit: "meet" | "slice";
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const tone = `mk-tone-${id}`;
  const dense = `mk-dense-${id}`;
  const clip1 = `mk-p1-${id}`;
  const clip2 = `mk-p2-${id}`;
  const clip3 = `mk-p3-${id}`;
  const ink = "#1d1c1a";
  return (
    <svg
      viewBox="0 0 600 840"
      preserveAspectRatio={fit === "meet" ? "xMidYMid meet" : "xMidYMin slice"}
      className="absolute inset-0 size-full"
    >
      <defs>
        <pattern
          id={tone}
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <circle cx="5" cy="5" r="1.6" fill={ink} opacity="0.26" />
        </pattern>
        <pattern
          id={dense}
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <circle cx="3.5" cy="3.5" r="1.8" fill={ink} opacity="0.5" />
        </pattern>
        <clipPath id={clip1}>
          <rect x="24" y="24" width="552" height="372" />
        </clipPath>
        <clipPath id={clip2}>
          <rect x="316" y="416" width="260" height="400" />
        </clipPath>
        <clipPath id={clip3}>
          <rect x="24" y="416" width="276" height="400" />
        </clipPath>
      </defs>
      <rect width="600" height="840" fill="#fff" />

      {/* 1칸 — 흐린 하늘, 전깃줄, 지붕들 */}
      <g clipPath={`url(#${clip1})`}>
        <rect x="24" y="24" width="552" height="372" fill={`url(#${tone})`} />
        {CLOUDS.map((circles, index) => (
          <g key={index}>
            {circles.map(([cx, cy, r], i) => (
              <circle key={`o${i}`} cx={cx} cy={cy} r={r + 3} fill={ink} />
            ))}
            {circles.map(([cx, cy, r], i) => (
              <circle key={`w${i}`} cx={cx} cy={cy} r={r} fill="#fff" />
            ))}
            {circles.map(([cx, cy, r], i) => (
              <circle
                key={`t${i}`}
                cx={cx}
                cy={cy}
                r={r}
                fill={`url(#${dense})`}
              />
            ))}
          </g>
        ))}
        <path
          d="M40 184q50-10 96 2M70 206q44-8 84 2M300 150q40-8 76 2"
          stroke={ink}
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M24 214Q130 244 236 188M236 188Q420 228 576 204M24 236Q130 266 236 210M236 210Q420 250 576 226"
          stroke={ink}
          strokeWidth="2"
          fill="none"
        />
        <rect x="231" y="168" width="10" height="230" fill={ink} />
        <rect x="208" y="184" width="56" height="7" fill={ink} />
        <path
          d="M24 396V330l46-30 48 30v-14l50-32 54 32v18h46v-22l62-32 62 32v28h58v-22l50-26 52 26v22h24v56z"
          fill={ink}
        />
        <rect x="58" y="350" width="16" height="18" fill="#fff" />
        <rect x="150" y="336" width="14" height="16" fill="#fff" />
        <rect x="298" y="346" width="16" height="18" fill="#fff" />
        <rect x="486" y="352" width="14" height="18" fill="#fff" />
      </g>
      <rect
        x="24"
        y="24"
        width="552"
        height="372"
        fill="none"
        stroke={ink}
        strokeWidth="3"
      />
      {/* 드래그할 말풍선 — 겉선, 꼬리, 안쪽 흰 면(꼬리 이음매를 덮는다) 순서로 */}
      <ellipse
        cx="452"
        cy="196"
        rx="66"
        ry="124"
        fill="#fff"
        stroke={ink}
        strokeWidth="3"
      />
      <path
        d="M404 286L366 338L428 304"
        fill="#fff"
        stroke={ink}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <ellipse
        ref={bubbleRef}
        cx="452"
        cy="196"
        rx="64.5"
        ry="122.5"
        fill="#fff"
      />
      <VText x={474} y={112} size={32} lines={["雨、", "降りそうだね"]} />

      {/* 2칸 — 냐키 "傘は？" */}
      <g clipPath={`url(#${clip2})`}>
        <rect x="316" y="416" width="260" height="170" fill={`url(#${tone})`} />
        <image
          href="/nyaki/cat/normal.svg"
          x="332"
          y="490"
          width="236"
          height="316"
        />
      </g>
      <rect
        x="316"
        y="416"
        width="260"
        height="400"
        fill="none"
        stroke={ink}
        strokeWidth="3"
      />
      <ellipse
        cx="374"
        cy="500"
        rx="40"
        ry="64"
        fill="#fff"
        stroke={ink}
        strokeWidth="3"
      />
      <path
        d="M392 556L424 600L406 546"
        fill="#fff"
        stroke={ink}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <ellipse cx="374" cy="500" rx="38.5" ry="62.5" fill="#fff" />
      <VText x={374} y={464} size={28} lines={["傘は？"]} />

      {/* 3칸 — 집중선 속 우산 "あるにゃ！" */}
      <g clipPath={`url(#${clip3})`}>
        {FOCUS_LINES.map((line, index) => (
          <line
            key={index}
            {...line}
            stroke={ink}
            strokeWidth={index % 3 === 0 ? 2.6 : 1.6}
          />
        ))}
        <path
          d="M72 640Q72 566 162 560Q252 566 252 640Q229 624 207 640Q184 624 162 640Q139 624 117 640Q94 624 72 640Z"
          fill="#fff"
          stroke={ink}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M162 560L117 640M162 560V640M162 560L207 640M162 560V546"
          stroke={ink}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M162 640V724Q162 742 146 742Q132 742 132 728"
          fill="none"
          stroke={ink}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </g>
      <rect
        x="24"
        y="416"
        width="276"
        height="400"
        fill="none"
        stroke={ink}
        strokeWidth="3"
      />
      <ellipse
        cx="250"
        cy="500"
        rx="38"
        ry="72"
        fill="#fff"
        stroke={ink}
        strokeWidth="3"
      />
      <path
        d="M232 566L212 604L248 568"
        fill="#fff"
        stroke={ink}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <ellipse cx="250" cy="500" rx="36.5" ry="70.5" fill="#fff" />
      <VText x={250} y={452} size={22} lines={["あるにゃ！"]} />
    </svg>
  );
}

/* ── 냐키 해설(준비 중) ──────────────────────────────────────────────────── */

// 0 인사만 · 1 내 질문 · 2 쓰는 중 · 3 짧은 답 · 4 풀이 · 5 예문 · 6 단추 · 7 사라짐
const EXPLAIN_STEPS = [700, 900, 1100, 800, 1300, 1000, 3600, 600] as const;
const EXPLAIN_LAST = 6;

export function ExplainChatDemo({ className }: { className?: string }) {
  const { ref, phase } = useScene<HTMLDivElement>(EXPLAIN_STEPS, EXPLAIN_LAST);
  const live = phase < 7;
  const nyaki =
    "mr-auto w-fit max-w-[88%] rounded-[18px] rounded-bl-[6px] bg-[var(--mk-card)] px-4 py-2.5";
  return (
    <div
      ref={ref}
      role="img"
      aria-label="냐키 해설 예시: 降りそう가 무슨 뜻인지 물으면 냐키가 '(비가) 내릴 것 같다'는 뜻이라고 답하고, 降る에 そう를 붙이는 방법과 예문을 보여 준다."
      className={cn(
        "flex h-[420px] flex-col overflow-hidden rounded-[24px] border border-[var(--mk-line)] bg-[var(--mk-soft)]",
        className,
      )}
    >
      <div
        aria-hidden
        className="flex shrink-0 items-center justify-center gap-2 border-b border-[var(--mk-line)] py-3 text-[14px] font-medium"
      >
        <CatHead
          className="size-5 text-[var(--mk-ink)]"
          eyeClass="fill-[var(--mk-soft)] stroke-[var(--mk-soft)]"
        />
        냐키 해설
      </div>
      <div
        aria-hidden
        className={cn(
          "flex min-h-0 flex-1 flex-col justify-end overflow-hidden px-4 pb-4 text-[15px] leading-relaxed transition-opacity duration-500",
          live ? "opacity-100" : "opacity-0",
        )}
        style={fadeTop("28px")}
      >
        <Appear show>
          <p className={nyaki}>모르는 문장을 보내 주면 풀어 주겠다냥.</p>
        </Appear>
        <Appear show={phase >= 1} className="flex justify-end pt-2">
          <p className="max-w-[80%] rounded-[18px] rounded-br-[6px] bg-[var(--mk-ink)] px-4 py-2.5 text-[var(--mk-bg)]">
            <span lang="ja">降りそう</span>가 무슨 뜻이야?
          </p>
        </Appear>
        <Appear show={phase === 2} className="pt-2">
          <p className={cn(nyaki, "py-3.5 text-[var(--mk-faint)]")}>
            <Dots />
          </p>
        </Appear>
        <Appear show={phase >= 3} className="pt-2">
          <p className={nyaki}>
            &lsquo;(비가) 내릴 것 같다&rsquo;는 뜻이다냥. 하늘이 흐릴 때 자주
            쓴다냥.
          </p>
        </Appear>
        <Appear show={phase >= 4} className="pt-1.5">
          <div className={cn(nyaki, "w-[88%] py-3")}>
            <p lang="ja" className="text-[19px] font-medium">
              降り<span className="mk-hl">そう</span>だ
            </p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[14px]">
              <dt lang="ja" className="font-medium">
                降る
              </dt>
              <dd className="text-[var(--mk-sub)]">
                <span lang="ja">ふる</span> · 내리다
              </dd>
              <dt lang="ja" className="font-medium">
                ＋そう
              </dt>
              <dd className="text-[var(--mk-sub)]">~할 것 같다</dd>
            </dl>
          </div>
        </Appear>
        <Appear show={phase >= 5} className="pt-1.5">
          <p className={cn(nyaki, "text-[14px]")}>
            <span lang="ja">泣きそう</span> 울 것 같다 ·{" "}
            <span lang="ja">落ちそう</span> 떨어질 것 같다
          </p>
        </Appear>
        <Appear show={phase >= 6} className="flex flex-wrap gap-1.5 pt-2.5">
          <span className="rounded-full bg-[var(--mk-ink)] px-3 py-1.5 text-[13px] text-[var(--mk-bg)]">
            <span lang="ja">降る</span> 단어장에 추가
          </span>
          <span className="rounded-full border border-[var(--mk-line-strong)] bg-[var(--mk-card)] px-3 py-1.5 text-[13px] text-[var(--mk-sub)]">
            예문 더 보기
          </span>
        </Appear>
      </div>
    </div>
  );
}

/* ── 단어 채우기(준비 중) ────────────────────────────────────────────────── */

// 0 빈 칸 · 1 ふ · 2 ふる · 3 降る · 4 채우는 중 · 5 읽는 법 · 6 뜻 · 7 예문 · 8 예문 뜻
// 9 추가함 · 10 사라짐
const FILL_STEPS = [
  800, 300, 300, 600, 1300, 280, 280, 280, 700, 2900, 600,
] as const;
const FILL_LAST = 9;

export function AutoFillDemo({ className }: { className?: string }) {
  const { ref, phase } = useScene<HTMLDivElement>(FILL_STEPS, FILL_LAST);
  const filling = phase === 4;
  const word =
    phase === 0 ? "" : phase === 1 ? "ふ" : phase === 2 ? "ふる" : "降る";
  const composing = phase === 1 || phase === 2;
  return (
    <div
      ref={ref}
      role="img"
      aria-label="단어 채우기 예시: 단어 칸에 降る를 쓰면 냐키가 읽는 법 ふる, 뜻 '(비 · 눈이) 내리다', 예문 雨が降りそうだ와 그 뜻을 채운다."
      className={cn(
        "flex h-[420px] flex-col rounded-[24px] border border-[var(--mk-line)] bg-[var(--mk-card)] p-5",
        className,
      )}
    >
      <div
        aria-hidden
        className={cn(
          "flex h-full flex-col transition-opacity duration-500",
          phase === 10 ? "opacity-0" : "opacity-100",
        )}
      >
        <p className="flex items-center justify-between text-[13px] text-[var(--mk-faint)]">
          <span>단어 추가</span>
          <span>애니 표현</span>
        </p>
        <dl className="mt-4 flex flex-col gap-2.5">
          <Field label="단어">
            <span
              lang="ja"
              className={cn(
                composing && "underline decoration-dotted underline-offset-4",
              )}
            >
              {word}
            </span>
            {phase <= 3 ? (
              <span className="mk-caret ml-px inline-block h-[1.1em] w-[1.5px] bg-[var(--mk-ink)]" />
            ) : null}
          </Field>
          <Field label="읽는 법" filling={filling}>
            {phase >= 5 ? (
              <span lang="ja" className="mk-fill">
                ふる
              </span>
            ) : null}
          </Field>
          <Field label="뜻" filling={filling}>
            {phase >= 6 ? (
              <span className="mk-fill">(비 · 눈이) 내리다</span>
            ) : null}
          </Field>
          <Field label="예문" filling={filling}>
            {phase >= 7 ? (
              <span lang="ja" className="mk-fill">
                雨が降りそうだ
              </span>
            ) : null}
          </Field>
          <Field label="예문 뜻" filling={filling}>
            {phase >= 8 ? (
              <span className="mk-fill">비가 올 것 같다</span>
            ) : null}
          </Field>
        </dl>
        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <span className="flex items-center gap-2 text-[13px] text-[var(--mk-sub)]">
            {phase >= 4 && phase <= 8 ? (
              <>
                냐키가 채우는 중 <Dots className="text-[var(--mk-faint)]" />
              </>
            ) : phase >= 9 ? (
              "다 채웠어요"
            ) : (
              "단어만 쓰면 나머지는 냐키가"
            )}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[14px] transition-colors duration-300",
              phase >= 9
                ? "bg-[var(--mk-ink)] text-[var(--mk-bg)]"
                : "bg-[var(--mk-chip)] text-[var(--mk-faint)]",
            )}
          >
            {phase >= 9 ? (
              <>
                <svg viewBox="0 0 20 20" aria-hidden className="size-4">
                  <path
                    d="M4.8 10.6l3.4 3.2 7-7.4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                추가했어요
              </>
            ) : (
              "단어장에 추가"
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  filling = false,
  children,
}: {
  label: string;
  filling?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-3">
      <dt className="text-[13px] text-[var(--mk-sub)]">{label}</dt>
      <dd
        className={cn(
          "flex h-10 items-center overflow-hidden whitespace-nowrap rounded-[10px] border border-[var(--mk-line)] bg-[var(--mk-bg)] px-3 text-[15px]",
          filling && "mk-shimmer",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

/* ── 입양권 · AI 티켓 ─────────────────────────────────────────────────────── */

/** 냐키 입양권 — 발권기에서 아래로 나오고 '무료' 도장이 찍힌다. 누르면 바로 입양(시작). */
export function AdoptTicket({
  href,
  label,
  className,
}: {
  href: string;
  label: string;
  className?: string;
}) {
  const [ref, inView] = useInView<HTMLDivElement>(0.4);
  return (
    <div
      ref={ref}
      className={cn(
        "relative mx-auto w-full max-w-[440px]",
        inView && "is-visible",
        className,
      )}
    >
      {/* 발권기 입구 */}
      <div
        aria-hidden
        className="relative z-10 h-[14px] rounded-full bg-[var(--mk-ink)]"
      />
      <div className="-mt-[7px] overflow-hidden px-[14px] pb-8 pt-[7px]">
        <div className="mk-ticket-out">
          <Link
            href={href}
            aria-label={`냐키 입양권 — 입양비 0원. ${label}`}
            className="mk-ticket mk-frame relative flex rounded-[16px] border border-[var(--mk-line-strong)] bg-[var(--mk-card)] text-[var(--mk-ink)]"
          >
            <div className="min-w-0 flex-1 px-5 py-5 sm:px-6">
              <p className="whitespace-nowrap text-[10px] tracking-[0.2em] text-[var(--mk-faint)] sm:text-[11px] sm:tracking-[0.28em]">
                ADOPTION TICKET
              </p>
              <p className="mk-title mt-1 text-[28px] leading-tight sm:text-[32px]">
                냐키 입양권
              </p>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
                <dt className="text-[var(--mk-faint)]">입양비</dt>
                <dd>0원</dd>
                <dt className="text-[var(--mk-faint)]">기간</dt>
                <dd>평생</dd>
                <dt className="text-[var(--mk-faint)]">포함</dt>
                <dd>단어장 · 복습 · 통계 · 맥 앱</dd>
              </dl>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--mk-ink)] px-4 py-2 text-[14px] font-medium text-[var(--mk-bg)]">
                {label} <span aria-hidden>→</span>
              </span>
            </div>
            <div className="relative flex w-[34%] flex-col items-center justify-center border-l-2 border-dashed border-[var(--mk-line-strong)] px-2 py-4">
              <TicketNotch side="top" />
              <TicketNotch side="bottom" />
              <CatPic pose="loaf" className="w-full" />
              <p className="mt-1 text-[11px] tabular-nums tracking-wider text-[var(--mk-faint)]">
                No. 0001
              </p>
            </div>
            <span
              aria-hidden
              className="mk-stamp mk-title absolute right-[34%] top-3 grid size-[56px] translate-x-1/2 place-items-center rounded-full border-2 border-[var(--mk-ink)] bg-[var(--mk-card)] text-[16px] text-[var(--mk-ink)] sm:size-[64px] sm:text-[18px]"
            >
              무료
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}

/** 표 가운데 점선 위아래의 반원 홈 — 바탕색으로 칠해 표가 파인 것처럼 보인다. */
function TicketNotch({ side }: { side: "top" | "bottom" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute -left-[10px] size-[18px] rounded-full border border-[var(--mk-line-strong)] bg-[var(--mk-notch,var(--mk-soft))]",
        side === "top"
          ? "-top-[10px] [clip-path:inset(calc(50%+1px)_0_0_0)]"
          : "-bottom-[10px] [clip-path:inset(0_0_calc(50%+1px)_0)]",
      )}
    />
  );
}

/** AI 티켓 세 장 — 화면에 들어오면 한 장씩 부채꼴로 펼쳐진다. */
export function AiTickets({ className }: { className?: string }) {
  const [ref, inView] = useInView<HTMLDivElement>(0.4);
  const fan = [
    { x: "-56%", r: "-10deg", delay: 250 },
    { x: "0%", r: "0deg", delay: 420 },
    { x: "56%", r: "10deg", delay: 590 },
  ];
  return (
    <div
      ref={ref}
      aria-hidden
      className={cn(
        "relative flex h-[130px] items-center justify-center",
        inView && "is-visible",
        className,
      )}
    >
      {fan.map((ticket) => (
        <div
          key={ticket.x}
          className="mk-fan absolute w-[136px] sm:w-[156px]"
          style={
            {
              "--mk-x": ticket.x,
              "--mk-r": ticket.r,
              "--mk-fan-delay": `${ticket.delay}ms`,
            } as CSSProperties
          }
        >
          <div className="mk-frame flex overflow-hidden rounded-[10px] border border-[var(--mk-line-strong)] bg-[var(--mk-card)]">
            <div className="min-w-0 flex-1 px-2.5 py-2.5 sm:px-3">
              <p className="text-[9px] tracking-[0.24em] text-[var(--mk-faint)]">
                AI TICKET
              </p>
              <p className="mk-title text-[17px] leading-tight">AI 티켓</p>
              <p className="whitespace-nowrap text-[10px] text-[var(--mk-sub)] sm:text-[11px]">
                해설 · 채우기 1번
              </p>
            </div>
            <div className="grid w-[28px] place-items-center border-l border-dashed border-[var(--mk-line-strong)] sm:w-[34px]">
              <CatHead
                className="size-4 text-[var(--mk-ink)]"
                eyeClass="fill-[var(--mk-card)] stroke-[var(--mk-card)]"
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── 맥 화면 녹화 허용 ───────────────────────────────────────────────────────
   시스템 설정의 "화면 및 시스템 오디오 녹화" 목록을 흉내 낸 그림 — 냐키 스위치를 켜고, 맥이 묻는
   창에서 "종료 후 다시 열기". 내 맥 화면을 찍으면 다른 앱 · 개인 화면이 들어가서 그림으로 그린다.
   다른 앱은 이름 없는 회색 아이콘이다. */

// 0 냐키 꺼짐 · 1 냐키 켜짐 · 2 다시 열기 창 · 3 사라짐
const PERMISSION_STEPS = [1500, 1200, 2800, 600] as const;
const PERMISSION_LAST = 1;

export function ScreenPermissionDemo({ className }: { className?: string }) {
  const { ref, phase } = useScene<HTMLDivElement>(
    PERMISSION_STEPS,
    PERMISSION_LAST,
  );
  const on = phase >= 1 && phase < 3;
  const asking = phase === 2;
  return (
    <div
      ref={ref}
      role="img"
      aria-label="화면 녹화 설정 예시: 시스템 설정의 화면 및 시스템 오디오 녹화 목록에서 냐키 스위치를 켜고, 맥이 묻는 창에서 '종료 후 다시 열기'를 누른다."
      className={cn(
        "relative overflow-hidden rounded-[20px] border border-[var(--mk-line)] bg-[var(--mk-soft)]",
        className,
      )}
    >
      <div aria-hidden className="px-5 pb-6 pt-4">
        <div className="flex items-center gap-1.5">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="size-2.5 rounded-full bg-[var(--mk-line-strong)]"
            />
          ))}
          <span className="ml-3 text-[14px] font-medium">
            화면 및 시스템 오디오 녹화
          </span>
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-[var(--mk-sub)]">
          아래 앱이 화면을 기록하도록 허용합니다.
        </p>
        <ul className="mt-2.5 overflow-hidden rounded-[12px] border border-[var(--mk-line)] bg-[var(--mk-card)] text-[14px]">
          <PermissionRow icon={<PlainAppIcon shape="circle" />} on>
            <span className="h-2 w-16 rounded-full bg-[var(--mk-line-strong)]" />
          </PermissionRow>
          <PermissionRow icon={<PlainAppIcon shape="square" />} on>
            <span className="h-2 w-12 rounded-full bg-[var(--mk-line-strong)]" />
          </PermissionRow>
          <PermissionRow
            icon={
              <span className="grid size-7 place-items-center rounded-[8px] border border-[var(--mk-line)] bg-[var(--mk-soft)]">
                <CatHead
                  className="size-[18px] text-[var(--mk-ink)]"
                  eyeClass="fill-[var(--mk-soft)] stroke-[var(--mk-soft)]"
                />
              </span>
            }
            on={on}
            mark
          >
            냐키
          </PermissionRow>
          <li className="flex gap-4 border-t border-[var(--mk-line)] px-3.5 py-1.5 text-[15px] text-[var(--mk-faint)]">
            <span>+</span>
            <span>−</span>
          </li>
        </ul>
      </div>

      <div
        aria-hidden
        className={cn(
          "absolute inset-0 grid place-items-center bg-black/15 px-6 transition-opacity duration-300 motion-reduce:transition-none",
          asking ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        <div
          className={cn(
            "mk-frame w-full max-w-[260px] rounded-[16px] border border-[var(--mk-line)] bg-[var(--mk-card)] px-5 pb-4 pt-5 text-center transition-transform duration-300 motion-reduce:transition-none",
            asking ? "scale-100" : "scale-95",
          )}
        >
          <CatHead
            className="mx-auto size-8 text-[var(--mk-ink)]"
            eyeClass="fill-[var(--mk-card)] stroke-[var(--mk-card)]"
          />
          <p className="mt-2.5 text-[13px] font-medium leading-snug">
            냐키를 종료하고 다시 열어야
            <br />
            화면을 녹화할 수 있어요
          </p>
          <span className="mt-4 block rounded-[8px] bg-[var(--mk-ink)] py-1.5 text-[13px] text-[var(--mk-bg)]">
            종료 후 다시 열기
          </span>
          <span className="mt-1.5 block rounded-[8px] bg-[var(--mk-chip)] py-1.5 text-[13px] text-[var(--mk-sub)]">
            나중에
          </span>
        </div>
      </div>
    </div>
  );
}

/** 화면 녹화 목록의 한 줄 — 아이콘 · 이름 · 스위치. mark면 옅게 칠해 눈이 가게. */
function PermissionRow({
  icon,
  on,
  mark = false,
  children,
}: {
  icon: ReactNode;
  on: boolean;
  mark?: boolean;
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex items-center gap-3 border-t border-[var(--mk-line)] px-3.5 py-2.5 first:border-t-0",
        mark && "bg-[var(--mk-chip)] font-medium",
      )}
    >
      {icon}
      <span className="flex min-w-0 flex-1 items-center">{children}</span>
      <span
        className={cn(
          "relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors duration-300 motion-reduce:transition-none",
          on ? "bg-[var(--mk-ink)]" : "bg-[var(--mk-line-strong)]",
        )}
      >
        <span
          className={cn(
            "absolute top-[2px] size-[18px] rounded-full bg-[var(--mk-card)] shadow-sm transition-[left] duration-300 motion-reduce:transition-none",
            on ? "left-[18px]" : "left-[2px]",
          )}
        />
      </span>
    </li>
  );
}

/** 이름 없는 다른 앱 아이콘 — 회색 칸에 동그라미나 네모. */
function PlainAppIcon({ shape }: { shape: "circle" | "square" }) {
  return (
    <span className="grid size-7 place-items-center rounded-[8px] border border-[var(--mk-line)] bg-[var(--mk-soft)]">
      <span
        className={cn(
          "size-3 border-[1.5px] border-[var(--mk-faint)]",
          shape === "circle" ? "rounded-full" : "rounded-[3px]",
        )}
      />
    </span>
  );
}
