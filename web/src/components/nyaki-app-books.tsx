"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { Marked } from "@/components/marked";
import { ScanSheet } from "@/components/nyaki-app-scan";
import { AppSheet } from "@/components/nyaki-app-sheets";
import { fetchDueCounts, type AiTickets } from "@/lib/api-client";
import { parseInline } from "@/lib/cloze";
import type { Folder, WordBook } from "@/lib/types";
import { useVocab } from "@/lib/vocab-store";

/**
 * 휴대폰 냐키(/app)의 단어장 시트 — 입력칸 단추 줄의 [단어장]으로 연다(맥 냐키와 같다).
 *
 * 목록: 폴더 → 단어장 두 단계(웹과 같다). 폴더를 누르면 안의 단어장이 아래로 미끄러져 펼쳐지고,
 * 펼친 폴더는 기억한다. 단어장마다 이름 · 단어 수 · 오늘 복습할 수 · 외운 비율(서버가 센 값).
 * 머리말 +로 단어장 · 폴더를 만들고, 줄마다 ⋯로 이름 바꾸기 · 폴더 옮기기 · 지우기.
 * 단어장을 누르면 그 단어장의 단어(단어 · 읽기 · 뜻, 찾기)와 '이 단어장 복습하기' · '단어 추가'.
 * AI가 켜져 있으면 '사진으로 넣기'(실험, nyaki-app-scan.tsx)도 — 단어장 페이지 사진에서 단어를 읽어 넣는다.
 * 단어 고치기 · 지우기는 웹 단어장 화면에서.
 */

const OPEN_FOLDERS_KEY = "nyaki.app.openFolders";

const SAY = {
  loading: "단어장을 가져오는 중이다냥…",
  empty: "단어장이 아직 없다냥.",
  titleEmpty: "이름을 적어 달라냥.",
  editFailed: "못 바꿨다냥. 조금 뒤 다시 해 달라냥.",
  moveHelp: "옮길 곳을 골라 달라냥.",
  deleteBook: (title: string, count: number) =>
    `‘${title}’ 단어장을 지울까냥? 안의 단어 ${count}개도 같이 지워진다냥.`,
  deleteFolder: (title: string, count: number) =>
    count > 0
      ? `‘${title}’ 폴더를 지울까냥? 안의 단어장 ${count}개와 단어도 모두 지워진다냥.`
      : `‘${title}’ 폴더를 지울까냥?`,
} as const;

type Kind = "book" | "folder";

/** 만들기 · 이름 바꾸기 · 옮기기 · 지우기 칸. 새로 만들기는 목록 맨 위, 나머지는 그 줄 바로 아래. */
interface Panel {
  type: "new" | "rename" | "move" | "delete";
  kind: Kind;
  /** 고칠 것(새로 만들기면 null) */
  id: string | null;
  title: string;
  /** 새 단어장 · 옮기기: 넣을 폴더(null이면 폴더 밖) */
  folderId: string | null;
  /** 옮기기: 지금 폴더 — 같은 곳이면 옮기기 단추를 막는다 */
  from: string | null;
  busy: boolean;
  error: string;
}

function plain(text: string | undefined): string {
  return parseInline(text ?? "")
    .map((token) => token.text)
    .join("");
}

function loadOpenFolders(): Set<string> {
  try {
    const raw = window.localStorage.getItem(OPEN_FOLDERS_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(
      Array.isArray(list)
        ? list.filter((id): id is string => typeof id === "string")
        : [],
    );
  } catch {
    return new Set();
  }
}

function saveOpenFolders(ids: Set<string>) {
  try {
    window.localStorage.setItem(OPEN_FOLDERS_KEY, JSON.stringify([...ids]));
  } catch {
    // 기억 못 해도 펼치기는 된다.
  }
}

export function BooksSheet({
  onClose,
  onReview,
  onAddWord,
  canScan = false,
  onTickets,
}: {
  onClose: () => void;
  /** 이 단어장만 복습한다 */
  onReview: (bookId: string) => void;
  /** 이 단어장에 단어를 넣는다 */
  onAddWord: (bookId: string) => void;
  /** '사진으로 넣기'(실험)를 보여 줄지 — AI가 켜진 계정만 */
  canScan?: boolean;
  /** 사진을 읽은 뒤 남은 티켓 */
  onTickets?: (tickets: AiTickets) => void;
}) {
  const { getToken } = useAuth();
  const {
    wordBooks,
    folders,
    summaries,
    loading,
    createWordBook,
    updateWordBook,
    moveWordBook,
    deleteWordBook,
    createFolder,
    renameFolder,
    deleteFolder,
  } = useVocab();
  const [due, setDue] = useState<Record<string, number> | null>(null);
  // 올리면 복습할 수를 다시 받는다 — 시트를 닫지 않고 단어가 늘 때('사진으로 넣기', 새 단어장).
  const [dueTick, setDueTick] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [openFolders, setOpenFolders] = useState(loadOpenFolders);
  // 방금 펼친 폴더 — 그 폴더만 미끄러져 내려온다(기억해 둔 폴더는 열 때 그냥 펼쳐 둔다).
  const [justOpened, setJustOpened] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ kind: Kind; id: string } | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  // '사진으로 넣기'를 연 단어장
  const [scanFor, setScanFor] = useState<string | null>(null);

  // 단어장마다 지금 복습할 수 — 서버가 센다(하루 한도까지 같은 기준).
  // 시트를 열 때와 dueTick이 오를 때 받는다. 다시 받는 동안은 앞 숫자를 그대로 보여 준다.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const counts = await fetchDueCounts(token);
        if (!cancelled) setDue(counts.byBook);
      } catch {
        // 숫자 하나가 빠질 뿐이다.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken, dueTick]);

  const book = openId
    ? wordBooks.find((item) => item.id === openId)
    : undefined;

  const words = useMemo(() => {
    if (!book) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return book.words;
    return book.words.filter((word) =>
      [word.term, word.pronunciation, word.meaning].some((text) =>
        plain(text).toLowerCase().includes(needle),
      ),
    );
  }, [book, query]);

  function expand(folderId: string | null) {
    if (!folderId || openFolders.has(folderId)) return;
    const next = new Set(openFolders).add(folderId);
    setOpenFolders(next);
    setJustOpened(folderId);
    saveOpenFolders(next);
  }

  function toggleFolder(folderId: string) {
    const next = new Set(openFolders);
    if (next.has(folderId)) {
      next.delete(folderId);
      setJustOpened(null);
    } else {
      next.add(folderId);
      setJustOpened(folderId);
    }
    setOpenFolders(next);
    saveOpenFolders(next);
  }

  function openPanel(next: Omit<Panel, "busy" | "error">) {
    setMenu(null);
    setPanel({ ...next, busy: false, error: "" });
  }

  function toggleMenu(kind: Kind, id: string) {
    if (panel?.busy) return;
    setPanel(null);
    setMenu((prev) =>
      prev?.kind === kind && prev.id === id ? null : { kind, id },
    );
  }

  /** 뒤로(머리말 ‹ · Esc) — 열린 칸 · 메뉴부터 닫는다. 하는 중이면 기다린다. */
  function back() {
    if (panel) {
      if (!panel.busy) setPanel(null);
      return;
    }
    if (menu) {
      setMenu(null);
      return;
    }
    onClose();
  }

  async function submit() {
    if (!panel || panel.busy) return;
    const title = panel.title.trim();
    if ((panel.type === "new" || panel.type === "rename") && !title) {
      setPanel({ ...panel, error: SAY.titleEmpty });
      return;
    }
    if (panel.type === "move" && panel.folderId === panel.from) return;
    setPanel({ ...panel, busy: true, error: "" });
    try {
      if (panel.type === "new") {
        if (panel.kind === "folder") {
          await createFolder(title);
        } else {
          await createWordBook({ title, folderId: panel.folderId });
          expand(panel.folderId);
          setDueTick((tick) => tick + 1);
        }
      } else if (panel.id) {
        const id = panel.id;
        if (panel.type === "rename") {
          if (panel.kind === "folder") {
            await renameFolder(id, title);
          } else {
            const current = wordBooks.find((item) => item.id === id);
            await updateWordBook(id, {
              title,
              description: current?.description,
            });
          }
        } else if (panel.type === "move") {
          await moveWordBook(id, panel.folderId);
          expand(panel.folderId);
        } else if (panel.kind === "folder") {
          await deleteFolder(id);
        } else {
          await deleteWordBook(id);
        }
      }
      setPanel(null);
    } catch {
      setPanel((prev) =>
        prev ? { ...prev, busy: false, error: SAY.editFailed } : prev,
      );
    }
  }

  if (scanFor) {
    return (
      <ScanSheet
        bookId={scanFor}
        onTickets={onTickets}
        onClose={(savedTo) => {
          setScanFor(null);
          // 넣은 단어도 바로 복습할 수 있다 — 숫자를 다시 받아야 '이 단어장 복습하기'가 켜진다.
          setDueTick((tick) => tick + 1);
          // 다른 단어장에 넣었으면 그 단어장을 연다.
          if (savedTo) {
            setOpenId(savedTo);
            setQuery("");
          }
        }}
      />
    );
  }

  if (book) {
    const summary = summaries[book.id];
    return (
      <AppSheet
        title={book.title}
        onClose={() => {
          setOpenId(null);
          setQuery("");
        }}
      >
        <div className="nyk-books">
          <div className="nyk-book-actions">
            <button
              type="button"
              className="primary"
              disabled={(due?.[book.id] ?? 0) === 0 && due !== null}
              onClick={() => onReview(book.id)}
            >
              이 단어장 복습하기
              {due ? ` · ${due[book.id] ?? 0}` : ""}
            </button>
            <button type="button" onClick={() => onAddWord(book.id)}>
              단어 추가
            </button>
            {canScan ? (
              <button
                type="button"
                className="wide"
                onClick={() => setScanFor(book.id)}
              >
                사진으로 넣기 <span className="nyk-beta">실험</span>
              </button>
            ) : null}
          </div>
          <p className="nyk-book-meta">
            {summary?.itemCount ?? book.words.length}개 · 외운 비율{" "}
            {summary?.masteryRate ?? 0}%
          </p>
          <input
            type="search"
            className="nyk-book-search"
            placeholder="단어 · 읽기 · 뜻으로 찾기"
            aria-label="단어 찾기"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {words.length === 0 ? (
            <p className="nyk-review-note">
              {book.words.length === 0
                ? "아직 단어가 없다냥. 단어 추가로 넣어 달라냥."
                : "찾는 단어가 없다냥."}
            </p>
          ) : (
            <ul className="nyk-book-words">
              {words.map((word) => (
                <li key={word.id}>
                  <span className="nyk-book-term">
                    <Marked text={word.term} />
                    {word.pronunciation ? (
                      <small>
                        <Marked text={word.pronunciation} />
                      </small>
                    ) : null}
                  </span>
                  <span className="nyk-book-meaning">
                    <Marked text={word.meaning} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link className="nyk-book-web" href={`/word-books/${book.id}`}>
            웹 단어장에서 고치기 →
          </Link>
        </div>
      </AppSheet>
    );
  }

  const known = new Set(folders.map((folder) => folder.id));
  const loose = wordBooks.filter(
    (item) => !item.folderId || !known.has(item.folderId),
  );

  const editPanel = (current: Panel) => (
    <EditPanel
      panel={current}
      folders={folders}
      wordBooks={wordBooks}
      summaries={summaries}
      onChange={setPanel}
      onSubmit={() => void submit()}
    />
  );

  /** 줄 바로 아래 — ⋯ 메뉴(이름 바꾸기 · 폴더 옮기기 · 지우기)나 그 줄의 고치기 칸. */
  function rowExtras(kind: Kind, item: WordBook | Folder) {
    if (
      panel &&
      panel.type !== "new" &&
      panel.kind === kind &&
      panel.id === item.id
    ) {
      return <li className="nyk-book-extra">{editPanel(panel)}</li>;
    }
    if (menu?.kind !== kind || menu.id !== item.id) return null;
    const folderId = "folderId" in item ? (item.folderId ?? null) : null;
    const base = { kind, id: item.id, title: item.title };
    return (
      <li className="nyk-book-extra nyk-book-menu">
        <button
          type="button"
          onClick={() =>
            openPanel({ ...base, type: "rename", folderId: null, from: null })
          }
        >
          이름 바꾸기
        </button>
        {kind === "book" && folders.length > 0 ? (
          <button
            type="button"
            onClick={() =>
              openPanel({ ...base, type: "move", folderId, from: folderId })
            }
          >
            폴더 옮기기
          </button>
        ) : null}
        <button
          type="button"
          className="danger"
          onClick={() =>
            openPanel({ ...base, type: "delete", folderId: null, from: null })
          }
        >
          지우기
        </button>
      </li>
    );
  }

  function moreButton(kind: Kind, item: WordBook | Folder) {
    return (
      <button
        type="button"
        className="nyk-book-more"
        aria-label={`${item.title} 고치기`}
        aria-expanded={menu?.kind === kind && menu.id === item.id}
        onClick={() => toggleMenu(kind, item.id)}
      >
        <svg viewBox="0 0 24 24" aria-hidden>
          <circle cx="6" cy="12" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="18" cy="12" r="1.6" />
        </svg>
      </button>
    );
  }

  /** 단어장 한 줄 — 이름 · 단어 수, 아래 줄에 오늘 복습 수(남았으면 칠한다) · 외운 비율, 오른쪽 ⋯. */
  function bookRows(item: WordBook) {
    const summary = summaries[item.id];
    const count = due?.[item.id] ?? 0;
    return (
      <Fragment key={item.id}>
        <li className="nyk-book-row">
          <button
            type="button"
            className="nyk-book-open"
            onClick={() => {
              setMenu(null);
              setPanel(null);
              setOpenId(item.id);
            }}
          >
            <span className="nyk-book-title">{item.title}</span>
            <span className="nyk-book-count">
              {summary?.itemCount ?? item.words.length}단어
            </span>
            <span className="nyk-book-line">
              <span className={count > 0 ? "due on" : "due"}>
                복습 {due ? count : "–"}
              </span>
              <span>외움 {summary?.masteryRate ?? 0}%</span>
            </span>
          </button>
          {moreButton("book", item)}
        </li>
        {rowExtras("book", item)}
      </Fragment>
    );
  }

  /** 폴더 한 줄 — 누르면 안의 단어장이 아래로 미끄러져 펼쳐진다. 오른쪽 ⋯(이름 바꾸기 · 지우기). */
  function folderRows(folder: Folder) {
    const inside = wordBooks.filter((item) => item.folderId === folder.id);
    const opened = openFolders.has(folder.id);
    return (
      <Fragment key={folder.id}>
        <li
          className={
            opened
              ? "nyk-book-row nyk-book-folder open"
              : "nyk-book-row nyk-book-folder"
          }
        >
          <button
            type="button"
            className="nyk-book-open nyk-book-folder-open"
            aria-expanded={opened}
            onClick={() => toggleFolder(folder.id)}
          >
            <span className="nyk-book-chevron" aria-hidden>
              <svg viewBox="0 0 24 24">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </span>
            <span className="nyk-book-title">{folder.title}</span>
            <span className="nyk-book-count">{inside.length}개</span>
          </button>
          {moreButton("folder", folder)}
        </li>
        {rowExtras("folder", folder)}
        {opened ? (
          <li
            className={
              justOpened === folder.id
                ? "nyk-book-extra nyk-book-nest slide"
                : "nyk-book-extra nyk-book-nest"
            }
          >
            <ul className="nyk-book-sublist">
              {inside.length === 0 ? (
                <li className="nyk-book-nest-empty">비어 있는 폴더</li>
              ) : (
                inside.map(bookRows)
              )}
            </ul>
          </li>
        ) : null}
      </Fragment>
    );
  }

  const adding = panel?.type === "new";
  return (
    <AppSheet
      title="단어장"
      onClose={back}
      action={
        <button
          type="button"
          className="nyk-round"
          aria-label="새로 만들기"
          aria-expanded={adding}
          title="새로 만들기"
          onClick={() => {
            if (panel?.busy) return;
            if (adding) {
              setPanel(null);
              return;
            }
            openPanel({
              type: "new",
              kind: "book",
              id: null,
              title: "",
              folderId: null,
              from: null,
            });
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      }
    >
      <div className="nyk-books">
        {panel?.type === "new" ? editPanel(panel) : null}
        {loading && wordBooks.length === 0 && folders.length === 0 ? (
          <p className="nyk-review-note">{SAY.loading}</p>
        ) : wordBooks.length === 0 && folders.length === 0 ? (
          adding ? null : (
            <p className="nyk-review-note">{SAY.empty}</p>
          )
        ) : (
          <ul className="nyk-book-list">
            {folders.map(folderRows)}
            {loose.map(bookRows)}
          </ul>
        )}
      </div>
    </AppSheet>
  );
}

/** 만들기 · 이름 바꾸기 · 옮기기 · 지우기 칸. 이름은 Enter로 저장, 취소 · ‹ · Esc로 닫는다. */
function EditPanel({
  panel,
  folders,
  wordBooks,
  summaries,
  onChange,
  onSubmit,
}: {
  panel: Panel;
  folders: Folder[];
  wordBooks: WordBook[];
  summaries: Record<string, { itemCount: number }>;
  onChange: (panel: Panel | null) => void;
  onSubmit: () => void;
}) {
  const isNew = panel.type === "new";
  const named = isNew || panel.type === "rename";
  const pickFolder =
    (isNew && panel.kind === "book" && folders.length > 0) ||
    panel.type === "move";
  const label = panel.busy
    ? "하는 중…"
    : { new: "만들기", rename: "저장", move: "옮기기", delete: "지우기" }[
        panel.type
      ];
  let warning = "";
  if (panel.type === "delete" && panel.id) {
    const id = panel.id;
    warning =
      panel.kind === "folder"
        ? SAY.deleteFolder(
            panel.title,
            wordBooks.filter((item) => item.folderId === id).length,
          )
        : SAY.deleteBook(
            panel.title,
            summaries[id]?.itemCount ??
              wordBooks.find((item) => item.id === id)?.words.length ??
              0,
          );
  }
  const name = panel.kind === "folder" ? "폴더 이름" : "단어장 이름";

  return (
    <div className="nyk-book-panel">
      {isNew ? (
        <div className="nyk-choice" role="radiogroup" aria-label="만들 것">
          {(
            [
              ["book", "단어장"],
              ["folder", "폴더"],
            ] as const
          ).map(([value, text]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={panel.kind === value}
              className={panel.kind === value ? "on" : undefined}
              disabled={panel.busy}
              onClick={() => onChange({ ...panel, kind: value, error: "" })}
            >
              {text}
            </button>
          ))}
        </div>
      ) : null}
      {named ? (
        <input
          type="text"
          className="nyk-book-name"
          maxLength={200}
          value={panel.title}
          placeholder={name}
          aria-label={name}
          disabled={panel.busy}
          autoFocus
          onChange={(event) =>
            onChange({ ...panel, title: event.target.value })
          }
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSubmit();
            }
          }}
        />
      ) : null}
      {panel.type === "move" ? (
        <p className="nyk-book-panel-note">{SAY.moveHelp}</p>
      ) : null}
      {pickFolder ? (
        <div
          className="nyk-choice nyk-book-folders"
          role="radiogroup"
          aria-label="폴더"
        >
          {[{ id: null as string | null, title: "폴더 밖" }, ...folders].map(
            (folder) => (
              <button
                key={folder.id ?? "none"}
                type="button"
                role="radio"
                aria-checked={panel.folderId === folder.id}
                className={panel.folderId === folder.id ? "on" : undefined}
                disabled={panel.busy}
                onClick={() => onChange({ ...panel, folderId: folder.id })}
              >
                {folder.title}
              </button>
            ),
          )}
        </div>
      ) : null}
      {warning ? <p className="nyk-book-panel-note">{warning}</p> : null}
      {panel.error ? (
        <p className="nyk-book-panel-note warn">{panel.error}</p>
      ) : null}
      <div className="nyk-book-panel-actions">
        <button
          type="button"
          disabled={panel.busy}
          onClick={() => onChange(null)}
        >
          취소
        </button>
        <button
          type="button"
          className={panel.type === "delete" ? "danger" : "primary"}
          disabled={
            panel.busy ||
            (panel.type === "move" && panel.folderId === panel.from)
          }
          onClick={onSubmit}
        >
          {label}
        </button>
      </div>
    </div>
  );
}
