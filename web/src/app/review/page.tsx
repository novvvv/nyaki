"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { CatEarsMark } from "@/components/cat-ears-mark";
import { IndexLabel, SleepingNyaki } from "@/components/minimal-ui";
import { ProgressBand } from "@/components/progress-band";
import { Chevron, ItemIcon } from "@/components/tree-icons";
import { PrimaryButton, SubtleButton } from "@/components/ui";
import {
  fetchDueCounts,
  fetchDueWords,
  pushGrades,
  pushGradesBeacon,
  setClozeNoteBookmark,
  type ClozeSegment,
  type DueCard,
  type DueCounts,
  type ReviewGrade,
  type ReviewGradeItem,
} from "@/lib/api-client";
import {
  BLANK_FILL,
  parseInline,
  toBlocks,
  type ClozePiece,
  type TableRow,
} from "@/lib/cloze";
import { useAppMode } from "@/lib/app-mode";
import { useNyakiImage } from "@/lib/nyaki-skin";
import { useSiteSkin } from "@/lib/site-skin";
import { formatDelay, loadShowDelays, loadSkin, shuffled } from "@/lib/review";
import { cn } from "@/lib/utils";
import { useVocab } from "@/lib/vocab-store";

type Phase = "setup" | "session" | "done";

// review-screen — 앱에서는 위 바 · 탭 바를 뺀 높이로 바꾼다(globals.css).
const SCREEN = "review-screen min-h-[calc(100vh-4rem)]";
// 서버 /v1/review/due의 상한과 같다. 실제 출제량은 하루 한도(마이페이지)와
// 오늘 due인 단어 수가 정한다 — 이 값은 그 위에 얹힌 안전장치일 뿐이다.
const MAX_COUNT = 9999;

/**
 * 단어 카드의 앞면. 무엇을 보고 떠올릴지는 종류가 정한다.
 * 빈칸 카드는 문장 자체를 그려야 해서 ClozeText가 따로 맡는다.
 */
function front(card: DueCard): string {
  const word = card.word;
  if (!word) return "";
  return card.kind === "recall" ? word.meaning : word.term;
}

/** 단어 카드의 뒷면 — 앞면이 물은 것의 답. */
function back(card: DueCard): string {
  const word = card.word;
  if (!word) return "";
  return card.kind === "recall" ? word.term : word.meaning;
}

/**
 * 빈칸 문장. 뒤집기 전에는 묻는 자리를 가리고, 뒤집으면 **그 자리에** 답을 넣는다.
 * 문장을 두 벌 늘어놓지 않는 이유는 그게 사용자가 보려는 것이기 때문이다.
 *
 * 표가 있으면 글과 표로 나눠 그린다. 표는 서버 조각에 걸쳐 오므로 조각에서 읽는다
 * (lib/cloze의 toBlocks).
 */
function ClozeText({
  segments,
  revealed,
}: {
  segments: ClozeSegment[];
  revealed: boolean;
}) {
  return (
    <>
      {toBlocks(segments).map((block, index) =>
        block.kind === "text" ? (
          <ClozePieces
            key={index}
            segments={block.pieces}
            revealed={revealed}
          />
        ) : (
          <ClozeTable
            key={index}
            header={block.header}
            rows={block.rows}
            revealed={revealed}
          />
        ),
      )}
    </>
  );
}

function ClozePieces({
  segments,
  revealed,
}: {
  segments: ClozePiece[];
  revealed: boolean;
}) {
  return (
    <span>
      {segments.map((segment, index) =>
        segment.blank ? (
          <span
            key={index}
            className={cn(
              "underline decoration-taupe underline-offset-[6px]",
              revealed ? "font-semibold text-ink" : "text-ink/25",
            )}
          >
            {revealed ? (
              <Marked text={segment.text} />
            ) : segment.hint ? (
              ` ${segment.hint} `
            ) : (
              BLANK_FILL
            )}
          </span>
        ) : (
          <Marked key={index} text={segment.text} />
        ),
      )}
    </span>
  );
}

/** 빈칸 노트 속 표. 문장은 가운데 정렬이어도 칸 안은 왼쪽부터 읽는다. */
function ClozeTable({
  header,
  rows,
  revealed,
}: {
  header: TableRow | null;
  rows: TableRow[];
  revealed: boolean;
}) {
  // 빈 칸도 높이를 갖게 공백 한 칸을 넣는다 — 안 넣으면 행이 납작해진다.
  const cell = (pieces: ClozePiece[]) =>
    pieces.length > 0 ? (
      <ClozePieces segments={pieces} revealed={revealed} />
    ) : (
      " "
    );

  return (
    <table className="mx-auto my-4 border-collapse text-left">
      {header ? (
        <thead>
          <tr>
            {header.map((pieces, index) => (
              <th
                key={index}
                className="border border-taupe bg-subtle/60 px-3 py-1.5 align-top font-semibold"
              >
                {cell(pieces)}
              </th>
            ))}
          </tr>
        </thead>
      ) : null}
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {row.map((pieces, index) => (
              <td
                key={index}
                className="border border-taupe px-3 py-1.5 align-top font-normal"
              >
                {cell(pieces)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * 굵게·형광 마커를 푼다.
 *
 * 서버는 `{{cN::}}`만 보고 문장을 자르므로 `**굵게**`는 조각 안의 글자로 그대로
 * 온다. 여기서 안 풀면 시험 화면에 별표가 그대로 보인다. 편집 화면의 미리보기와
 * 같은 파서를 쓴다.
 */
function Marked({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((token, index) => (
        <span
          key={index}
          className={cn(
            token.bold && "font-semibold",
            token.highlight && "bg-highlight",
            token.underline && "underline decoration-1 underline-offset-[3px]",
          )}
        >
          {token.text}
        </span>
      ))}
    </>
  );
}

const SELECTION_KEY = "nyaki.review.books";

/** 마지막으로 고른 단어장. 브라우저에만 남는 편의값이라 실패는 무시한다. */
function loadSelection(): string[] | null {
  try {
    const raw = window.localStorage.getItem(SELECTION_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return Array.isArray(parsed)
      ? parsed.filter((v) => typeof v === "string")
      : null;
  } catch {
    return null;
  }
}

function saveSelection(ids: string[]) {
  try {
    window.localStorage.setItem(SELECTION_KEY, JSON.stringify(ids));
  } catch {
    // 사생활 보호 모드 등에서 막힐 수 있다. 저장 못 해도 동작에는 지장 없다.
  }
}

const COLLAPSED_KEY = "nyaki.review.collapsedFolders";

/** 단어장 목록에서 접어 둔 폴더. 사이드바와 따로 기억한다 — 쓰임이 다르다. */
function loadCollapsedFolders(): string[] {
  try {
    const raw = window.localStorage.getItem(COLLAPSED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function saveCollapsedFolders(ids: string[]) {
  try {
    window.localStorage.setItem(COLLAPSED_KEY, JSON.stringify(ids));
  } catch {
    // 사생활 보호 모드 등에서 막힐 수 있다. 기억 못 해도 동작에는 지장 없다.
  }
}

/** 빈칸 문장의 글자 수. 크기를 정하는 데 쓴다. */
function clozeLength(card: DueCard): number {
  return (card.cloze?.segments ?? []).reduce(
    (sum, segment) => sum + segment.text.length,
    0,
  );
}

/** 진행 줄에 붙는 종류 표시. 기본 카드에는 붙이지 않는다. */
function kindLabel(card: DueCard): string | null {
  if (card.sourceType === "cloze") return "빈칸";
  // recall은 더 이상 만들 수 없지만, 예전에 켜뒀던 단어장의 카드가 서버에 남아
  // 있을 수 있다. 오면 제대로 그린다.
  if (card.kind === "recall") return "뜻 → 단어";
  return null;
}

/**
 * 노트 스킨의 줄 상자. 모든 줄이 이 크기·높이로 글씨 밑선 자리를 잡는다.
 *
 * 줄 높이가 같아도 글자 크기가 다르면 밑선 자리가 달라진다(큰 글씨일수록
 * 아래로 내려간다). 그래서 줄 상자는 늘 이 크기로 두고, 보이는 글씨는 안쪽
 * NoteText가 제 크기로 이 밑선에 얹힌다. 크기가 달라도 글씨가 모두 노트 줄
 * 바로 위에 앉는다. globals.css의 .note-lines 참고.
 */
const NOTE_LINE = "text-[15px] leading-8";

/**
 * 보이는 글씨. 줄 높이를 1로 둬서 줄 상자를 키우지 않는다 — 키우면 그 아래
 * 줄이 전부 몇 px씩 밀려 노트 줄과 어긋난다.
 *
 * leading-none은 **뒤에** 둔다. cn(tailwind-merge)은 글자 크기 클래스가 뒤에
 * 오면 앞의 줄 높이 클래스를 지운다.
 */
function NoteText({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <span className={cn(className, "leading-none")}>{children}</span>;
}

/**
 * 문장 속 빈칸 — 노트 줄 위에 진하게 그은 밑줄.
 *
 * 글씨가 아니라 줄 상자 위쪽에 맞춰 놓고(align-top) 높이를 정해서 밑줄이
 * 노트 줄과 정확히 겹친다. 글씨 기준으로 놓으면 글꼴·브라우저마다 몇 px씩
 * 어긋난다. 27px은 줄 상자 위에서 노트 줄(26~27px)까지의 거리다.
 */
function NoteBlank({ children }: { children?: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-block h-[27px] min-w-20 border-b-[1.5px] border-ink/50 px-1 text-center align-top",
        NOTE_LINE,
      )}
    >
      {children}
    </span>
  );
}

/** 노트 스킨의 빈칸 문장. ClozeText와 같되 빈칸을 노트 줄 위의 밑줄로 그린다. */
function NoteCloze({
  segments,
  revealed,
  size,
}: {
  segments: ClozePiece[];
  revealed: boolean;
  /** 문장 글자 크기. 빈칸 안의 글씨도 같은 크기로 쓴다. */
  size: string;
}) {
  return (
    <>
      {segments.map((segment, index) =>
        !segment.blank ? (
          <Marked key={index} text={segment.text} />
        ) : revealed ? (
          // 답은 줄바꿈이 될 수 있어서 칸에 가두지 않고 글씨 밑줄로 긋는다.
          // 3.5px은 글씨 밑선에서 노트 줄까지의 거리다.
          <span
            key={index}
            className="font-semibold underline decoration-ink/50 decoration-[1.5px] underline-offset-[3.5px]"
          >
            <Marked text={segment.text} />
          </span>
        ) : (
          <NoteBlank key={index}>
            {segment.hint ? (
              <NoteText className={cn(size, "font-normal text-ink/30")}>
                {segment.hint}
              </NoteText>
            ) : null}
          </NoteBlank>
        ),
      )}
    </>
  );
}

/**
 * 노트 스킨의 표. 가로줄은 노트 줄을 그대로 쓰고 세로줄과 양옆 테두리만
 * 긋는다 — 한 행이 노트 한 줄이다. 칸 안 글이 길어 줄이 바뀌면 그 행이 두 줄을
 * 차지한다.
 *
 * 가로줄을 진하게 긋지 않는 이유는 빈칸이다. 빈칸은 노트 줄 위의 진한 밑줄이라
 * 가로줄까지 진하면 빈칸이 묻힌다. 제목 행은 줄 대신 옅은 바탕으로 가른다.
 *
 * 행 상자는 노트 줄보다 6px 아래에서 시작한다(.note-lines의 위 여백). 세로줄이
 * 노트 줄에서 노트 줄까지 닿게 표를 6px 올리고, 칸 안 글씨는 6px 내려 제자리에
 * 둔다. relative라 자리는 그대로여서 아래 줄이 밀리지 않는다.
 */
function NoteTable({
  header,
  rows,
  revealed,
  size,
}: {
  header: TableRow | null;
  rows: TableRow[];
  revealed: boolean;
  size: string;
}) {
  const cell = (pieces: ClozePiece[], index: number, head: boolean) => {
    const Cell = head ? "th" : "td";
    return (
      <Cell
        key={index}
        className={cn(
          NOTE_LINE,
          "px-3 text-left align-top",
          index > 0 && "border-l border-ink/30",
          head ? "bg-ink/[0.05] font-semibold" : "font-medium",
        )}
      >
        <span className="relative top-1.5">
          {/* 빈 칸도 높이를 갖게 공백 한 칸 — 안 넣으면 행이 납작해진다. */}
          {pieces.length > 0 ? (
            <NoteText className={size}>
              <NoteCloze segments={pieces} revealed={revealed} size={size} />
            </NoteText>
          ) : (
            " "
          )}
        </span>
      </Cell>
    );
  };

  return (
    // 칸 폭은 고정이다(table-fixed) — 글에 맞춰 늘면 답을 열 때 표가 출렁인다.
    <table className="relative -top-1.5 w-full table-fixed border-separate border-spacing-0 border-x border-ink/30">
      {header ? (
        <thead>
          <tr>{header.map((pieces, index) => cell(pieces, index, true))}</tr>
        </thead>
      ) : null}
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {row.map((pieces, index) => cell(pieces, index, false))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * 노트 스킨의 문제 영역. 누르면 뒤집힌다 — 기본 스킨의 카드 영역과 같다.
 *
 * 줄 친 영역이 글 길이와 상관없이 남은 높이를 다 채운다. `<button>`으로 감싸면
 * Safari에서 안쪽이 글 폭만큼 줄어들어 줄이 잘려 보여서, 줄 배경을 이 상자에
 * 직접 깔고 버튼 역할만 준다. 스페이스·엔터는 화면 전체에서 따로 받는다.
 *
 * 줄 상자의 높이와 위아래 간격은 모두 줄 간격(2rem)의 배수다. 하나라도
 * 어긋나면 그 아래 글씨가 줄 사이에 뜬다.
 */
function NoteSheet({
  card,
  flipped,
  onFlip,
}: {
  card: DueCard;
  flipped: boolean;
  onFlip: () => void;
}) {
  const word = card.word;
  const recall = card.kind === "recall";
  const reading = word?.pronunciation ? (
    <NoteText className="text-ink/60">{word.pronunciation}</NoteText>
  ) : null;

  if (card.cloze) {
    const size =
      clozeLength(card) > 160
        ? "text-base"
        : clozeLength(card) > 60
          ? "text-lg"
          : "text-xl";
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onFlip}
        className="note-lines my-6 flex-1 cursor-pointer font-serif text-ink"
      >
        {toBlocks(card.cloze.segments).map((block, index) =>
          block.kind === "text" ? (
            <p key={index} className={NOTE_LINE}>
              <NoteText className={cn(size, "whitespace-pre-wrap font-medium")}>
                <NoteCloze
                  segments={block.pieces}
                  revealed={flipped}
                  size={size}
                />
              </NoteText>
            </p>
          ) : (
            <NoteTable
              key={index}
              header={block.header}
              rows={block.rows}
              revealed={flipped}
              size={size}
            />
          ),
        )}
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onFlip}
      className="note-lines my-6 flex-1 cursor-pointer font-serif text-ink"
    >
      {/* 카드 사진(유료) — 앞뒤 모두. 높이를 줄 간격(2rem)의 배수로 둬야 아래 글씨가 줄에 맞는다. */}
      {word?.photoUrl ? (
        <div className="mb-8 h-40">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={word.photoUrl}
            alt=""
            className="h-full w-auto max-w-full rounded-xl object-contain"
          />
        </div>
      ) : null}
      <p className={NOTE_LINE}>
        <NoteText className="whitespace-pre-wrap text-[22px] font-semibold">
          {front(card)}
        </NoteText>
      </p>

      {/* 발음은 단어 바로 아래 줄. 뒤집기 전에도 줄을 비워 둬서 뒤집을 때
          빈칸이 밀려나지 않게 한다. 거꾸로 묻는 카드는 발음이 답 쪽이라 답 아래에 둔다. */}
      {reading && !recall ? (
        <p className={cn(NOTE_LINE, "h-8")}>{flipped ? reading : null}</p>
      ) : null}

      {/* 답 칸 — 줄마다 노트 줄 위에 진한 밑줄을 긋는다. 답이 길어 여러 줄이
          되어도 줄마다 그어진다. 위치는 NoteBlank와 같다(줄 상자 위에서 25.5~27px). */}
      <p
        className={cn(
          NOTE_LINE,
          "min-h-8 w-fit min-w-36 pr-2",
          "bg-[linear-gradient(to_bottom,transparent_25.5px,var(--nyaki-blank-line)_25.5px_27px,transparent_27px)] bg-size-[100%_2rem]",
        )}
      >
        {flipped ? (
          <NoteText className="text-lg font-semibold">{back(card)}</NoteText>
        ) : null}
      </p>

      {reading && recall && flipped ? (
        <p className={NOTE_LINE}>{reading}</p>
      ) : null}

      {flipped && word?.example ? (
        <p className={cn(NOTE_LINE, "mt-8")}>
          <NoteText className="text-lg text-ink/75">{word.example}</NoteText>
        </p>
      ) : null}
      {flipped && word?.exampleMeaning ? (
        <p className={NOTE_LINE}>
          <NoteText className="text-base text-ink/60">
            {word.exampleMeaning}
          </NoteText>
        </p>
      ) : null}
    </div>
  );
}

/** 저장 버튼이 가리키는 것 — 단어 카드는 단어, 빈칸 카드는 노트. */
function saveKey(card: DueCard): string {
  return card.cloze
    ? `note:${card.cloze.noteId}`
    : `word:${card.word?.id ?? card.id}`;
}

/**
 * 단축키 표시 — 마우스 · 트랙패드가 있는 화면에서만 보인다. 이미 있는 단축키
 * (스페이스 · 엔터로 뒤집기, ← 모름, → 외움)를 알려 줄 뿐이다. 읽기 프로그램에는
 * 버튼 이름만 읽히게 숨긴다.
 */
function Keycap({ children }: { children: React.ReactNode }) {
  return (
    <kbd
      aria-hidden
      className="hidden min-w-6 items-center justify-center rounded-md border border-current/25 px-1.5 py-0.5 font-sans text-xs font-normal leading-none opacity-70 pointer-fine:inline-flex"
    >
      {children}
    </kbd>
  );
}

/**
 * 미니멀 스킨의 체크 상자 — 고른 줄은 채우고, 폴더 안 일부만 골랐으면 가로줄.
 * 모양뿐이다. 이름과 눌림 상태(aria-pressed)는 감싼 버튼이 진다.
 */
function CheckMark({ state }: { state: "on" | "some" | "off" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-3.5 shrink-0 place-items-center border",
        state === "on"
          ? "border-ink bg-ink text-cream"
          : state === "some"
            ? "border-ink text-ink"
            : "border-ink/35",
      )}
    >
      {state === "on" ? (
        <svg
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          className="size-2.5"
        >
          <path d="M2.5 6.2l2.3 2.3 4.7-5" />
        </svg>
      ) : state === "some" ? (
        <span className="h-px w-2 bg-current" />
      ) : null}
    </span>
  );
}

/** 앱의 테스트 시작 머리 — 오늘 화면과 같은 분홍 카드에 파이팅 냐키. */
function AppTestHeader({
  loading,
  dueCount,
}: {
  loading: boolean;
  dueCount: number;
}) {
  const nyaki = useNyakiImage();
  return (
    <section className="relative w-full overflow-hidden rounded-3xl border border-ink/80 bg-[#f7e9e9] text-left dark:bg-[#efd6d6]/15">
      <div className="relative z-10 flex min-h-[150px] flex-col justify-center p-5 pr-[44%]">
        <p className="text-sm text-ink/75">복습할 때가 된 단어</p>
        <p className="mt-2 text-4xl font-bold leading-none tracking-tight text-ink tabular-nums">
          {loading ? "–" : dueCount}
          <span className="ml-1 text-base font-semibold">개</span>
        </p>
        <p className="mt-3 text-balance text-sm leading-relaxed text-ink/75">
          {loading
            ? "단어를 세는 중이에요."
            : dueCount === 0
              ? "오늘은 복습할 단어가 없어요."
              : "모름 · 외움만 고르면 다음 복습일은 냐키가 정해요."}
        </p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={nyaki("fighting")}
        alt=""
        width={900}
        height={1206}
        className="pointer-events-none absolute -bottom-12 -right-3 w-[46%] max-w-[180px]"
      />
    </section>
  );
}

export default function ReviewPage() {
  const { getToken } = useAuth();
  const { wordBooks, folders, updateWord } = useVocab();

  const [phase, setPhase] = useState<Phase>("setup");
  // 앱에서는 카드 · 버튼을 둥근 앱 모양으로, 시작 화면 머리를 분홍 카드로 바꾼다.
  const appMode = useAppMode();
  // 화면 스킨 — 미니멀이면 브라우저 테스트(시작 · 문제 · 완료)를 작은 글씨의 노트 모양으로.
  const siteSkin = useSiteSkin();
  const nyaki = useNyakiImage();
  // 출제 개수. null은 "아직 안 건드림" = 고를 수 있는 걸 전부 낸다는 뜻이다.
  // 예전에는 "20"으로 고정해둬서 단어장을 더 켜도 20에 머물러 있었다.
  const [countText, setCountText] = useState<string | null>(null);
  const [queue, setQueue] = useState<DueCard[]>([]);
  // 진행 표시는 **카드 수** 기준이다. 학습 단계 때문에 한 카드가 세션 안에서
  // 여러 번 나오는데, 그때마다 분모가 늘면 "풀수록 늘어나는" 화면이 된다.
  const [sessionSize, setSessionSize] = useState(0);
  const [finished, setFinished] = useState(0);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  // 테스트 중 저장(즐겨찾기)한 것. 카드가 실어 온 값 위에 덮어 쓴다 — 누르자마자
  // 바뀌어 보이고, 세션 안에서 같은 단어가 다시 나와도 맞게 보이게.
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  // 단어장 목록에서 접어 둔 폴더. 초기값으로 읽는다(목록은 단어장을 받은 뒤 그려진다).
  const [collapsedFolders, setCollapsedFolders] =
    useState<string[]>(loadCollapsedFolders);
  const [result, setResult] = useState({ again: 0, good: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  // 복습 주기가 돌아온 카드. 시작 화면의 상한이자 그대로 세션의 출제 목록이 된다.
  const [due, setDue] = useState<DueCard[]>();
  const [shuffle, setShuffle] = useState(false);
  // 채점 버튼 위의 "즉시 / 10분" 표시. 마이페이지에서 켠 사람만 본다.
  // 초기값으로 읽는다 — 이펙트에서 읽으면 한 프레임 보였다가 사라진다.
  const [showDelays] = useState(loadShowDelays);
  // 테스트 화면 스킨. 마이페이지에서 고른다. 같은 이유로 초기값으로 읽는다.
  const [skin] = useState(loadSkin);
  // 단어장별 due 개수. /review/due(최대 200개)의 길이로 세면 201개부터 틀려서
  // 개수 전용 엔드포인트를 따로 부른다.
  const [counts, setCounts] = useState<DueCounts>();
  // 선택한 단어장. undefined면 "아직 안 정함" = 전체를 뜻한다.
  // 마지막 선택을 기억한다. 매번 같은 단어장을 고르는 사람이 대부분이다.
  // 초기값으로 읽는다 — 이펙트에서 setState하면 렌더가 두 번 돈다.
  const [selectedBookIds, setSelectedBookIds] = useState<string[] | undefined>(
    () => loadSelection() ?? undefined,
  );

  // 채점 결과는 세션이 끝날 때 한 번에 보낸다. 카드마다 보내면 30장에 30요청이
  // 되고, 매번 단어 전체를 재전송하게 된다. docs/ARCHITECTURE.md §4.5.
  // 화면을 다시 그리게 할 값이 아니라서 ref에 둔다.
  const pending = useRef<ReviewGradeItem[]>([]);
  const sent = useRef(false);

  const current = queue[index];
  // 고양이 표정 — 외움이면 happy, 모름이면 angry, 잠깐 뒤 normal로 돌아온다.
  const [mood, setMood] = useState<"normal" | "happy" | "angry">("normal");
  const moodTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(moodTimer.current), []);
  // 표정 그림을 미리 받아둔다 — 처음 채점할 때 그림이 늦게 떠서 표정이 안 바뀌는 일이 없게.
  useEffect(() => {
    for (const face of ["happy", "angry"] as const)
      new Image().src = nyaki(face);
  }, [nyaki]);

  // 단어장이 하나뿐이면 고를 이유가 없어 선택 줄을 숨긴다.
  const showBookPicker = wordBooks.length > 1;
  // 선택 목록의 묶음 — 폴더 순서대로, 빈 폴더는 빼고, 마지막에 폴더 밖 단어장.
  // 지워진 폴더를 가리키는 단어장도 폴더 밖으로 본다.
  const bookGroups = [
    ...folders.map((folder) => ({
      folder,
      books: wordBooks.filter((book) => book.folderId === folder.id),
    })),
    {
      folder: null,
      books: wordBooks.filter(
        (book) =>
          !book.folderId ||
          !folders.some((folder) => folder.id === book.folderId),
      ),
    },
  ].filter((group) => group.books.length > 0);
  // 아직 아무것도 안 고른 상태면 **오늘 낼 게 있는 단어장**만 켠다.
  // 0개짜리를 켜놔도 할 수 있는 게 없어 혼란만 준다.
  const selected = (
    selectedBookIds ??
    wordBooks
      .filter((book) => (counts?.byBook[book.id] ?? 0) > 0)
      .map((book) => book.id)
  ).filter((id) => wordBooks.some((book) => book.id === id));
  const isSelected = (bookId: string) =>
    !showBookPicker || selected.includes(bookId);

  // 화면에 보여줄 개수는 서버가 센 값이다(상한 없음).
  const dueCount = counts
    ? showBookPicker
      ? selected.reduce((sum, id) => sum + (counts.byBook[id] ?? 0), 0)
      : counts.total
    : 0;

  // 슬라이더 상한. 실제로 출제할 수 있는 건 받아둔 목록 안에서 선택한
  // 단어장에 속한 것까지다. **낼 게 없으면 0이다** — 전에는 최소 1로 올려서
  // 복습할 단어가 없는데도 "1개"가 적혀 있었다.
  const picked = (due ?? []).filter((card) => isSelected(card.wordBookId));
  const limit = Math.min(picked.length, MAX_COUNT);

  const parsed = countText === null ? NaN : Number.parseInt(countText, 10);
  const size =
    countText === null
      ? limit
      : Number.isNaN(parsed)
        ? 0
        : Math.min(Math.max(parsed, 1), limit);

  // 화면에 보이는 값은 **항상** 상한 안이다.
  //
  // 예전에는 "상한이 바뀔 때만" 입력값을 내렸는데, 처음부터 상한이 1인 채로
  // 기본값 20이 나중에 채워지는 순서라 보정이 걸리지 않았다. 1개뿐인데 20이
  // 적혀 있고 새로고침해야 고쳐지는 이유가 이것이었다.
  const countValue =
    countText !== null && Number.isNaN(parsed) ? countText : String(size);

  const flush = useCallback(async () => {
    if (sent.current || pending.current.length === 0) return;
    sent.current = true;
    try {
      const token = await getToken();
      if (token) await pushGrades(token, pending.current);
    } catch {
      // 실패해도 세션 요약은 보여준다. 다음 세션에서 다시 보낼 방법은 아직 없다.
      sent.current = false;
    }
  }, [getToken]);

  const grade = useCallback(
    (value: ReviewGrade) => {
      const card = queue[index];
      if (!card) return;

      pending.current.push({
        id: crypto.randomUUID(),
        wordId: card.word?.id ?? card.cloze?.noteId ?? card.id,
        cardId: card.id,
        grade: value,
        reviewedAt: new Date().toISOString(),
      });

      setResult((prev) => ({ ...prev, [value]: prev[value] + 1 }));
      setFlipped(false);

      setMood(value === "good" ? "happy" : "angry");
      clearTimeout(moodTimer.current);
      moodTimer.current = setTimeout(() => setMood("normal"), 1200);

      // 채점한 카드는 이 세션에서 빠진다. 학습 단계가 잡아둔 다음 시각(1분·10분 뒤)은
      // 서버가 계산하고, 그 카드는 **다음 테스트**에서 다시 나온다.
      // 세션 안에서 다시 보여주면 진행이 늘 제자리라 끝이 안 보인다.
      setFinished((prev) => prev + 1);

      const next = index + 1;
      if (next >= queue.length) {
        setPhase("done");
        void flush();
      } else {
        setIndex(next);
      }
    },
    [flush, index, queue],
  );

  useEffect(() => {
    if (phase !== "session") return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        setFlipped((prev) => !prev);
      } else if (event.key === "ArrowLeft") {
        grade("again");
      } else if (event.key === "ArrowRight") {
        grade("good");
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, grade]);

  // 세션 도중 탭을 닫으면 메모리에 쌓인 채점이 통째로 날아간다.
  // keepalive로 마지막에 한 번 더 보낸다 — 중복은 서버가 id로 걸러낸다.
  useEffect(() => {
    if (phase !== "session") return;

    function onHide() {
      if (document.visibilityState !== "hidden") return;
      if (sent.current || pending.current.length === 0) return;
      void getToken().then((token) => {
        if (token) pushGradesBeacon(token, pending.current);
      });
    }

    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [phase, getToken]);

  // 시작 화면에 들어올 때마다 due 목록을 받는다. 세션을 마치고 "다시 하기"로
  // 돌아오면 방금 채점한 결과가 반영된 목록을 다시 받게 된다.
  useEffect(() => {
    if (phase !== "setup") return;
    let cancelled = false;

    void (async () => {
      setLoading(true);
      setError(undefined);
      try {
        const token = await getToken();
        if (!token) throw new Error("로그인이 필요합니다.");
        const [dueResult, dueCounts] = await Promise.all([
          fetchDueWords(token, MAX_COUNT),
          fetchDueCounts(token),
        ]);
        if (cancelled) return;

        const cards = dueResult.cards;
        setDue(cards);
        setCounts(dueCounts);
      } catch (reason) {
        if (cancelled) return;
        setError(
          reason instanceof Error
            ? reason.message
            : "단어를 불러오지 못했어요.",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [phase, getToken]);

  /** 버튼에 띄울 다음 간격. 카드마다 서버가 계산해 실어 보낸다. */
  function delaysFor(card: DueCard): { again: string; good: string } {
    return {
      again: formatDelay(card.preview.againSeconds),
      good: formatDelay(card.preview.goodSeconds),
    };
  }

  function toggleCollapsed(folderId: string) {
    setCollapsedFolders((prev) => {
      const next = prev.includes(folderId)
        ? prev.filter((id) => id !== folderId)
        : [...prev, folderId];
      saveCollapsedFolders(next);
      return next;
    });
  }

  /** 폴더 머리줄 — 폴더 안 단어장이 다 켜져 있으면 다 끄고, 아니면 다 켠다. */
  function toggleFolder(bookIds: string[]) {
    setSelectedBookIds((prev) => {
      const base = prev ?? selected;
      const allOn = bookIds.every((id) => base.includes(id));
      const next = allOn
        ? base.filter((id) => !bookIds.includes(id))
        : [...base, ...bookIds.filter((id) => !base.includes(id))];
      saveSelection(next);
      return next;
    });
  }

  function toggleBook(bookId: string) {
    setSelectedBookIds((prev) => {
      const base = prev ?? selected;
      const next = base.includes(bookId)
        ? base.filter((id) => id !== bookId)
        : [...base, bookId];
      saveSelection(next);
      return next;
    });
  }

  // 위에서 받아둔 목록을 그대로 쓴다. due는 오래 밀린 순이라 앞에서 size개를
  // 자르면 앱과 같은 "오래 밀린 순 N개"가 된다.
  function start() {
    if (!due || size < 1 || loading) return;

    pending.current = [];
    sent.current = false;
    // 무엇을 낼지는 항상 오래 밀린 순으로 고른다 — 섞는 것은 그 안의 순서뿐이다.
    const chosen = picked.slice(0, size);
    setQueue(shuffle ? shuffled(chosen) : chosen);
    setSessionSize(chosen.length);
    setFinished(0);
    setIndex(0);
    setFlipped(false);
    setResult({ again: 0, good: 0 });
    setPhase(chosen.length === 0 ? "done" : "session");
  }

  function stop() {
    setPhase("done");
    void flush();
  }

  function isSaved(card: DueCard): boolean {
    return (
      saved[saveKey(card)] ??
      card.cloze?.isBookmarked ??
      card.word?.isBookmarked ??
      false
    );
  }

  /**
   * 저장 — 단어는 단어 즐겨찾기, 빈칸 카드는 노트 즐겨찾기를 켜고 끈다. 단어장의
   * 즐겨찾기 탭에 모인다. 먼저 바꿔 보여주고, 실패하면 되돌린다.
   */
  async function toggleSave(card: DueCard) {
    const key = saveKey(card);
    const next = !isSaved(card);
    setSaved((prev) => ({ ...prev, [key]: next }));
    try {
      if (card.cloze) {
        const token = await getToken();
        if (!token) throw new Error("로그인이 필요합니다.");
        await setClozeNoteBookmark(
          token,
          card.wordBookId,
          card.cloze.noteId,
          next,
        );
      } else if (card.word) {
        const word = card.word;
        // 단어 수정은 모든 칸을 다시 보낸다 — 빠진 칸은 비워진다. 카드에 실려
        // 온 값을 그대로 넘기고 즐겨찾기만 바꾼다.
        const updated = await updateWord(card.wordBookId, word.id, {
          term: word.term,
          meaning: word.meaning,
          pronunciation: word.pronunciation,
          description: word.description,
          example: word.example,
          exampleMeaning: word.exampleMeaning,
          tags: word.tags,
          memorizationStatus: word.memorizationStatus,
          isBookmarked: next,
        });
        if (!updated) throw new Error("단어를 찾지 못했어요.");
      }
    } catch {
      setSaved((prev) => ({ ...prev, [key]: !next }));
    }
  }

  const delays = current ? delaysFor(current) : { again: "", good: "" };

  if (phase === "session" && current) {
    // PC에서 사진이 있는 단어 카드는 사진을 왼쪽에 크게, 글을 오른쪽에 둔다.
    const sideBySide = !appMode && !current.cloze && !!current.word?.photoUrl;

    // 미니멀 스킨 — 머리 한 줄(진행 · 저장 · 그만하기)과 가는 진행선, 테두리만 있는
    // 카드, 채점 버튼 둘. 글씨는 작게, 단어만 크게. 문구 · 동작은 아래 냐키 모양과 같다.
    if (!appMode && siteSkin === "minimal") {
      return (
        <main className="mx-auto flex w-full max-w-3xl flex-col break-keep px-6 pb-16 pt-6 text-sm">
          <div className="flex items-center gap-4">
            <span className="shrink-0 font-medium tabular-nums text-ink">
              {finished} / {sessionSize}
            </span>
            {kindLabel(current) ? (
              <span className="min-w-0 truncate text-xs text-ink/55">
                {kindLabel(current)}
              </span>
            ) : null}
            <div className="ml-auto flex shrink-0 items-center gap-4">
              <button
                type="button"
                onClick={() => void toggleSave(current)}
                aria-pressed={isSaved(current)}
                className={cn(
                  "whitespace-nowrap transition-colors",
                  isSaved(current) ? "text-ink" : "text-ink/55 hover:text-ink",
                )}
              >
                {isSaved(current) ? "★ 저장됨" : "☆ 저장"}
              </button>
              <button
                type="button"
                onClick={stop}
                className="whitespace-nowrap text-ink/55 transition-colors hover:text-ink"
              >
                그만하기
              </button>
            </div>
          </div>
          <div className="mt-3">
            <ProgressBand
              value={finished}
              total={sessionSize}
              label="테스트 진행"
            />
          </div>

          {skin === "note" ? (
            <div className="mt-5">
              <NoteSheet
                card={current}
                flipped={flipped}
                onFlip={() => setFlipped((prev) => !prev)}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setFlipped((prev) => !prev)}
              className={cn(
                "mt-5 flex min-h-80 cursor-pointer flex-col items-center justify-center gap-6 border border-taupe px-8 py-10 text-center transition-colors hover:border-ink/40",
                sideBySide && "md:flex-row md:gap-10",
              )}
            >
              {!current.cloze && current.word?.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={current.word.photoUrl}
                  alt=""
                  className={cn(
                    "max-h-48 w-auto max-w-full object-contain",
                    sideBySide &&
                      "md:max-h-72 md:w-[42%] md:max-w-none md:shrink-0",
                  )}
                />
              ) : null}
              <div
                className={cn(
                  "flex flex-col items-center gap-5",
                  sideBySide && "md:min-w-0 md:flex-1",
                )}
              >
                <div
                  className={cn(
                    "whitespace-pre-wrap text-ink",
                    current.cloze
                      ? clozeLength(current) > 160
                        ? "text-base leading-loose"
                        : clozeLength(current) > 60
                          ? "text-lg leading-relaxed"
                          : "text-2xl leading-relaxed"
                      : "text-4xl font-semibold leading-tight",
                  )}
                >
                  {current.cloze ? (
                    <ClozeText
                      segments={current.cloze.segments}
                      revealed={flipped}
                    />
                  ) : (
                    front(current)
                  )}
                </div>

                {flipped && !current.cloze ? (
                  <div className="flex flex-col gap-1">
                    {current.word?.pronunciation ? (
                      <p className="text-ink/55">
                        {current.word.pronunciation}
                      </p>
                    ) : null}
                    <p className="text-xl font-medium text-ink">
                      {back(current)}
                    </p>
                    {current.word?.example || current.word?.exampleMeaning ? (
                      <div className="mt-5 flex flex-col gap-1">
                        {current.word?.example ? (
                          <p className="text-base text-ink/75">
                            {current.word.example}
                          </p>
                        ) : null}
                        {current.word?.exampleMeaning ? (
                          <p className="text-ink/55">
                            {current.word.exampleMeaning}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : flipped ? null : (
                  <p className="flex items-center gap-2 text-xs text-ink/50">
                    <span>
                      {current.cloze
                        ? "눌러서 답 보기"
                        : current.kind === "recall"
                          ? "눌러서 단어 보기"
                          : "눌러서 뜻 보기"}
                    </span>
                    <Keycap>Space</Keycap>
                  </p>
                )}
              </div>
            </button>
          )}

          {showDelays ? (
            <div className="mt-4 grid grid-cols-2 gap-2 text-center text-xs tabular-nums text-ink/55">
              <span>{delays.again}</span>
              <span>{delays.good}</span>
            </div>
          ) : null}
          <div
            className={cn(
              "grid grid-cols-2 gap-2",
              showDelays ? "mt-1.5" : "mt-4",
            )}
          >
            <button
              type="button"
              onClick={() => grade("again")}
              className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap border border-ink/80 font-medium text-ink transition-colors hover:bg-subtle"
            >
              모름
              <Keycap>←</Keycap>
            </button>
            <button
              type="button"
              onClick={() => grade("good")}
              className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap border border-ink bg-ink font-medium text-cream transition-colors hover:bg-ink/85"
            >
              외움
              <Keycap>→</Keycap>
            </button>
          </div>
        </main>
      );
    }

    // 브라우저 — 머리 한 줄(진행 · 저장 · 그만하기), 가운데 큰 단어 카드, 그 아래
    // 채점 버튼. 넓으면 오른쪽 칸에 냐키가 표정을 바꾼다. 앱 모양은 아래 그대로다.
    if (!appMode) {
      return (
        <div
          className={cn(
            "flex justify-center px-6",
            skin === "note" && "bg-paper",
          )}
        >
          <main
            className={cn(
              SCREEN,
              "grid w-full max-w-6xl gap-x-16 py-10 lg:grid-cols-[minmax(0,1fr)_15rem]",
            )}
          >
            <div className="flex min-w-0 flex-col">
              {/* 진행 — 숫자를 명조로 크게, 그 아래 굵은 띠. 손잡이(저장 · 그만하기)는 오른쪽에 테두리 버튼. */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-4">
                  <span className="shrink-0 font-serif text-2xl font-bold tabular-nums text-ink">
                    {finished} / {sessionSize}
                  </span>
                  {/* 어느 방향으로 묻는 카드인지. 기본 종류뿐이면 군더더기라 숨긴다. */}
                  {kindLabel(current) ? (
                    <span className="min-w-0 truncate text-sm text-ink/60">
                      {kindLabel(current)}
                    </span>
                  ) : null}
                  <div className="ml-auto flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleSave(current)}
                      aria-pressed={isSaved(current)}
                      className={cn(
                        "h-9 whitespace-nowrap rounded-lg border px-3 text-sm transition-colors",
                        isSaved(current)
                          ? "border-ink bg-blush-soft font-medium text-ink"
                          : "border-ink/20 text-ink/75 hover:border-ink/60 hover:text-ink",
                      )}
                    >
                      {isSaved(current) ? "★ 저장됨" : "☆ 저장"}
                    </button>
                    <button
                      type="button"
                      onClick={stop}
                      className="h-9 whitespace-nowrap rounded-lg border border-ink/20 px-3 text-sm text-ink/75 transition-colors hover:border-ink/60 hover:text-ink"
                    >
                      그만하기
                    </button>
                  </div>
                </div>
                <ProgressBand
                  value={finished}
                  total={sessionSize}
                  label="테스트 진행"
                />
              </div>

              {skin === "note" ? (
                <NoteSheet
                  card={current}
                  flipped={flipped}
                  onFlip={() => setFlipped((prev) => !prev)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setFlipped((prev) => !prev)}
                  className={cn(
                    "my-8 flex min-h-[26rem] flex-1 cursor-pointer flex-col items-center justify-center gap-8 px-10 py-12 text-center",
                    // 손에 쥔 단어 카드 — 테두리와 분홍 그림자.
                    "rounded-3xl border border-ink/80 bg-cream card-lift",
                    sideBySide && "md:flex-row md:gap-12",
                  )}
                >
                  {/* 카드 사진(유료) — 앞면 · 뒷면 모두 같은 자리에 둔다. */}
                  {!current.cloze && current.word?.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={current.word.photoUrl}
                      alt=""
                      className={cn(
                        "max-h-56 w-auto max-w-full rounded-2xl object-contain",
                        sideBySide &&
                          "md:max-h-[26rem] md:w-[46%] md:max-w-none md:shrink-0",
                      )}
                    />
                  ) : null}
                  <div
                    className={cn(
                      "flex flex-col items-center gap-8",
                      sideBySide && "md:min-w-0 md:flex-1",
                    )}
                  >
                    {/* div다 — 빈칸 노트에 표가 들어가면 p 안에 표를 둘 수 없다. */}
                    <div
                      className={cn(
                        "whitespace-pre-wrap text-ink",
                        // 단어는 사전 표제어처럼 명조로 크게. 빈칸 문장은 길이에 따라 줄인다.
                        current.cloze
                          ? clozeLength(current) > 160
                            ? "text-lg font-medium leading-loose"
                            : clozeLength(current) > 60
                              ? "text-xl font-medium leading-relaxed"
                              : "text-3xl font-medium leading-relaxed"
                          : "font-serif text-6xl font-bold leading-tight tracking-[-0.02em]",
                      )}
                    >
                      {current.cloze ? (
                        <ClozeText
                          segments={current.cloze.segments}
                          revealed={flipped}
                        />
                      ) : (
                        front(current)
                      )}
                    </div>

                    {flipped && !current.cloze ? (
                      <div className="flex flex-col gap-2">
                        {current.word?.pronunciation ? (
                          <p className="text-xl text-ink/60">
                            {current.word.pronunciation}
                          </p>
                        ) : null}
                        <p className="text-3xl font-medium text-ink">
                          {back(current)}
                        </p>
                        {/* 예문은 답과 다른 묶음 — 묶음 사이를 묶음 안보다 넓게 띄운다. */}
                        {current.word?.example ||
                        current.word?.exampleMeaning ? (
                          <div className="mt-8 flex flex-col gap-1.5">
                            {current.word?.example ? (
                              <p className="font-serif text-xl text-ink/75">
                                {current.word.example}
                              </p>
                            ) : null}
                            {current.word?.exampleMeaning ? (
                              <p className="text-base text-ink/60">
                                {current.word.exampleMeaning}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : flipped ? null : (
                      <p className="flex items-center gap-2 text-sm text-ink/60">
                        <span>
                          {current.cloze
                            ? "눌러서 답 보기"
                            : current.kind === "recall"
                              ? "눌러서 단어 보기"
                              : "눌러서 뜻 보기"}
                        </span>
                        <Keycap>Space</Keycap>
                      </p>
                    )}
                  </div>
                </button>
              )}

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={nyaki(mood)}
                alt=""
                width={1792}
                height={2400}
                className="mx-auto mb-4 block h-auto w-20 lg:hidden"
              />

              {/* 안키가 버튼 위에 <1m / <10m를 띄우는 것과 같다. 계산은 서버가 한다. */}
              {showDelays ? (
                <div className="mb-2 grid grid-cols-2 gap-3 text-center text-xs tabular-nums text-ink/60">
                  <span>{delays.again}</span>
                  <span>{delays.good}</span>
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => grade("again")}
                  className="inline-flex h-14 items-center justify-center gap-3 whitespace-nowrap rounded-lg border border-ink text-base font-medium text-ink transition-colors hover:bg-subtle"
                >
                  모름
                  <Keycap>←</Keycap>
                </button>
                <button
                  type="button"
                  onClick={() => grade("good")}
                  className="group relative inline-flex h-14 items-center justify-center gap-3 whitespace-nowrap rounded-lg border border-ink bg-ink text-base font-medium text-cream transition-colors hover:bg-ink/85"
                >
                  <CatEarsMark />
                  외움
                  <Keycap>→</Keycap>
                </button>
              </div>
            </div>

            {/* 넓은 화면 — 오른쪽 칸에 냐키. 채점하면 표정이 바뀐다. */}
            <div className="hidden items-end pb-20 lg:flex">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={nyaki(mood)}
                alt=""
                width={1792}
                height={2400}
                className="block h-auto w-full"
              />
            </div>
          </main>
        </div>
      );
    }
    return (
      // 노트 스킨은 화면 전체가 종이다. 바깥을 칠해야 가운데 단만 뜨지 않는다.
      // 큰 화면에서는 캐릭터가 카드 오른쪽에 크게 선다.
      <div
        className={cn(
          "flex items-center justify-center lg:gap-12 lg:px-6",
          skin === "note" && "bg-paper",
        )}
      >
        <main
          className={cn(
            SCREEN,
            "flex w-full max-w-xl flex-col px-6 py-10 lg:px-0",
            // PC는 카드를 조금 넓게 — 사진을 옆에 놓을 자리.
            !appMode && "md:max-w-2xl",
          )}
        >
          <div className="mb-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => void toggleSave(current)}
              aria-pressed={isSaved(current)}
              className={cn(
                "h-9 whitespace-nowrap rounded-lg border px-4 text-sm transition-colors",
                appMode && "rounded-full",
                isSaved(current)
                  ? "border-ink/40 text-ink"
                  : "border-taupe text-ink/60 hover:border-ink/40 hover:text-ink",
              )}
            >
              {isSaved(current) ? "★ 저장됨" : "☆ 저장"}
            </button>
            <button
              type="button"
              onClick={stop}
              className={cn(
                "h-9 whitespace-nowrap rounded-lg border border-taupe px-4 text-sm text-ink/60 transition-colors hover:border-ink/40 hover:text-ink",
                appMode && "rounded-full",
              )}
            >
              그만하기
            </button>
          </div>

          <div className="flex items-center gap-4">
            <span className="shrink-0 text-xs tabular-nums text-ink/60">
              {finished} / {sessionSize}
            </span>
            {/* 어느 방향으로 묻는 카드인지. 기본 종류뿐이면 군더더기라 숨긴다. */}
            {kindLabel(current) ? (
              <span className="shrink-0 text-xs text-ink/60">
                {kindLabel(current)}
              </span>
            ) : null}
            <div
              className={cn(
                "h-px flex-1 bg-taupe/50",
                appMode && "h-1.5 overflow-hidden rounded-full bg-ink/10",
              )}
            >
              <div
                className={cn(
                  "h-px bg-ink transition-[width] duration-200",
                  appMode && "h-full rounded-full",
                )}
                style={{
                  width: `${sessionSize === 0 ? 0 : (finished / sessionSize) * 100}%`,
                }}
              />
            </div>
          </div>

          {skin === "note" ? (
            <NoteSheet
              card={current}
              flipped={flipped}
              onFlip={() => setFlipped((prev) => !prev)}
            />
          ) : (
            <button
              type="button"
              onClick={() => setFlipped((prev) => !prev)}
              className={cn(
                "flex flex-1 cursor-pointer flex-col items-center justify-center gap-6 text-center",
                // 손에 쥔 단어 카드처럼 — 테두리와 분홍 그림자. 앱은 여백만 조금 좁다.
                "my-6 px-8 py-10",
                "rounded-3xl border border-ink/80 bg-cream shadow-[0_8px_0_-1px_#efd6d6] dark:shadow-[0_8px_0_-1px_rgba(239,214,214,0.3)]",
                appMode && "my-5 px-5 py-8",
                sideBySide && "md:flex-row md:gap-10",
              )}
            >
              {/* 카드 사진(유료) — 앞면 · 뒷면 모두 같은 자리에 둔다. */}
              {!current.cloze && current.word?.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={current.word.photoUrl}
                  alt=""
                  className={cn(
                    "max-h-52 w-auto max-w-full rounded-2xl object-contain",
                    sideBySide &&
                      "md:max-h-[26rem] md:w-[46%] md:max-w-none md:shrink-0",
                  )}
                />
              ) : null}
              <div
                className={cn(
                  "flex flex-col items-center gap-6",
                  sideBySide && "md:min-w-0 md:flex-1",
                )}
              >
                {/* div다 — 빈칸 노트에 표가 들어가면 p 안에 표를 둘 수 없다. */}
                <div
                  className={cn(
                    "font-semibold tracking-tight text-ink",
                    // 줄바꿈을 적은 대로 살린다. 빈칸 노트는 여러 줄로 쓰는 일이 많다.
                    "whitespace-pre-wrap",
                    // 길이에 따라 크기를 줄인다 — 문단을 단어와 같은 크기로 두면
                    // 화면을 넘긴다.
                    current.cloze
                      ? clozeLength(current) > 160
                        ? "text-base leading-loose"
                        : clozeLength(current) > 60
                          ? "text-lg leading-relaxed"
                          : "text-2xl leading-relaxed"
                      : "text-4xl",
                  )}
                >
                  {current.cloze ? (
                    <ClozeText
                      segments={current.cloze.segments}
                      revealed={flipped}
                    />
                  ) : (
                    front(current)
                  )}
                </div>

                {flipped && !current.cloze ? (
                  <div className="flex flex-col gap-2">
                    {current.word?.pronunciation ? (
                      <p className="text-lg text-ink/60">
                        {current.word.pronunciation}
                      </p>
                    ) : null}
                    <p className="text-2xl text-ink">{back(current)}</p>
                    {/* 예문은 답과 다른 묶음 — 묶음 사이를 묶음 안보다 넓게 띄운다. */}
                    {current.word?.example || current.word?.exampleMeaning ? (
                      <div className="mt-6 flex flex-col gap-1">
                        {current.word?.example ? (
                          <p className="text-lg text-ink/75">
                            {current.word.example}
                          </p>
                        ) : null}
                        {current.word?.exampleMeaning ? (
                          <p className="text-base text-ink/60">
                            {current.word.exampleMeaning}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : flipped ? null : (
                  <p className="text-xs text-ink/60">
                    {current.cloze
                      ? "눌러서 답 보기"
                      : current.kind === "recall"
                        ? "눌러서 단어 보기"
                        : "눌러서 뜻 보기"}
                  </p>
                )}
              </div>
            </button>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={nyaki(mood)}
            alt=""
            width={1792}
            height={2400}
            className={cn(
              "mx-auto mb-4 block h-auto w-20 lg:hidden",
              appMode && "w-16",
            )}
          />

          {/* 안키가 버튼 위에 <1m / <10m를 띄우는 것과 같다. 계산은 서버가 한다. */}
          {showDelays ? (
            <div className="mb-2 grid grid-cols-2 gap-2.5 text-center text-xs tabular-nums text-ink/60">
              <span>{delays.again}</span>
              <span>{delays.good}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => grade("again")}
              className={cn(
                "whitespace-nowrap rounded-lg border border-ink py-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle",
                appMode && "rounded-full py-4",
              )}
            >
              모름
            </button>
            <button
              type="button"
              onClick={() => grade("good")}
              className={cn(
                "group relative whitespace-nowrap rounded-lg border border-ink bg-ink py-3.5 text-sm font-medium text-cream transition hover:bg-ink/85",
                appMode && "rounded-full py-4",
              )}
            >
              <svg
                viewBox="0 0 40 14"
                aria-hidden
                className={cn(
                  "absolute -top-3 right-3 h-3.5 w-10 fill-ink transition group-hover:fill-ink/85",
                  // 둥근 버튼은 끝이 휘어 있다 — 귀 · 눈을 안쪽으로 옮긴다.
                  appMode && "right-7",
                )}
              >
                <path d="M1.5 14 C2.6 8.5 4 4 6.2 0 C8.6 4.2 10.8 9 13 14 Z" />
                <path d="M27 14 C29.2 9 31.4 4.2 33.8 0 C36 4 37.4 8.5 38.5 14 Z" />
              </svg>
              <span
                aria-hidden
                className={cn(
                  "absolute right-10 top-2 flex size-2 items-center justify-center",
                  appMode && "right-14",
                )}
              >
                <span className="h-[2px] w-2 rounded-full bg-cream transition-all duration-200 group-hover:h-2 group-hover:w-[2px]" />
              </span>
              <span
                aria-hidden
                className={cn(
                  "absolute right-[22px] top-2 flex size-2 items-center justify-center",
                  appMode && "right-[38px]",
                )}
              >
                <span className="h-[2px] w-2 rounded-full bg-cream transition-all duration-200 group-hover:h-2 group-hover:w-[2px]" />
              </span>
              외움
            </button>
          </div>
        </main>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={nyaki(mood)}
          alt=""
          width={1792}
          height={2400}
          className="web-only hidden h-auto w-[min(360px,28vw)] shrink-0 lg:block"
        />
      </div>
    );
  }

  if (phase === "done") {
    const total = result.again + result.good;
    // 미니멀 스킨 — 메인과 같이 가운데 잠든 냐키, 제목, 외움 · 모름 숫자 둘, 버튼 둘.
    // 문구 · 동작은 아래와 같다.
    if (!appMode && siteSkin === "minimal") {
      return (
        <main className="mx-auto flex w-full max-w-3xl flex-col items-center break-keep px-6 pb-20 pt-12 text-center text-sm">
          <SleepingNyaki className="w-40" />
          <h1 className="mt-5 text-xl font-semibold text-ink">
            {total === 0 ? "오늘 복습할 단어가 없습니다" : "테스트 완료"}
          </h1>
          {total > 0 ? (
            <div className="mt-6 grid grid-cols-2 border-y border-taupe">
              <div className="border-r border-taupe px-10 py-4">
                <p className="font-display text-5xl font-medium leading-none tabular-nums text-ink">
                  {result.good}
                </p>
                <p className="mt-2 text-ink/60">외움</p>
              </div>
              <div className="px-10 py-4">
                <p className="font-display text-5xl font-medium leading-none tabular-nums text-ink">
                  {result.again}
                </p>
                <p className="mt-2 text-ink/60">모름</p>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-ink/60">
              다음 복습 시각이 될 때까지 기다려 주세요
            </p>
          )}
          <div className="mt-8 flex items-center gap-5">
            <button
              type="button"
              onClick={() => setPhase("setup")}
              className="inline-flex h-10 items-center whitespace-nowrap bg-ink px-5 text-cream transition-colors hover:bg-ink/85"
            >
              다시 하기
            </button>
            <Link
              href="/word-books"
              className="text-ink/60 underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
            >
              내 단어장
            </Link>
          </div>
        </main>
      );
    }
    // 브라우저 — 명조 제목, 숫자 둘을 선으로 가르고, 버튼 둘. 앱 모양은 아래 그대로다.
    if (!appMode) {
      return (
        <main
          className={cn(
            SCREEN,
            "mx-auto flex w-full max-w-3xl flex-col items-center justify-center px-6 py-16 text-center",
          )}
        >
          <h1 className="text-balance font-serif text-4xl font-bold tracking-[-0.02em] text-ink">
            {total === 0 ? "오늘 복습할 단어가 없습니다" : "테스트 완료"}
          </h1>

          {total > 0 ? (
            <div className="mt-12 grid w-full max-w-md grid-cols-2 border-y border-ink/10">
              <div className="border-r border-ink/10 py-10">
                <p className="font-serif text-6xl font-bold tabular-nums text-ink">
                  {result.good}
                </p>
                <p className="mt-3 text-sm text-ink/60">외움</p>
              </div>
              <div className="py-10">
                <p className="font-serif text-6xl font-bold tabular-nums text-ink">
                  {result.again}
                </p>
                <p className="mt-3 text-sm text-ink/60">모름</p>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-base text-ink/60">
              다음 복습 시각이 될 때까지 기다려 주세요
            </p>
          )}

          <div className="mt-12 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPhase("setup")}
              className="h-12 min-w-36 whitespace-nowrap rounded-lg bg-ink px-6 text-base font-medium text-cream transition-colors hover:bg-ink/85"
            >
              다시 하기
            </button>
            <Link
              href="/word-books"
              className="inline-flex h-12 min-w-36 items-center justify-center whitespace-nowrap rounded-lg border border-ink/80 px-6 text-base font-medium text-ink transition-colors hover:bg-subtle"
            >
              내 단어장
            </Link>
          </div>
        </main>
      );
    }
    return (
      <main
        className={cn(
          SCREEN,
          "mx-auto flex w-full max-w-xl flex-col items-center justify-center px-6 py-14 text-center",
        )}
      >
        {appMode ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={nyaki("happy")}
            alt=""
            width={900}
            height={1206}
            className="mb-4 block h-auto w-36"
          />
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          {total === 0 ? "오늘 복습할 단어가 없습니다" : "테스트 완료"}
        </h1>

        {total > 0 ? (
          <div
            className={cn(
              "mt-10 grid w-full grid-cols-2 border-y border-taupe/50",
              appMode &&
                "mt-6 overflow-hidden rounded-3xl border border-ink/80 bg-[#f7e9e9] dark:bg-[#efd6d6]/15",
            )}
          >
            <div
              className={cn(
                "border-r border-taupe/50 py-7",
                appMode && "border-ink/15",
              )}
            >
              <p className="text-4xl font-semibold tabular-nums text-ink">
                {result.good}
              </p>
              <p className="mt-2 text-sm text-ink/60">외움</p>
            </div>
            <div className="py-7">
              <p className="text-4xl font-semibold tabular-nums text-ink">
                {result.again}
              </p>
              <p className="mt-2 text-sm text-ink/60">모름</p>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-ink/60">
            다음 복습 시각이 될 때까지 기다려 주세요
          </p>
        )}

        <div
          className={cn(
            "mt-10 flex items-center gap-6",
            appMode && "mt-8 grid w-full grid-cols-2 gap-2.5",
          )}
        >
          <button
            type="button"
            onClick={() => setPhase("setup")}
            className={cn(
              "whitespace-nowrap text-sm font-medium text-ink transition hover:text-ink/55",
              appMode &&
                "rounded-full bg-ink py-3.5 text-cream hover:bg-ink/85 hover:text-cream",
            )}
          >
            다시 하기
          </button>
          <Link
            href={appMode ? "/today" : "/word-books"}
            className={cn(
              "whitespace-nowrap text-sm text-ink/60 transition-colors hover:text-ink",
              appMode && "rounded-full border border-ink/20 py-3.5 text-ink",
            )}
          >
            {appMode ? "오늘 화면" : "내 단어장"}
          </Link>
        </div>
      </main>
    );
  }

  // 미니멀 스킨의 브라우저 시작 화면인지. 단어장 목록 모양도 이걸로 가른다.
  const minimalSetup = !appMode && siteSkin === "minimal";

  // 단어장 고르기 목록 — 앱과 브라우저가 같이 쓴다. 감싸는 상자만 다르다.
  const bookList = bookGroups.map((group) => {
    const ids = group.books.map((book) => book.id);
    const allOn = ids.every((id) => selected.includes(id));
    const someOn = ids.some((id) => selected.includes(id));
    const due = ids.reduce((sum, id) => sum + (counts?.byBook[id] ?? 0), 0);
    const open = !group.folder || !collapsedFolders.includes(group.folder.id);
    // 미니멀 — 체크 상자가 달린 줄. 이름 · 눌렀을 때 동작은 아래 목록과 같다.
    if (minimalSetup) {
      return (
        <div key={group.folder?.id ?? "loose"}>
          {group.folder ? (
            <div className="flex items-center border-b border-taupe">
              <button
                type="button"
                onClick={() => toggleFolder(ids)}
                aria-pressed={allOn}
                className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left font-medium text-ink"
              >
                <CheckMark state={allOn ? "on" : someOn ? "some" : "off"} />
                <span className="min-w-0 flex-1 truncate">
                  {group.folder.title}
                </span>
                <span className="shrink-0 tabular-nums text-ink/50">{due}</span>
              </button>
              <button
                type="button"
                onClick={() => toggleCollapsed(group.folder!.id)}
                aria-expanded={open}
                aria-label={`${group.folder.title} ${open ? "접기" : "펼치기"}`}
                className="shrink-0 py-2 pl-3 text-ink/45 transition-colors hover:text-ink"
              >
                <Chevron open={open} />
              </button>
            </div>
          ) : null}
          {open ? (
            <ul>
              {group.books.map((book) => {
                const n = counts?.byBook[book.id] ?? 0;
                const on = selected.includes(book.id);
                return (
                  <li key={book.id} className="border-b border-taupe">
                    <button
                      type="button"
                      onClick={() => toggleBook(book.id)}
                      aria-pressed={on}
                      className={cn(
                        "flex w-full items-center gap-3 py-2 text-left transition-colors hover:text-ink",
                        group.folder && "pl-6",
                        on ? "text-ink" : "text-ink/60",
                      )}
                    >
                      <CheckMark state={on ? "on" : "off"} />
                      <span className="min-w-0 flex-1 truncate">
                        {book.title}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 tabular-nums",
                          n > 0 ? "text-ink" : "text-ink/35",
                        )}
                      >
                        {n}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      );
    }
    return (
      <div key={group.folder?.id ?? "loose"}>
        {group.folder ? (
          <div className="mb-0.5 flex items-center gap-1">
            {/* 폴더 줄을 누르면 안의 단어장을 한꺼번에 고른다. 다 켜졌으면
                        단어장 줄처럼 칠하고, 일부만 켜졌으면 옅게 칠한다. */}
            <button
              type="button"
              onClick={() => toggleFolder(ids)}
              aria-pressed={allOn}
              className={cn(
                "flex min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition",
                allOn
                  ? "bg-ink text-cream"
                  : someOn
                    ? "bg-subtle text-ink/70 hover:text-ink"
                    : "text-ink/60 hover:text-ink",
              )}
            >
              <ItemIcon
                src={
                  open
                    ? "/sidebar/folder_clicked.png"
                    : "/sidebar/folder_unclicked.png"
                }
                onFilled={allOn}
              />
              <span className="min-w-0 flex-1 truncate">
                {group.folder.title}
              </span>
              <span
                className={cn(
                  "shrink-0 tabular-nums",
                  allOn ? "text-cream/60" : "text-ink/45",
                )}
              >
                {due}
              </span>
            </button>
            <button
              type="button"
              onClick={() => toggleCollapsed(group.folder!.id)}
              aria-expanded={open}
              aria-label={`${group.folder.title} ${open ? "접기" : "펼치기"}`}
              className="shrink-0 rounded-md p-1.5 text-ink/45 transition hover:bg-subtle hover:text-ink"
            >
              <Chevron open={open} />
            </button>
          </div>
        ) : null}
        {open ? (
          <ul
            className={cn(
              "flex flex-col gap-0.5",
              // 폴더 안 단어장은 사이드바처럼 한 칸 들여 선을 긋는다.
              group.folder && "ml-3 border-l border-taupe/30 pl-1.5",
            )}
          >
            {group.books.map((book) => {
              const n = counts?.byBook[book.id] ?? 0;
              const on = selected.includes(book.id);
              return (
                <li key={book.id}>
                  <button
                    type="button"
                    onClick={() => toggleBook(book.id)}
                    aria-pressed={on}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs transition",
                      // 켜진 줄은 행 전체를 Obsidian으로 채운다.
                      // 디자인 토큰의 "선택은 Obsidian 채움" 규칙 그대로다.
                      on ? "bg-ink text-cream" : "text-ink/60 hover:text-ink",
                    )}
                  >
                    <ItemIcon
                      src={
                        on
                          ? "/sidebar/doc_clicked.png"
                          : "/sidebar/doc_unclicked.png"
                      }
                      onFilled={on}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {book.title}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 tabular-nums",
                        on ? "text-cream/60" : "text-ink/45",
                      )}
                    >
                      {n}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    );
  });

  // 브라우저 — 왼쪽에 명조 제목 · 개수 · 시작, 오른쪽 칸에 단어장 목록.
  // 앱 모양은 아래 그대로다.
  // 미니멀 스킨 — 메인과 같은 대시보드 칸. 머리 한 줄(제목 · 상태) 아래를 가는 선으로
  // 둘로 나눠 왼쪽에 단어장 고르기, 오른쪽에 개수(큰 숫자) · 섞기 · 시작.
  // 문구 · 버튼 이름 · 동작은 아래 냐키 모양과 같다.
  if (minimalSetup) {
    const controls = (
      <section aria-labelledby="count-label" className="min-w-0">
        <div className="flex items-baseline gap-3">
          <IndexLabel id="count-label">How many</IndexLabel>
          <span className="text-xs text-ink/50">몇 개 볼까요?</span>
        </div>
        <div className="mt-4 flex items-baseline gap-2 border-b border-taupe pb-1 focus-within:border-ink">
          <input
            type="number"
            inputMode="numeric"
            min={limit === 0 ? 0 : 1}
            max={limit}
            disabled={limit === 0}
            value={countValue}
            onChange={(e) => setCountText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void start();
            }}
            aria-label="출제할 단어 개수"
            className="w-full min-w-0 bg-transparent font-display text-6xl font-medium leading-none tabular-nums text-ink outline-none"
          />
          <span className="text-ink/60">개</span>
        </div>
        <input
          type="range"
          min={limit === 0 ? 0 : 1}
          // max가 min보다 작으면 브라우저가 값을 제멋대로 잡는다.
          max={Math.max(limit, 1)}
          disabled={limit === 0}
          value={size}
          onChange={(e) => setCountText(e.target.value)}
          aria-label="출제할 단어 개수 조절"
          className="mt-4 h-1 w-full cursor-pointer accent-ink"
        />
        <button
          type="button"
          onClick={() => setShuffle((prev) => !prev)}
          aria-pressed={shuffle}
          className="mt-4 flex items-center gap-3 text-ink/75 transition-colors hover:text-ink"
        >
          <CheckMark state={shuffle ? "on" : "off"} />
          랜덤 섞기
        </button>

        {error ? <p className="mt-4 text-red-700">{error}</p> : null}

        <PrimaryButton
          onClick={start}
          disabled={!due || size < 1 || loading || picked.length === 0}
          className="mt-6 h-11 w-full text-sm"
        >
          {loading ? "불러오는 중…" : "시작하기"}
        </PrimaryButton>
        <Link
          href={
            showBookPicker && selected.length > 0
              ? `/review/practice?books=${selected.map(encodeURIComponent).join(",")}`
              : "/review/practice"
          }
          className="mt-3 block text-center text-ink/55 underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
        >
          연습 모드 — 기록 없이 넘겨 보기
        </Link>
      </section>
    );
    return (
      <main className="mx-auto w-full max-w-5xl break-keep px-6 pb-20 pt-8 text-sm">
        <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-taupe pb-4">
          <h1 className="text-xl font-semibold text-ink">테스트</h1>
          <p className="text-ink/60">
            {loading ? (
              "단어를 세는 중이냥"
            ) : dueCount === 0 ? (
              "오늘은 복습할 단어가 없다냥"
            ) : (
              <>
                복습할 때가 된 단어{" "}
                <b className="font-semibold tabular-nums text-ink">
                  {dueCount}
                </b>
                개가 기다리는 중이냥
              </>
            )}
          </p>
        </header>

        {showBookPicker ? (
          <div className="grid border-b border-taupe md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section
              aria-labelledby="books-label"
              className="min-w-0 py-6 md:pr-8"
            >
              <div className="flex items-baseline gap-3 border-b border-taupe pb-2">
                <IndexLabel id="books-label">Word books</IndexLabel>
                <span className="text-xs text-ink/50">단어장 고르기</span>
              </div>
              {bookList}
            </section>
            <div className="border-t border-taupe py-6 md:border-l md:border-t-0 md:pl-8">
              {controls}
            </div>
          </div>
        ) : (
          <div className="max-w-xs py-6">{controls}</div>
        )}
      </main>
    );
  }

  if (!appMode) {
    return (
      <main
        className={cn(
          SCREEN,
          "mx-auto grid w-full max-w-6xl content-center gap-12 px-6 py-16 lg:gap-16",
          showBookPicker && "lg:grid-cols-[minmax(0,1fr)_20rem]",
        )}
      >
        <section className="flex min-w-0 flex-col items-start">
          <p aria-hidden className="text-base text-ink/75">
            /ᐠ .⑅.ᐟ\ﾉ
          </p>
          <h1 className="mt-4 flex items-baseline gap-4 font-serif text-5xl font-bold tracking-[-0.02em] text-ink">
            <span>테스트</span>
            {/* 픽셀 폰트는 한자·한글이 없다 — 이 가나 문구에만 쓴다 */}
            <span className="font-pixel text-2xl font-normal tracking-normal text-ink/60">
              テスト
            </span>
          </h1>
          <p className="mt-4 text-lg text-ink/75">
            {loading ? (
              "단어를 세는 중이냥"
            ) : dueCount === 0 ? (
              "오늘은 복습할 단어가 없다냥"
            ) : (
              <>
                복습할 때가 된 단어{" "}
                <span className="font-bold tabular-nums text-ink">
                  {dueCount}
                </span>
                개가 기다리는 중이냥
              </>
            )}
          </p>

          <div className="mt-12 grid w-full items-end gap-10 border-t border-ink/10 pt-10 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">몇 개 볼까요?</p>
              <div className="mt-4 flex items-baseline gap-3">
                <input
                  type="number"
                  inputMode="numeric"
                  min={limit === 0 ? 0 : 1}
                  max={limit}
                  disabled={limit === 0}
                  value={countValue}
                  onChange={(e) => setCountText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void start();
                  }}
                  aria-label="출제할 단어 개수"
                  className="w-44 min-w-24 border-b border-ink/15 bg-transparent pb-2 pr-2 font-serif text-8xl supports-[field-sizing:content]:w-auto [field-sizing:content] font-bold leading-none tabular-nums tracking-[-0.03em] text-ink outline-none transition-colors focus:border-ink"
                />
                <span className="text-xl text-ink/60">개</span>
              </div>

              <input
                type="range"
                min={limit === 0 ? 0 : 1}
                // max가 min보다 작으면 브라우저가 값을 제멋대로 잡는다.
                max={Math.max(limit, 1)}
                disabled={limit === 0}
                value={size}
                onChange={(e) => setCountText(e.target.value)}
                aria-label="출제할 단어 개수 조절"
                className="mt-8 h-1 w-full max-w-md cursor-pointer accent-ink"
              />

              <div className="mt-8">
                <SubtleButton
                  onClick={() => setShuffle((prev) => !prev)}
                  aria-pressed={shuffle}
                  className={cn(
                    "h-9 border-ink/15 px-4 text-sm text-ink/75",
                    shuffle && "border-ink bg-ink text-cream hover:text-cream",
                  )}
                >
                  {shuffle ? "랜덤 섞기 ON" : "랜덤 섞기"}
                </SubtleButton>
              </div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={nyaki("fighting")}
              alt=""
              width={1792}
              height={2400}
              className="hidden h-auto w-48 shrink-0 sm:block"
            />
          </div>

          {error ? <p className="mt-6 text-sm text-red-700">{error}</p> : null}

          <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-4">
            <PrimaryButton
              onClick={start}
              disabled={!due || size < 1 || loading || picked.length === 0}
              className="group relative h-12 min-w-44 px-8 text-base hover:bg-ink/85"
            >
              {loading ? null : <CatEarsMark />}
              {loading ? "불러오는 중…" : "시작하기"}
            </PrimaryButton>
            {/* 연습 모드 — 채점 없이 넘겨 보기. 고른 단어장을 그대로 넘긴다(안 골랐으면 전체). */}
            <Link
              href={
                showBookPicker && selected.length > 0
                  ? `/review/practice?books=${selected.map(encodeURIComponent).join(",")}`
                  : "/review/practice"
              }
              className="text-base text-ink/75 underline decoration-ink/30 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
            >
              연습 모드 — 기록 없이 넘겨 보기
            </Link>
          </div>
        </section>

        {showBookPicker ? (
          <aside className="flex flex-col gap-1 lg:border-l lg:border-ink/10 lg:pl-8 [&_button]:text-sm">
            <p className="mb-3 px-3 text-sm font-medium text-ink">
              단어장 고르기
            </p>
            {bookList}
          </aside>
        ) : null}
      </main>
    );
  }

  return (
    // 큰 화면에서는 오른쪽에 싸울 준비를 한 냐키가 선다.
    <div className="flex items-center justify-center lg:gap-2 lg:px-6">
      <main
        className={cn(
          SCREEN,
          "mx-auto grid w-full max-w-3xl items-center gap-12 px-6 py-14 lg:mx-0 lg:pr-0",
          // 넓으면 왼쪽에 시작 흐름, 오른쪽에 단어장 목록. 좁으면 위아래로 쌓인다.
          // 앱은 폭과 상관없이 위아래로 — 분홍 카드, 개수 카드, 단어장 카드 순.
          showBookPicker && !appMode ? "sm:grid-cols-[1fr_17rem]" : "max-w-xl",
          appMode && "content-start items-start gap-4",
        )}
      >
        <div className="flex flex-col items-center text-center">
          {appMode ? (
            <AppTestHeader loading={loading} dueCount={dueCount} />
          ) : null}
          <p aria-hidden className="web-only text-lg text-ink/75">
            /ᐠ .⑅.ᐟ\ﾉ
          </p>

          <h1 className="web-only mt-5 flex items-center justify-center gap-2.5 text-2xl font-semibold tracking-tight text-ink">
            {/* 픽셀 폰트는 한자·한글이 없다 — 이 가나 문구에만 쓴다 */}
            <span className="font-pixel text-xl">テスト</span>
            <span>테스트</span>
          </h1>

          <p className="web-only mt-3 text-sm text-ink/60">
            {loading ? (
              "단어를 세는 중이냥"
            ) : dueCount === 0 ? (
              "오늘은 복습할 단어가 없다냥"
            ) : (
              <>
                복습할 때가 된 단어{" "}
                <span className="font-semibold tabular-nums text-ink">
                  {dueCount}
                </span>
                개가 기다리는 중이냥
              </>
            )}
          </p>

          {/* 앱에서는 개수 · 섞기를 카드 하나에 담는다. 웹은 감싸도 모양이 같다. */}
          <div
            className={cn(
              "flex w-full flex-col items-center",
              appMode &&
                "mt-4 rounded-3xl border border-taupe/70 px-5 pb-6 pt-5",
            )}
          >
            {appMode ? (
              <p className="self-start text-base font-semibold text-ink">
                몇 개 볼까요?
              </p>
            ) : null}
            <div
              className={cn(
                "mt-12 flex items-end justify-center gap-2",
                appMode && "mt-4",
              )}
            >
              <input
                type="number"
                inputMode="numeric"
                min={limit === 0 ? 0 : 1}
                max={limit}
                disabled={limit === 0}
                value={countValue}
                onChange={(e) => setCountText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void start();
                }}
                aria-label="출제할 단어 개수"
                className="w-24 border-b border-taupe/60 bg-transparent pb-1.5 text-center text-4xl font-semibold tabular-nums text-ink outline-none transition focus:border-ink"
              />
              <span className="pb-2.5 text-sm text-ink/60">개</span>
            </div>

            <input
              type="range"
              min={limit === 0 ? 0 : 1}
              // max가 min보다 작으면 브라우저가 값을 제멋대로 잡는다.
              max={Math.max(limit, 1)}
              disabled={limit === 0}
              value={size}
              onChange={(e) => setCountText(e.target.value)}
              aria-label="출제할 단어 개수 조절"
              className="mt-8 h-1 w-full max-w-xs cursor-pointer accent-ink"
            />

            <SubtleButton
              onClick={() => setShuffle((prev) => !prev)}
              aria-pressed={shuffle}
              className={cn(
                "mt-8 px-3.5 py-1.5 text-xs",
                appMode && "mt-6 rounded-full",
                shuffle && "border-ink bg-ink text-cream hover:text-cream",
              )}
            >
              {shuffle ? "랜덤 섞기 ON" : "랜덤 섞기"}
            </SubtleButton>
          </div>

          {error ? <p className="mt-6 text-sm text-red-700">{error}</p> : null}

          <PrimaryButton
            onClick={start}
            disabled={!due || size < 1 || loading || picked.length === 0}
            className={cn(
              "mt-10 gap-2 px-7 py-2.5",
              appMode && "mt-4 w-full rounded-full py-3.5",
            )}
          >
            {loading ? "불러오는 중…" : "시작하기"}
            {loading ? null : <span aria-hidden>→</span>}
          </PrimaryButton>

          {/* 연습 모드 — 채점 없이 넘겨 보기. 고른 단어장을 그대로 넘긴다(안 골랐으면 전체). */}
          <Link
            href={
              showBookPicker && selected.length > 0
                ? `/review/practice?books=${selected.map(encodeURIComponent).join(",")}`
                : "/review/practice"
            }
            className={cn(
              "mt-3 text-sm text-ink/60 underline-offset-4 transition-colors hover:text-ink hover:underline",
              appMode &&
                "mt-2.5 w-full rounded-full border border-taupe/70 py-3 text-center font-medium text-ink no-underline hover:border-ink/40 hover:no-underline",
            )}
          >
            연습 모드 — 기록 없이 넘겨 보기
          </Link>
        </div>

        {/* 단어장 — 칩을 늘어놓으면 개수가 늘수록 줄이 접힌다. 세로 목록이 읽기 쉽다. */}
        {showBookPicker ? (
          // 사이드바와 같은 순서로 묶는다 — 폴더들, 그다음 폴더 밖 단어장.
          <div
            className={
              appMode
                ? "flex flex-col gap-1 rounded-3xl border border-taupe/70 p-3"
                : "flex flex-col gap-1 sm:border-l sm:border-taupe/30 sm:pl-6"
            }
          >
            {appMode ? (
              <p className="mb-1 px-2 pt-1 text-base font-semibold text-ink">
                단어장 고르기
              </p>
            ) : null}
            {bookList}
          </div>
        ) : null}
      </main>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={nyaki("fighting")}
        alt=""
        width={1792}
        height={2400}
        className="web-only hidden h-auto w-[min(320px,24vw)] shrink-0 lg:block"
      />
    </div>
  );
}
