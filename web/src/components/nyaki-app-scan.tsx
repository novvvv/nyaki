"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { AppSheet } from "@/components/nyaki-app-sheets";
import {
  ApiError,
  scanWordPage,
  type AiTickets,
  type ScannedWord,
} from "@/lib/api-client";
import { parseInline } from "@/lib/cloze";
import { blobToBase64, PhotoError, shrinkScanPhoto } from "@/lib/photo";
import type { WordInput } from "@/lib/types";
import { useVocab } from "@/lib/vocab-store";

/**
 * 휴대폰 단어장의 '사진으로 넣기'(실험) — 단어장 시트에서 단어장을 열고 [사진으로 넣기]로 연다.
 *
 * 차례: 사진 고르기 → 읽는 중(냐키가 읽는다, 티켓 한 장) → 확인 → 넣는 중 → 다 넣음.
 * 확인에서 넣을 단어를 고르고(체크), 줄을 눌러 고치고, 넣을 단어장을 정해 [N개 넣기]로 한 번에 넣는다.
 * 냐키는 책에 있는 것만 옮긴다(읽기만 없으면 채운다). 단어 저장에는 뜻이 꼭 있어야 해서,
 * 뜻이 없는 단어는 뜻을 적어야 고를 수 있다. 넣을 단어장에 이미 있는 단어는 '이미 있음'으로 빼 둔다.
 */

const SAY = {
  title: "사진으로 넣기",
  beta: "실험",
  lead: "단어장 페이지를 찍거나 골라 달라냥.\n냐키가 단어 · 읽기 · 뜻 · 예문을 읽어 오겠다냥.",
  cost: "사진 한 장에 티켓 1장을 쓴다냥. 단어를 못 찾으면 티켓은 그대로다냥.",
  pick: "사진 찍기 · 고르기",
  reading: "냐키가 읽는 중이다냥…",
  check: "냐키가 잘못 읽을 수 있다냥. 넣기 전에 확인해 달라냥.",
  target: "넣을 단어장",
  found: (count: number) => `${count}개 읽었다냥`,
  picked: (count: number) => `${count}개 고름`,
  all: "모두 고르기",
  none: "모두 빼기",
  exists: "이미 있음",
  noMeaning: "뜻이 없다냥 · 적어야 넣을 수 있다냥",
  doneEdit: "다 고쳤다",
  retake: "다시 찍기",
  save: (count: number) => `${count}개 넣기`,
  saving: (done: number, total: number) => `넣는 중이다냥… ${done}/${total}`,
  saveFailed: (count: number) => `${count}개는 못 넣었다냥. 다시 눌러 달라냥.`,
  done: (count: number, title: string) => `${count}개를 ‘${title}’에 넣었다냥!`,
  again: "한 장 더 찍기",
  toBook: "단어장 보기",
  failed: "사진을 읽지 못했다냥. 조금 뒤 다시 해 달라냥.",
} as const;

type Step = "pick" | "reading" | "review" | "saving" | "done";

/** 확인 목록의 한 줄 — 읽은 단어 + 고름 여부. 고친 값도 여기에 바로 담는다. */
interface Row extends ScannedWord {
  key: string;
  checked: boolean;
}

type Field = "word" | "reading" | "meaning" | "example" | "exampleMeaning";

const FIELDS: { key: Field; label: string; long?: boolean }[] = [
  { key: "word", label: "단어" },
  { key: "reading", label: "읽기" },
  { key: "meaning", label: "뜻" },
  { key: "example", label: "예문", long: true },
  { key: "exampleMeaning", label: "예문 뜻", long: true },
];

function plain(text: string | undefined): string {
  return parseInline(text ?? "")
    .map((token) => token.text)
    .join("")
    .trim();
}

/** 단어 저장에는 단어와 뜻이 꼭 있어야 한다. */
function savable(row: Row): boolean {
  return row.word.trim() !== "" && row.meaning.trim() !== "";
}

function toInput(row: Row): WordInput {
  const example = row.example.trim();
  return {
    term: row.word.trim(),
    meaning: row.meaning.trim(),
    pronunciation: row.reading.trim() || undefined,
    example: example || undefined,
    exampleMeaning: (example && row.exampleMeaning.trim()) || undefined,
  };
}

export function ScanSheet({
  bookId,
  onClose,
  onTickets,
}: {
  /** 처음 넣을 단어장(연 단어장) */
  bookId: string;
  /** 닫기 — 단어를 넣었으면 넣은 단어장 id */
  onClose: (savedTo: string | null) => void;
  /** 사진을 읽은 뒤 남은 티켓 — 채팅 머리말 숫자를 바꾼다 */
  onTickets?: (tickets: AiTickets) => void;
}) {
  const { getToken } = useAuth();
  const { wordBooks, createWord } = useVocab();
  const [step, setStep] = useState<Step>("pick");
  const [preview, setPreview] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [targetId, setTargetId] = useState(bookId);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  // 이번에 넣은 단어 수 — 몇 개가 실패해 다시 눌러도 다 넣으면 합쳐 알린다.
  const [savedCount, setSavedCount] = useState(0);
  const [savedTo, setSavedTo] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // 고른 사진 미리 보기 — 바뀌거나 닫으면 놓아준다.
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const target =
    wordBooks.find((item) => item.id === targetId) ?? wordBooks[0] ?? null;
  const existing = useMemo(
    () => new Set((target?.words ?? []).map((word) => plain(word.term))),
    [target],
  );
  const isDup = (row: Row) => existing.has(row.word.trim());
  const isPicked = (row: Row) => row.checked && savable(row);
  const pickedCount = rows.filter(isPicked).length;
  const pickable = rows.filter(savable);
  const allPicked = pickable.length > 0 && pickable.every((row) => row.checked);

  function choosePhoto() {
    setError("");
    fileRef.current?.click();
  }

  async function read(file: File) {
    setError("");
    setPreview(URL.createObjectURL(file));
    setStep("reading");
    try {
      const blob = await shrinkScanPhoto(file);
      const data = await blobToBase64(blob);
      const token = await getToken();
      if (!token) throw new Error("no token");
      const result = await scanWordPage(token, {
        data,
        mediaType: "image/jpeg",
      });
      if (!alive.current) return;
      onTickets?.(result.tickets);
      setRows(
        result.words.map((word, index) => {
          const row: Row = { ...word, key: `w${index}`, checked: true };
          row.checked = savable(row) && !existing.has(row.word.trim());
          return row;
        }),
      );
      setEditing(null);
      setStep("review");
    } catch (reason) {
      if (!alive.current) return;
      setError(
        reason instanceof PhotoError || reason instanceof ApiError
          ? reason.message
          : SAY.failed,
      );
      setStep("pick");
    } finally {
      if (alive.current) setPreview(null);
    }
  }

  function change(key: string, field: Field, value: string) {
    setRows((prev) =>
      prev.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, [field]: value };
        // 뜻을 처음 적으면 바로 고른다 — 뜻이 없어 빼 둔 단어다.
        if (field === "meaning" && !savable(row) && savable(next)) {
          next.checked = true;
        }
        return next;
      }),
    );
  }

  function toggle(key: string) {
    setRows((prev) =>
      prev.map((row) =>
        row.key === key ? { ...row, checked: !row.checked } : row,
      ),
    );
  }

  function toggleAll() {
    setRows((prev) => prev.map((row) => ({ ...row, checked: !allPicked })));
  }

  /** 넣을 단어장을 바꾸면 그 단어장에 이미 있는 단어는 뺀다. */
  function changeTarget(id: string) {
    setTargetId(id);
    const words = wordBooks.find((item) => item.id === id)?.words ?? [];
    const terms = new Set(words.map((word) => plain(word.term)));
    setRows((prev) =>
      prev.map((row) =>
        terms.has(row.word.trim()) ? { ...row, checked: false } : row,
      ),
    );
  }

  async function save() {
    const picked = rows.filter(isPicked);
    if (picked.length === 0 || !target) return;
    setError("");
    setEditing(null);
    setStep("saving");
    setProgress({ done: 0, total: picked.length });
    const saved = new Set<string>();
    for (const [index, row] of picked.entries()) {
      try {
        await createWord(target.id, toInput(row));
        saved.add(row.key);
      } catch {
        // 못 넣은 줄은 목록에 남겨 다시 넣게 한다.
      }
      if (alive.current) setProgress({ done: index + 1, total: picked.length });
    }
    if (!alive.current) return;
    const total = savedCount + saved.size;
    setSavedCount(total);
    if (saved.size > 0) setSavedTo(target.id);
    if (saved.size === picked.length) {
      setStep("done");
      return;
    }
    setRows((prev) => prev.filter((row) => !saved.has(row.key)));
    setError(SAY.saveFailed(picked.length - saved.size));
    setStep("review");
  }

  function again() {
    setRows([]);
    setSavedCount(0);
    setStep("pick");
    choosePhoto();
  }

  const close = () => onClose(savedTo);

  return (
    <AppSheet
      title={SAY.title}
      onClose={close}
      action={<span className="nyk-beta">{SAY.beta}</span>}
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        aria-label="단어장 사진"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void read(file);
        }}
      />
      <div className="nyk-books nyk-scan">
        {step === "pick" ? (
          <>
            <p className="nyk-scan-lead">{SAY.lead}</p>
            <p className="nyk-review-note">{SAY.cost}</p>
            <div className="nyk-book-actions single">
              <button type="button" className="primary" onClick={choosePhoto}>
                {SAY.pick}
              </button>
            </div>
            {error ? (
              <p className="nyk-scan-error" role="alert">
                {error}
              </p>
            ) : null}
          </>
        ) : step === "reading" ? (
          <div className="nyk-scan-reading" role="status">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- 방금 고른 사진(blob:)이다
              <img src={preview} alt="" className="nyk-scan-photo" />
            ) : null}
            <p>{SAY.reading}</p>
          </div>
        ) : step === "done" ? (
          <div className="nyk-scan-done" role="status">
            <p>{SAY.done(savedCount, target?.title ?? "")}</p>
            <div className="nyk-book-actions">
              <button type="button" className="primary" onClick={close}>
                {SAY.toBook}
              </button>
              <button type="button" onClick={again}>
                {SAY.again}
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="nyk-scan-lead">{SAY.check}</p>
            <label className="nyk-scan-target">
              <span>{SAY.target}</span>
              <select
                value={target?.id ?? ""}
                disabled={step === "saving"}
                onChange={(event) => changeTarget(event.target.value)}
              >
                {wordBooks.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="nyk-scan-count">
              <span>
                {SAY.found(rows.length)} · {SAY.picked(pickedCount)}
              </span>
              <button
                type="button"
                disabled={step === "saving" || pickable.length === 0}
                onClick={toggleAll}
              >
                {allPicked ? SAY.none : SAY.all}
              </button>
            </div>
            <ul className="nyk-scan-list">
              {rows.map((row) => {
                const open = editing === row.key;
                const ok = savable(row);
                return (
                  <li key={row.key} className={isPicked(row) ? "on" : ""}>
                    <div className="nyk-scan-row">
                      <input
                        type="checkbox"
                        aria-label={`${row.word || "단어"} 넣기`}
                        checked={isPicked(row)}
                        disabled={!ok || step === "saving"}
                        onChange={() => toggle(row.key)}
                      />
                      <button
                        type="button"
                        className="nyk-scan-main"
                        aria-expanded={open}
                        disabled={step === "saving"}
                        onClick={() => setEditing(open ? null : row.key)}
                      >
                        <span className="nyk-scan-term">
                          {row.word}
                          {row.reading ? <small>{row.reading}</small> : null}
                          {isDup(row) ? (
                            <em className="nyk-scan-tag">{SAY.exists}</em>
                          ) : null}
                        </span>
                        <span
                          className={
                            row.meaning.trim()
                              ? "nyk-scan-meaning"
                              : "nyk-scan-meaning warn"
                          }
                        >
                          {row.meaning.trim() || SAY.noMeaning}
                        </span>
                        {row.example ? (
                          <span className="nyk-scan-example">
                            {row.example}
                          </span>
                        ) : null}
                      </button>
                    </div>
                    {open ? (
                      <div className="nyk-scan-edit">
                        {FIELDS.map((field) => (
                          <label key={field.key}>
                            <span>{field.label}</span>
                            {field.long ? (
                              <textarea
                                rows={2}
                                value={row[field.key]}
                                onChange={(event) =>
                                  change(row.key, field.key, event.target.value)
                                }
                              />
                            ) : (
                              <input
                                value={row[field.key]}
                                onChange={(event) =>
                                  change(row.key, field.key, event.target.value)
                                }
                              />
                            )}
                          </label>
                        ))}
                        <div className="nyk-book-panel-actions">
                          <button
                            type="button"
                            className="primary"
                            onClick={() => setEditing(null)}
                          >
                            {SAY.doneEdit}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {error ? (
              <p className="nyk-scan-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="nyk-scan-foot">
              <button
                type="button"
                disabled={step === "saving"}
                onClick={again}
              >
                {SAY.retake}
              </button>
              <button
                type="button"
                className="primary"
                disabled={pickedCount === 0 || step === "saving"}
                onClick={() => void save()}
              >
                {step === "saving"
                  ? SAY.saving(progress.done, progress.total)
                  : SAY.save(pickedCount)}
              </button>
            </div>
          </>
        )}
      </div>
    </AppSheet>
  );
}
