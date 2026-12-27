"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { RichField } from "@/components/rich-field";
import { burstTicket, RollingNumber } from "@/components/ticket-burst";
import { TicketIcon } from "@/components/ticket-icon";
import {
  FieldLabel,
  GhostButton,
  PageHeader,
  PrimaryButton,
  TextInput,
} from "@/components/ui";
import { WordPhotoField, type PhotoChange } from "@/components/word-photo-field";
import {
  ApiError,
  fillWord,
  removeWordPhoto,
  uploadWordPhoto,
  type AiTickets,
} from "@/lib/api-client";
import { stripInline } from "@/lib/cloze";
import { WORD_PAGE_SIZE } from "@/lib/constants";
import { useFeatures } from "@/lib/features";
import { PHOTO_MESSAGES } from "@/lib/photo";
import { WORD_LIMITS } from "@/lib/word-limits";
import { activeWords, useVocab } from "@/lib/vocab-store";
import type { WordInput } from "@/lib/types";
import {
  clearWordDraft,
  peekWordDraft,
  saveLastBook,
  type WordDraft,
} from "@/lib/word-draft";

/** 시트로 열 때(휴대폰 냐키 /app) 저장한 단어 */
export interface SheetSaved {
  wordId: string;
  term: string;
  meaning: string;
  bookId: string;
  bookTitle: string;
  /** 카드 사진도 붙었나 */
  photo: boolean;
}

interface WordFormProps {
  mode: "create" | "edit";
  /**
   * 휴대폰 냐키(/app)의 시트로 열 때 — 주소 대신 이 단어장에서 열고, 머리말 없이 칸만 그린다.
   * 넣거나 취소하면 다른 화면으로 가지 않고 알린다(새 단어만).
   */
  sheet?: {
    bookId: string;
    onSaved: (saved: SheetSaved) => void;
    onCancel: () => void;
  };
}

/** 서식(굵게 · 형광 · 밑줄)을 넣을 수 있는 칸. 저장 값에 기호가 섞인다. */
const RICH_FIELDS = [
  "term",
  "meaning",
  "pronunciation",
  "description",
  "example",
  "exampleMeaning",
] as const;

type FieldErrors = Partial<
  Record<(typeof RICH_FIELDS)[number] | "tags", string>
>;

type RichKey = (typeof RICH_FIELDS)[number];

/** AI가 쓴 칸 — { 칸: { value: AI가 쓴 값, base: 쓰기 전 내 값 } }. */
export type AiWrote = Partial<Record<RichKey, { value: string; base: string }>>;

/**
 * AI로 채우기가 바꾼 칸과, 되돌릴 때 쓸 바꾸기 전 값 · 바꾸기 전 wrote. tagged는 'AI가 채움'
 * 표시를 붙일 칸(내 값으로 되돌리기만 한 칸은 빼고).
 */
interface AiFill {
  before: Partial<Record<RichKey, string>>;
  wrote: AiWrote;
  tagged: RichKey[];
}

type FillFields = Parameters<typeof aiChanges>[1];

/**
 * 지난번 AI가 쓴 칸 중 아직 손대지 않은 것 — { 칸: 쓰기 전 내 값 }. 단어를 바꾸고 다시 채우면
 * 이 칸들은 내 값으로 보고 새로 채운다(지난 단어의 발음 · 뜻이 남지 않게).
 */
export function aiOwned(
  form: WordInput,
  wrote: AiWrote,
): Partial<Record<RichKey, string>> {
  const owned: Partial<Record<RichKey, string>> = {};
  for (const [key, item] of Object.entries(wrote) as [
    RichKey,
    { value: string; base: string },
  ][]) {
    if ((form[key] ?? "") === item.value) owned[key] = item.base;
  }
  return owned;
}

/**
 * AI로 (다시) 채우기 — 지난 AI 값이 남은 칸은 내 값으로 보고 aiChanges를 고르고, 이번에 안 채운
 * 그런 칸은 내 값으로 되돌린다. 바꿀 칸과 새 wrote를 돌려준다.
 */
export function aiRefill(
  form: WordInput,
  fill: FillFields,
  wrote: AiWrote,
): { changes: Partial<Record<RichKey, string>>; wrote: AiWrote } {
  const owned = aiOwned(form, wrote);
  const changes = aiChanges({ ...form, ...owned }, fill);
  for (const [key, base] of Object.entries(owned) as [RichKey, string][]) {
    if (!(key in changes) && (form[key] ?? "") !== base) changes[key] = base;
  }
  const next: AiWrote = { ...wrote };
  for (const [key, value] of Object.entries(changes) as [RichKey, string][]) {
    const base = key in owned ? (owned[key] ?? "") : (form[key] ?? "");
    if (value === base) delete next[key];
    else next[key] = { value, base };
  }
  return { changes, wrote: next };
}

/**
 * AI 결과 중 실제로 바꿀 칸 — 발음 · 의미 · 설명은 비어 있을 때만, 예문은 다듬은 것으로
 * (없으면 새로), 예문 뜻은 예문이 바뀌었거나 비어 있을 때 맞춘다.
 */
export function aiChanges(
  form: WordInput,
  fill: {
    reading: string;
    meaning: string;
    explanation: string;
    example: string;
    exampleMeaning: string;
  },
): Partial<Record<RichKey, string>> {
  const empty = (value: string | undefined) => !stripInline(value ?? "").trim();
  const next: Partial<Record<RichKey, string>> = {};
  if (empty(form.pronunciation) && fill.reading) {
    next.pronunciation = fill.reading;
  }
  if (empty(form.meaning) && fill.meaning) next.meaning = fill.meaning;
  if (empty(form.description) && fill.explanation) {
    next.description = fill.explanation;
  }
  const example = stripInline(form.example ?? "").trim();
  if (fill.example && fill.example !== example) next.example = fill.example;
  // 예문이 없으면 예문 뜻도 두지 않는다.
  const hasExample = next.example !== undefined || example !== "";
  if (
    fill.exampleMeaning &&
    hasExample &&
    (next.example !== undefined || empty(form.exampleMeaning))
  ) {
    next.exampleMeaning = fill.exampleMeaning;
  }
  return next;
}

export function WordForm({ mode, sheet }: WordFormProps) {
  const params = useParams<{ id: string; wordId?: string }>();
  const router = useRouter();
  const {
    wordBooks,
    getWordBook,
    createWord,
    updateWord,
    deleteWord,
    replaceWord,
  } = useVocab();
  const { getToken } = useAuth();
  const features = useFeatures();
  const aiOn = mode === "create" && features?.aiChat === true;

  // 새 단어는 넣을 단어장을 폼 안에서 바꿀 수 있다 — 냐키 채팅에서 끌어 온 단어는
  // 마지막에 넣은 단어장으로 열리니, 주소를 옮기지 않고 행선지만 바꾼다.
  const [targetId, setTargetId] = useState(sheet?.bookId ?? params.id);
  const book = getWordBook(mode === "create" ? targetId : params.id);
  const existing = useMemo(() => {
    if (mode !== "edit" || !book || !params.wordId) return undefined;
    return activeWords(book).find((word) => word.id === params.wordId);
  }, [book, mode, params.wordId]);

  // 채팅에서 넘어온 초안 — 처음 그릴 때 한 번만 읽는다(지우는 건 아래 이펙트).
  const [draft] = useState<WordDraft | null>(() =>
    mode === "create" ? peekWordDraft() : null,
  );
  const [form, setForm] = useState<WordInput>(() => ({
    term: existing?.term ?? draft?.term ?? "",
    meaning: existing?.meaning ?? "",
    pronunciation: existing?.pronunciation ?? "",
    description: existing?.description ?? "",
    example: existing?.example ?? draft?.example ?? "",
    exampleMeaning: existing?.exampleMeaning ?? draft?.exampleMeaning ?? "",
    isBookmarked: existing?.isBookmarked ?? false,
    tags: existing?.tags ?? [],
  }));
  const [tagsText, setTagsText] = useState(
    () => (existing?.tags ?? []).join(", "),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [photo, setPhoto] = useState<PhotoChange>(null);
  const [saving, setSaving] = useState(false);
  const [filling, setFilling] = useState(false);
  const [aiFill, setAiFill] = useState<AiFill | null>(null);
  // AI가 쓴 칸(aiRefill) — 다시 채울 때 지난 AI 값을 알아보려고.
  const aiWrote = useRef<AiWrote>({});
  const [aiError, setAiError] = useState<string>();
  const [tickets, setTickets] = useState<AiTickets | null>(null);
  const autoFilled = useRef(false);
  // 티켓을 쓸 때 큰 티켓이 화면 가운데에서 찢어져 남은 장수로 날아간다 — 채팅에서
  // 'AI로 채우기'로 열어 단추가 그려지기 전에 채울 때도.
  const ticketCountRef = useRef<HTMLSpanElement>(null);
  const formRef = useRef(form);
  formRef.current = form;

  useEffect(() => {
    if (draft) clearWordDraft();
  }, [draft]);

  // 'AI로 채우기'로 끌어 온 단어는 폼이 열리면 한 번 채운다(AI를 쓸 수 있는 걸 안 뒤에).
  useEffect(() => {
    if (!draft?.ai || !aiOn || autoFilled.current) return;
    autoFilled.current = true;
    void fillWithAi();
    // fillWithAi는 매번 새로 만들어지지만 처음 한 번만 부른다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, aiOn]);

  const shownTickets = tickets ?? (aiOn ? (features?.aiTickets ?? null) : null);
  const noTickets = shownTickets !== null && shownTickets.left <= 0;

  if (!book) {
    return (
      <main className="mx-auto w-full max-w-6xl px-8 py-14 lg:px-12">
        <PageHeader title="단어장을 찾을 수 없습니다" />
      </main>
    );
  }

  if (mode === "edit" && !existing) {
    return (
      <main className="mx-auto w-full max-w-6xl px-8 py-14 lg:px-12">
        <PageHeader title="단어를 찾을 수 없습니다" />
      </main>
    );
  }

  function splitTags(text: string) {
    return text
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0);
  }

  function validate() {
    const tags = splitTags(tagsText);
    const next: FieldErrors = {};
    // 서식만 걸린 빈 글자(`++ ++`)는 비어 있는 것이다.
    if (!stripInline(form.term).trim()) next.term = "단어를 입력해 주세요";
    if (!stripInline(form.meaning).trim()) {
      next.meaning = "의미를 입력해 주세요";
    }
    // 서식 칸은 입력 중에 글자 수를 막지 않는다 — 서버 한도는 기호까지 센다.
    for (const key of RICH_FIELDS) {
      const limit = WORD_LIMITS[key];
      if (!next[key] && (form[key] ?? "").length > limit) {
        next[key] = `서식 기호를 포함해 ${limit}자까지 넣을 수 있어요`;
      }
    }
    if (tags.length > WORD_LIMITS.tags) {
      next.tags = `태그는 ${WORD_LIMITS.tags}개까지 넣을 수 있어요`;
    } else if (tags.some((tag) => tag.length > WORD_LIMITS.tag)) {
      next.tags = `태그 하나는 ${WORD_LIMITS.tag}자까지예요`;
    }
    setErrors(next);
    return Object.values(next).every((message) => !message);
  }

  async function handleSubmit() {
    if (!book || !validate()) return;

    const tags = splitTags(tagsText);
    const payload: WordInput = { ...form, tags };

    setSaving(true);
    try {
      if (mode === "create") {
        const created = await createWord(book.id, payload);
        saveLastBook(book.id);
        const photoSaved = await applyPhoto(created.id);
        if (sheet) {
          sheet.onSaved({
            wordId: created.id,
            term: stripInline(payload.term).trim(),
            meaning: stripInline(payload.meaning).trim(),
            bookId: book.id,
            bookTitle: book.title,
            photo: photo?.kind === "set" && photoSaved,
          });
          return;
        }
        // 새 단어는 목록 맨 끝에 추가되므로(전체/최신순 기준), 그 단어가
        // 실제로 있는 페이지로 이동한다 — 항상 1페이지로 보내지 않는다.
        const newCount = activeWords(book).length + 1;
        const targetPage = Math.ceil(newCount / WORD_PAGE_SIZE);
        router.push(`/word-books/${book.id}?page=${targetPage}`);
      } else {
        if (existing) {
          await updateWord(book.id, existing.id, payload);
          await applyPhoto(existing.id);
        }
        router.push(`/word-books/${book.id}`);
      }
    } catch (reason) {
      window.alert(
        reason instanceof Error ? reason.message : "단어를 저장하지 못했어요.",
      );
    } finally {
      setSaving(false);
    }
  }

  /**
   * 단어를 저장한 뒤 사진을 올리거나 뺀다. 새 단어는 서버에 생긴 뒤라야 사진을
   * 붙일 수 있다. 사진만 실패하면 단어는 저장된 채로 알려 준다 — 다시 누르면
   * 새 단어가 하나 더 생기니 폼에 머물지 않는다.
   */
  async function applyPhoto(wordId: string): Promise<boolean> {
    if (!photo) return false;
    try {
      const token = await getToken();
      if (!token) throw new Error(PHOTO_MESSAGES.failed);
      const word =
        photo.kind === "set"
          ? await uploadWordPhoto(token, wordId, photo.blob)
          : await removeWordPhoto(token, wordId);
      replaceWord(word);
      return true;
    } catch (reason) {
      window.alert(
        reason instanceof Error ? reason.message : PHOTO_MESSAGES.failed,
      );
      return false;
    }
  }

  async function handleDelete() {
    if (!book || !existing) return;
    if (!window.confirm(`"${stripInline(existing.term)}" 단어를 삭제할까요?`)) {
      return;
    }
    try {
      await deleteWord(book.id, existing.id);
      router.push(`/word-books/${book.id}`);
    } catch (reason) {
      window.alert(
        reason instanceof Error ? reason.message : "단어를 삭제하지 못했어요.",
      );
    }
  }

  function setField<K extends keyof WordInput>(key: K, value: WordInput[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    // 손으로 고치기 시작하면 되돌리기는 거둔다 — 고친 걸 덮어쓰지 않게.
    if (aiFill && key in aiFill.before) setAiFill(null);
  }

  /** 단어(와 예문)를 보내 빈 칸을 채우고 예문을 다듬는다. 티켓 한 장. */
  async function fillWithAi() {
    const word = stripInline(form.term).trim();
    if (filling || !word) {
      if (!word) setAiError("단어를 먼저 적어 주세요.");
      return;
    }
    setFilling(true);
    setAiError(undefined);
    // 보내는 순간 티켓을 찢는다 — 못 채우면 숫자는 그대로 돌아간다.
    burstTicket(null, ticketCountRef.current);
    try {
      const token = await getToken();
      if (!token) throw new ApiError("다시 로그인해 주세요.", 401);
      // 지난 AI 값은 보내지 않는다 — 내 값(없으면 빈 칸)으로.
      const mine = { ...form, ...aiOwned(form, aiWrote.current) };
      const result = await fillWord(token, {
        word,
        meaning: stripInline(mine.meaning).trim(),
        example: stripInline(mine.example ?? "").trim(),
        exampleMeaning: stripInline(mine.exampleMeaning ?? "").trim(),
      });
      setTickets(result.tickets);
      // 기다리는 사이 고친 칸이 있을 수 있다 — 지금 값을 보고 고른다.
      const current = formRef.current;
      const previous = aiWrote.current;
      const { changes, wrote } = aiRefill(current, result, previous);
      const before: AiFill["before"] = {};
      for (const key of Object.keys(changes) as RichKey[]) {
        before[key] = current[key] ?? "";
      }
      aiWrote.current = wrote;
      setForm((prev) => ({ ...prev, ...changes }));
      setAiFill(
        Object.keys(changes).length
          ? {
              before,
              wrote: previous,
              tagged: (Object.keys(changes) as RichKey[]).filter(
                (key) => key in wrote,
              ),
            }
          : null,
      );
    } catch (reason) {
      setAiError(
        reason instanceof Error ? reason.message : "지금은 채우지 못했어요.",
      );
    } finally {
      setFilling(false);
    }
  }

  function undoAiFill() {
    if (!aiFill) return;
    setForm((prev) => ({ ...prev, ...aiFill.before }));
    aiWrote.current = aiFill.wrote;
    setAiFill(null);
  }

  const filled = (key: RichKey) =>
    aiFill?.tagged.includes(key) ? "ai-filled" : undefined;
  const ticketsLeft = shownTickets
    ? Math.max(shownTickets.left - (filling ? 1 : 0), 0)
    : 0;

  // 시트에서는 머리말 · 단어장 경로 없이 칸만(제목은 시트 머리말에 있다).
  const Wrapper = sheet ? "div" : "main";
  return (
    <Wrapper
      className={
        sheet
          ? "w-full px-5 pb-10 pt-5"
          : "mx-auto w-full max-w-6xl px-8 py-14 lg:px-12"
      }
    >
      {sheet ? null : (
        <>
          <div className="mb-7 text-xs text-umber/40">
            <Link href="/word-books" className="transition-colors hover:text-ink">
              단어장
            </Link>
            <span className="mx-1.5">/</span>
            <Link href={`/word-books/${book.id}`} className="transition-colors hover:text-ink">
              {book.title}
            </Link>
          </div>

          <PageHeader
            title={mode === "create" ? "단어 추가" : "단어 수정"}
            description={
              mode === "create" && wordBooks.length > 1 ? undefined : book.title
            }
          />
        </>
      )}

      <form
        className="max-w-xl space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
      >
        {mode === "create" && wordBooks.length > 1 ? (
          <div>
            <FieldLabel>단어장</FieldLabel>
            <select
              value={book.id}
              onChange={(event) => setTargetId(event.target.value)}
              aria-label="단어를 넣을 단어장"
              className="w-full rounded-xl border border-taupe/40 bg-transparent px-3.5 py-2.5 text-sm text-ink outline-none focus:border-ink"
            >
              {wordBooks.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <RichField
          label="단어"
          value={form.term}
          onChange={(next) => setField("term", next)}
          placeholder="cat"
          autoFocus={!draft}
          error={errors.term}
        />

        {aiOn ? (
          <div className="-mt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void fillWithAi()}
                disabled={filling || noTickets}
                className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink/40 disabled:opacity-40"
              >
                <SparkIcon />
                {filling ? "채우는 중…" : "AI로 채우기"}
                <span className="inline-flex items-center gap-0.5 text-ink/45">
                  <TicketIcon className="size-3" />1
                </span>
              </button>
              {shownTickets ? (
                <span
                  aria-label={`AI 티켓 ${shownTickets.limit}장 중 ${ticketsLeft}장 남음`}
                  className="inline-flex items-center gap-1 text-[11px] tabular-nums text-ink/45"
                >
                  <TicketIcon />
                  <span ref={ticketCountRef}>
                    <RollingNumber value={ticketsLeft} />
                  </span>{" "}
                  / {shownTickets.limit.toLocaleString("ko-KR")}
                </span>
              ) : null}
              {aiFill ? (
                <button
                  type="button"
                  onClick={undoAiFill}
                  className="ml-auto text-xs text-ink/55 underline decoration-ink/25 underline-offset-2 transition-colors hover:text-ink"
                >
                  되돌리기
                </button>
              ) : null}
            </div>
            {aiError ? (
              <p role="alert" className="mt-1.5 text-xs text-red-700">
                {aiError}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-ink/40">
                빈 칸은 채우고 예문은 다듬어요.
              </p>
            )}
          </div>
        ) : null}

        <div className={filled("meaning")}>
          <RichField
            label="의미"
            value={form.meaning}
            onChange={(next) => setField("meaning", next)}
            placeholder="고양이"
            error={errors.meaning}
          />
        </div>

        <div className={filled("pronunciation")}>
          <RichField
            label="발음"
            value={form.pronunciation ?? ""}
            onChange={(next) => setField("pronunciation", next)}
            placeholder="/kæt/"
            error={errors.pronunciation}
          />
        </div>

        <div className={filled("description")}>
          <RichField
            label="설명"
            multiline
            value={form.description ?? ""}
            onChange={(next) => setField("description", next)}
            placeholder="추가 메모"
            error={errors.description}
          />
        </div>

        <div className={filled("example")}>
          <RichField
            label="예문"
            multiline
            value={form.example ?? ""}
            onChange={(next) => setField("example", next)}
            placeholder="I have a cat."
            error={errors.example}
          />
        </div>

        <div className={filled("exampleMeaning")}>
          <RichField
            label="예문 뜻"
            multiline
            value={form.exampleMeaning ?? ""}
            onChange={(next) => setField("exampleMeaning", next)}
            placeholder="나는 고양이가 있다."
            error={errors.exampleMeaning}
          />
        </div>

        <WordPhotoField
          savedUrl={existing?.photoUrl}
          change={photo}
          onChange={setPhoto}
        />

        <div>
          <FieldLabel>태그</FieldLabel>
          <TextInput
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="N3, 조사 (쉼표로 구분)"
          />
          {errors.tags ? (
            <p className="mt-1 text-xs text-red-700">{errors.tags}</p>
          ) : null}
        </div>

        <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-umber/60">
          <input
            type="checkbox"
            className="size-4 rounded border-taupe/60 accent-ink"
            checked={form.isBookmarked ?? false}
            onChange={(e) => setField("isBookmarked", e.target.checked)}
          />
          북마크
        </label>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-taupe/25 pt-6">
          <PrimaryButton type="submit" disabled={saving}>
            {saving && photo?.kind === "set"
              ? "올리는 중…"
              : mode === "create"
                ? "추가"
                : "저장"}
          </PrimaryButton>
          <GhostButton
            type="button"
            onClick={() => (sheet ? sheet.onCancel() : router.back())}
          >
            취소
          </GhostButton>
          {mode === "edit" ? (
            <GhostButton
              type="button"
              className="ml-auto text-umber/45 hover:bg-transparent hover:text-red-600"
              onClick={() => void handleDelete()}
            >
              삭제
            </GhostButton>
          ) : null}
        </div>
      </form>
    </Wrapper>
  );
}

/** AI 반짝 아이콘(선 두께 1.8, 24 칸 기준). */
function SparkIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinejoin="round"
      className="size-3.5"
    >
      <path d="M12 3.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5Z" />
      <path d="M18.5 15.5c.25 1.6 1 2.35 2.5 2.5-1.5.25-2.25 1-2.5 2.5-.25-1.5-1-2.25-2.5-2.5 1.5-.15 2.25-.9 2.5-2.5Z" />
    </svg>
  );
}
