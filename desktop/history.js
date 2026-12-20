// 채팅 기록 — 화면을 읽을 때마다 한 줄(고른 화면 사진 · 읽은 글자 · 번역).
//
// 읽은 것은 모두 이 맥(사용자 데이터 폴더/history/local)에만 남는다. 클라우드(냐키 서버
// /v1/desktop/reads)에는 사용자가 채팅에서 "저장"을 눌러 고른 것만 올린다.
//
// - 맥: index.json(최근 것부터) + images/{id}.jpg. 최근 LOCAL_LIMIT줄만.
// - 클라우드: 저장할 때 사진을 넣기로 했으면 upload-url로 받은 주소에 바로 올리고(R2) 키를 같이
//   보낸다. 서버가 사진을 못 받으면(저장소가 꺼짐 · 올리기 실패) 글자 · 번역만 올린다.
//   무료는 사진 최근 10장 · 프리미엄 100장 — 서버가 정리한다.
// - 로그인했으면 목록에 클라우드 기록을 겹쳐 보여 준다. 같은 id면 한 줄(저장됨 표시),
//   이 맥에 없는 것(다른 맥에서 저장 · 맥 기록에서 밀려남)은 클라우드 것만.
// - 번역은 늦게 온다 — 같은 줄에 다시 적는다. 이미 클라우드에 저장한 줄이면 클라우드에도.
//   첫 저장이 끝난 뒤에 가도록 id마다 줄을 세운다.
//
// 화면(renderer)에는 사진을 주소로 준다 — 맥에 있는 건 nyaki-image://local/{id}(main.js가
// 파일로 이어 준다), 클라우드는 R2 서명 주소(https).
//
// 바깥(fetch · 로그인 · 폴더)은 받아서 쓴다 — 가짜로 바꿔 시험할 수 있게.

const fs = require("node:fs");
const path = require("node:path");

const LOCAL_LIMIT = 100;
/** 클라우드 목록을 한 번에 몇 줄 — 서버가 두는 최대(200)와 같다. */
const CLOUD_PAGE = 200;
/** 앱이 정하는 id — 서버 규칙(^[A-Za-z0-9_-]{8,80}$)과 같다. */
const ID = /^[A-Za-z0-9_-]{8,80}$/;

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function createHistory({ dir, apiBase, auth, fetchImpl = fetch }) {
  const localDir = path.join(dir, "local");
  const localIndex = path.join(localDir, "index.json");
  const localImages = path.join(localDir, "images");
  /** id마다 마지막 저장 — 다음 저장은 이게 끝난 뒤에. */
  const queue = new Map();
  /** 지금 계정의 클라우드에 있는 줄 — 목록을 부를 때 · 저장할 때 채운다. */
  let savedIds = new Set();
  let savedFor = null;

  function account() {
    return auth.account();
  }

  /** 다른 계정으로 바뀌었으면 저장됨 표시를 비운다. */
  function saved() {
    const uid = account()?.uid ?? null;
    if (uid !== savedFor) {
      savedIds = new Set();
      savedFor = uid;
    }
    return savedIds;
  }

  /** nyaki-image://local/{id} → 파일. 없거나 모양이 다르면 null. */
  function imageFile(kind, id) {
    if (kind !== "local" || !ID.test(id)) return null;
    const file = path.join(localImages, `${id}.jpg`);
    return fs.existsSync(file) ? file : null;
  }

  // ── 맥 ──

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
      createdAt: item.createdAt,
      text: item.text,
      translation: item.translation ?? null,
      source: item.source ?? item.translation?.source ?? null,
      photo: item.hasImage && imageFile("local", item.id) ? `nyaki-image://local/${item.id}` : null,
      local: true,
      saved: false,
      savedPhoto: false,
      photoRemoved: false,
    };
  }

  // ── 클라우드 ──

  async function api(method, pathname, body) {
    const token = await auth.getIdToken();
    if (!token) throw new ApiError(401, "로그인이 끝났어요. 다시 로그인해 주세요.");
    const response = await fetchImpl(`${apiBase}${pathname}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new ApiError(response.status, typeof data?.detail === "string" ? data.detail : `서버 오류 (${response.status})`);
    }
    return response.status === 204 ? null : response.json();
  }

  function cloudItem(item) {
    return {
      id: item.id,
      createdAt: item.created_at,
      text: item.text,
      // 서버는 번역 글만 둔다 — 안 됐던 번역(언어 받기 안내 등)은 남기지 않는다.
      translation: item.translation ? { status: "ok", text: item.translation, source: item.source_lang } : null,
      source: item.source_lang ?? null,
      photo: item.photo_url ?? null,
      local: false,
      saved: true,
      savedPhoto: Boolean(item.photo_url),
      photoRemoved: Boolean(item.photo_removed),
    };
  }

  /** 맥 줄에 클라우드 줄을 겹친다 — 사진 · 번역은 맥 것이 먼저. */
  function merge(local, cloud) {
    return {
      ...local,
      translation: local.translation ?? cloud.translation,
      source: local.source ?? cloud.source,
      photo: local.photo ?? cloud.photo,
      saved: true,
      savedPhoto: cloud.savedPhoto,
      photoRemoved: cloud.photoRemoved,
    };
  }

  /** 사진을 R2에 올리고 업로드 키를 돌려준다. 저장소가 꺼져 있거나 못 올리면 null. */
  async function uploadPhoto(image) {
    let upload;
    try {
      upload = await api("POST", "/v1/desktop/reads/upload-url", { content_type: "image/jpeg", size: image.length });
    } catch (error) {
      if (error instanceof ApiError && error.status === 503) return null;
      throw error;
    }
    const response = await fetchImpl(upload.upload_url, {
      method: "PUT",
      headers: { "Content-Type": upload.content_type },
      body: image,
    });
    return response.ok ? upload.key : null;
  }

  function cloudBody(item) {
    return {
      text: item.text,
      translation: item.translation?.status === "ok" ? item.translation.text : null,
      source_lang: item.source ?? item.translation?.source ?? null,
    };
  }

  // ── 바깥에서 쓰는 것 ──

  /**
   * 화면에 그릴 목록(오래된 것부터).
   * { loggedIn, photoLimit, items, cloudError? } — photoLimit은 로그인했을 때 클라우드에 남는
   * 사진 수(0이면 지금은 사진을 못 받음), cloudError는 클라우드를 못 불렀을 때(맥 기록은 그대로).
   */
  async function list() {
    const local = readIndex().map(localItem);
    if (!account()) return { loggedIn: false, photoLimit: null, items: local.reverse() };

    let data;
    try {
      data = await api("GET", `/v1/desktop/reads?limit=${CLOUD_PAGE}`);
    } catch (error) {
      return { loggedIn: true, photoLimit: null, items: local.reverse(), cloudError: error.message };
    }
    const ids = saved();
    ids.clear();
    const cloud = new Map(data.items.map((item) => [item.id, cloudItem(item)]));
    for (const id of cloud.keys()) ids.add(id);
    const items = local.map((item) => (cloud.has(item.id) ? merge(item, cloud.get(item.id)) : item));
    const known = new Set(local.map((item) => item.id));
    for (const item of cloud.values()) if (!known.has(item.id)) items.push(item);
    items.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    return { loggedIn: true, photoLimit: data.photo_limit, items };
  }

  function enqueue(id, task) {
    const next = (queue.get(id) ?? Promise.resolve()).catch(() => {}).then(task);
    queue.set(id, next);
    next.finally(() => {
      if (queue.get(id) === next) queue.delete(id);
    }).catch(() => {});
    return next;
  }

  /**
   * 새로 읽은 것을 이 맥에 남긴다. 돌려주는 것 — { photo: 사진 주소 | null }.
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

  /** 늦게 온 번역을 같은 줄에 적는다. 클라우드에 저장한 줄이면 클라우드에도. */
  function updateTranslation(id, text, translation) {
    const source = translation?.source ?? null;
    return enqueue(id, async () => {
      const items = readIndex();
      const item = items.find((entry) => entry.id === id);
      if (item) {
        item.translation = translation;
        item.source = source ?? item.source ?? null;
        writeIndex(items);
      }
      if (account() && saved().has(id)) {
        await api("PUT", `/v1/desktop/reads/${id}`, cloudBody({ text, translation, source })).catch(() => {});
      }
    });
  }

  /**
   * 사용자가 고른 한 줄을 클라우드에 저장한다. withPhoto면 맥에 있는 사진도 같이.
   * 돌려주는 것 — 저장된 줄(화면용) + note(사진을 못 올렸을 때 한마디).
   */
  function save(id, { withPhoto }) {
    return enqueue(id, async () => {
      if (!account()) throw new ApiError(401, "로그인해야 저장할 수 있어요.");
      const local = readIndex().find((entry) => entry.id === id);
      if (!local) throw new ApiError(404, "이 맥에서 기록을 찾을 수 없어요.");
      const file = withPhoto ? imageFile("local", id) : null;
      let photoKey = null;
      let note = null;
      if (file) {
        try {
          photoKey = await uploadPhoto(fs.readFileSync(file));
        } catch {
          photoKey = null;
        }
        if (!photoKey) note = "사진은 저장하지 못했어요. 글자와 번역만 저장했어요.";
      }
      const stored = await api("PUT", `/v1/desktop/reads/${id}`, {
        ...cloudBody(localItem(local)),
        ...(photoKey ? { photo_key: photoKey } : {}),
      });
      saved().add(id);
      return { item: merge(localItem(local), cloudItem(stored)), note };
    });
  }

  /** 한 줄 지우기 — 이 맥에서, 클라우드에 저장한 줄이면 클라우드에서도. */
  async function remove(id) {
    if (!ID.test(id)) return;
    writeIndex(readIndex().filter((item) => item.id !== id));
    removeImage(id);
    if (account() && saved().has(id)) {
      await api("DELETE", `/v1/desktop/reads/${id}`);
      saved().delete(id);
    }
  }

  /** 모두 지우기 — 이 맥 기록, 로그인했으면 클라우드에 저장한 것도. */
  async function clear() {
    fs.rmSync(localDir, { recursive: true, force: true });
    if (account()) {
      await api("DELETE", "/v1/desktop/reads");
      saved().clear();
    }
  }

  return { list, add, updateTranslation, save, remove, clear, imageFile };
}

module.exports = { createHistory, ApiError, LOCAL_LIMIT };
