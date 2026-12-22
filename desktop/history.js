// 채팅 기록 — 화면을 읽을 때마다 한 줄(고른 화면 사진 · 읽은 글자 · 번역). 캡처 없이 "단어 추가"로
// 직접 넣은 단어도 한 줄(kind "word" — 냐키 알림만 그린다).
//
// 이 맥(사용자 데이터 폴더/history/local)에만 남는다: index.json(최근 것부터) + images/{id}.jpg.
// 최근 LOCAL_LIMIT줄만. 서버에 올리는 건 사용자가 "단어장에 추가"로 만든 단어뿐이다(vocab.js) —
// 여기는 어느 단어장에 무엇을 넣었는지(added)만 적어 둔다.
//
// 번역은 늦게 온다 — 같은 줄에 다시 적는다. 같은 줄에 쓰는 일은 id마다 줄을 세운다.
// 화면(renderer)에는 사진을 nyaki-image://local/{id}로 준다(main.js가 파일로 이어 준다).
//
// 예전에는 "저장"을 누르면 냐키 서버(/v1/desktop/reads)에 기록을 올렸다. 이제는 단어장에
// 넣으므로 그 기록은 앱에서 부르지 않는다(이미 올린 것은 서버에 그대로 있다).

const fs = require("node:fs");
const path = require("node:path");

const LOCAL_LIMIT = 100;
/** 한 줄에 적어 두는 "단어장에 추가함" 수 */
const ADDED_LIMIT = 20;
/** 앱이 정하는 id — nyaki-image:// 주소에도 쓴다. */
const ID = /^[A-Za-z0-9_-]{8,80}$/;

function createHistory({ dir }) {
  const localDir = path.join(dir, "local");
  const localIndex = path.join(localDir, "index.json");
  const localImages = path.join(localDir, "images");
  /** id마다 마지막 쓰기 — 다음 쓰기는 이게 끝난 뒤에. */
  const queue = new Map();

  /** nyaki-image://local/{id} → 파일. 없거나 모양이 다르면 null. */
  function imageFile(kind, id) {
    if (kind !== "local" || !ID.test(id)) return null;
    const file = path.join(localImages, `${id}.jpg`);
    return fs.existsSync(file) ? file : null;
  }

  function readIndex() {
    try {
      const items = JSON.parse(fs.readFileSync(localIndex, "utf8"));
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  }

  function writeIndex(items) {
    fs.mkdirSync(localDir, { recursive: true });
    const temp = `${localIndex}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(items));
    fs.renameSync(temp, localIndex);
  }

  function removeImage(id) {
    fs.rmSync(path.join(localImages, `${id}.jpg`), { force: true });
  }

  function localItem(item) {
    return {
      id: item.id,
      kind: item.kind === "word" ? "word" : "read",
      createdAt: item.createdAt,
      text: item.text,
      translation: item.translation ?? null,
      source: item.source ?? item.translation?.source ?? null,
      photo: item.hasImage && imageFile("local", item.id) ? `nyaki-image://local/${item.id}` : null,
      added: Array.isArray(item.added) ? item.added : [],
      local: true,
    };
  }

  function enqueue(id, task) {
    const next = (queue.get(id) ?? Promise.resolve()).catch(() => {}).then(task);
    queue.set(id, next);
    next.finally(() => {
      if (queue.get(id) === next) queue.delete(id);
    }).catch(() => {});
    return next;
  }

  /** 화면에 그릴 목록(오래된 것부터). */
  async function list() {
    return readIndex().map(localItem).reverse();
  }

  /**
   * 새로 읽은 것을 남긴다. 돌려주는 것 — { photo: 사진 주소 | null }.
   * @param {{id: string, createdAt: string, text: string, translation: object|null, source: string|null, image: Buffer|null}} read
   */
  function add(read) {
    return enqueue(read.id, async () => {
      if (read.image) {
        fs.mkdirSync(localImages, { recursive: true });
        fs.writeFileSync(path.join(localImages, `${read.id}.jpg`), read.image);
      }
      const items = readIndex().filter((item) => item.id !== read.id);
      items.unshift({
        id: read.id,
        createdAt: read.createdAt,
        text: read.text,
        translation: read.translation,
        source: read.source,
        hasImage: Boolean(read.image),
      });
      for (const old of items.slice(LOCAL_LIMIT)) removeImage(old.id);
      writeIndex(items.slice(0, LOCAL_LIMIT));
      return { photo: read.image ? `nyaki-image://local/${read.id}` : null };
    });
  }

  /**
   * 캡처 없이 직접 넣은 단어를 한 줄로 남긴다 — { id, createdAt, added: { bookId, bookTitle, wordId, term, meaning, photo, at } }.
   */
  function addWord(word) {
    return enqueue(word.id, async () => {
      const items = readIndex().filter((item) => item.id !== word.id);
      items.unshift({ id: word.id, kind: "word", createdAt: word.createdAt, added: [word.added] });
      for (const old of items.slice(LOCAL_LIMIT)) removeImage(old.id);
      writeIndex(items.slice(0, LOCAL_LIMIT));
    });
  }

  /** 늦게 온 번역을 같은 줄에 적는다. */
  function updateTranslation(id, translation) {
    return enqueue(id, async () => {
      const items = readIndex();
      const item = items.find((entry) => entry.id === id);
      if (!item) return;
      item.translation = translation;
      item.source = translation?.source ?? item.source ?? null;
      writeIndex(items);
    });
  }

  /**
   * 이 줄에서 단어장에 넣은 것을 적는다 — { bookId, bookTitle, wordId, term, photo, at }.
   * 돌려주는 것 — 그 줄의 added 전체(없는 줄이면 null).
   */
  function markAdded(id, added) {
    return enqueue(id, async () => {
      const items = readIndex();
      const item = items.find((entry) => entry.id === id);
      if (!item) return null;
      item.added = [...(Array.isArray(item.added) ? item.added : []), added].slice(-ADDED_LIMIT);
      writeIndex(items);
      return item.added;
    });
  }

  /** 맥에 남은 사진 파일(카드 사진으로 올릴 때) — 없으면 null. */
  function photoFile(id) {
    return imageFile("local", id);
  }

  async function remove(id) {
    if (!ID.test(id)) return;
    writeIndex(readIndex().filter((item) => item.id !== id));
    removeImage(id);
  }

  async function clear() {
    fs.rmSync(localDir, { recursive: true, force: true });
  }

  return { list, add, addWord, updateTranslation, markAdded, photoFile, remove, clear, imageFile };
}

module.exports = { createHistory, LOCAL_LIMIT };
