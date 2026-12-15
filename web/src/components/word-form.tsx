"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { RichField } from "@/components/rich-field";
import {
  FieldLabel,
  GhostButton,
  PageHeader,
  PrimaryButton,
  TextInput,
} from "@/components/ui";
import { WordPhotoField, type PhotoChange } from "@/components/word-photo-field";
import { removeWordPhoto, uploadWordPhoto } from "@/lib/api-client";
import { stripInline } from "@/lib/cloze";
import { WORD_PAGE_SIZE } from "@/lib/constants";
import { PHOTO_MESSAGES } from "@/lib/photo";
import { WORD_LIMITS } from "@/lib/word-limits";
import { activeWords, useVocab } from "@/lib/vocab-store";
import type { WordInput } from "@/lib/types";

interface WordFormProps {
  mode: "create" | "edit";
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

export function WordForm({ mode }: WordFormProps) {
  const params = useParams<{ id: string; wordId?: string }>();
  const router = useRouter();
  const { getWordBook, createWord, updateWord, deleteWord, replaceWord } =
    useVocab();
  const { getToken } = useAuth();

  const book = getWordBook(params.id);
  const existing = useMemo(() => {
    if (mode !== "edit" || !book || !params.wordId) return undefined;
    return activeWords(book).find((word) => word.id === params.wordId);
  }, [book, mode, params.wordId]);

  const [form, setForm] = useState<WordInput>(() => ({
    term: existing?.term ?? "",
    meaning: existing?.meaning ?? "",
    pronunciation: existing?.pronunciation ?? "",
    description: existing?.description ?? "",
    example: existing?.example ?? "",
    exampleMeaning: existing?.exampleMeaning ?? "",
    isBookmarked: existing?.isBookmarked ?? false,
    tags: existing?.tags ?? [],
  }));
  const [tagsText, setTagsText] = useState(
    () => (existing?.tags ?? []).join(", "),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [photo, setPhoto] = useState<PhotoChange>(null);
  const [saving, setSaving] = useState(false);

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
        await applyPhoto(created.id);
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
  async function applyPhoto(wordId: string) {
    if (!photo) return;
    try {
      const token = await getToken();
      if (!token) throw new Error(PHOTO_MESSAGES.failed);
      const word =
        photo.kind === "set"
          ? await uploadWordPhoto(token, wordId, photo.blob)
          : await removeWordPhoto(token, wordId);
      replaceWord(word);
    } catch (reason) {
      window.alert(
        reason instanceof Error ? reason.message : PHOTO_MESSAGES.failed,
      );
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
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-8 py-14 lg:px-12">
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
        description={book.title}
      />

      <form
        className="max-w-xl space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
      >
        <RichField
          label="단어"
          value={form.term}
          onChange={(next) => setField("term", next)}
          placeholder="cat"
          autoFocus
          error={errors.term}
        />

        <RichField
          label="의미"
          value={form.meaning}
          onChange={(next) => setField("meaning", next)}
          placeholder="고양이"
          error={errors.meaning}
        />

        <RichField
          label="발음"
          value={form.pronunciation ?? ""}
          onChange={(next) => setField("pronunciation", next)}
          placeholder="/kæt/"
          error={errors.pronunciation}
        />

        <RichField
          label="설명"
          multiline
          value={form.description ?? ""}
          onChange={(next) => setField("description", next)}
          placeholder="추가 메모"
          error={errors.description}
        />

        <RichField
          label="예문"
          multiline
          value={form.example ?? ""}
          onChange={(next) => setField("example", next)}
          placeholder="I have a cat."
          error={errors.example}
        />

        <RichField
          label="예문 뜻"
          multiline
          value={form.exampleMeaning ?? ""}
          onChange={(next) => setField("exampleMeaning", next)}
          placeholder="나는 고양이가 있다."
          error={errors.exampleMeaning}
        />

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
          <GhostButton type="button" onClick={() => router.back()}>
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
    </main>
  );
}
