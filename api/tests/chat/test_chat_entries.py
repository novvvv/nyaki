"""냐키 채팅 기록(맥 · 휴대폰 같이) — R2 대신 가짜 저장소로 돈다.

여기서 지키는 것
- 로그인해야 쓴다. 남의 기록은 안 보인다
- 사진은 tmp/에 올리고, 저장할 때 서버가 정식 자리(u/{uid}/r/…)로 옮긴다
- 같은 id로 다시 보내면 한 줄 — 번역이 늦게 와도 사진은 그대로
- 무료는 최근 사진 10장, 프리미엄은 100장. 넘친 오래된 사진은 지우고 photo_removed
- 줄 수도 최근 MAX_ENTRIES줄만(종류 상관없이). 넘친 줄은 사진째 지운다
- 남의 키 · 모양이 다른 키 · 안 올라온 키 · 너무 큰 사진은 못 붙인다
- 저장소가 꺼진 서버면 사진은 못 올리고(503) 글자만 저장된다
- 하나 지우기 · 전부 지우기는 사진 파일까지 지운다
- 종류(read · ask · word)마다 꼭 있어야 하는 칸이 있고, 같은 id로 종류를 바꿀 수 없다
- 보낸 칸만 덮어쓴다. 만든 때는 앱이 보낸 시각(먼 미래면 지금)
- 단어장에 넣은 단어는 하나씩 더한다(맥 · 휴대폰이 같은 줄에 넣어도 서로 안 덮는다)
"""

import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.auth import get_current_user_id
from app.core.config import get_settings
from app.core.database import Base, engine
from app.core.photos import MAX_PHOTO_BYTES, reset_photo_store, set_photo_store
from app.chat import entries
from app.main import app


class FakeStore:
    def __init__(self) -> None:
        self.files: dict[str, int] = {}

    def presign_put(self, key: str, content_type: str) -> str:
        return f"https://r2.test/put/{key}?type={content_type}"

    def presign_get(self, key: str) -> str:
        return f"https://r2.test/get/{key}"

    def size(self, key: str) -> int | None:
        return self.files.get(key)

    def delete(self, key: str) -> None:
        self.files.pop(key, None)

    def delete_prefix(self, prefix: str) -> None:
        for key in [k for k in self.files if k.startswith(prefix)]:
            self.delete(key)

    def copy(self, source: str, target: str) -> None:
        self.files[target] = self.files[source]


@pytest.fixture
def store():
    fake = FakeStore()
    set_photo_store(fake)
    yield fake
    reset_photo_store()
    app.dependency_overrides.pop(get_current_user_id, None)


def _client(monkeypatch: pytest.MonkeyPatch, *, premium: bool = False, user: str | None = None) -> tuple[TestClient, str]:
    Base.metadata.create_all(bind=engine)
    user = user or f"read-{uuid.uuid4().hex[:8]}"
    monkeypatch.setattr(get_settings(), "premium_uids", user if premium else "")
    app.dependency_overrides[get_current_user_id] = lambda: user
    return TestClient(app), user


def _upload(client: TestClient, store: FakeStore, size: int = 1000) -> str:
    res = client.post("/v1/chat/entries/upload-url", json={"content_type": "image/jpeg", "size": size})
    assert res.status_code == 200, res.text
    key = res.json()["key"]
    store.files[key] = size
    return key


def _save(client: TestClient, store: FakeStore, read_id: str, *, photo: bool = True, **extra) -> dict:
    body = {"text": f"文 {read_id}", **extra}
    if photo:
        body["photo_key"] = _upload(client, store)
    res = client.put(f"/v1/chat/entries/{read_id}", json=body)
    assert res.status_code == 200, res.text
    return res.json()


def _items(client: TestClient) -> list[dict]:
    res = client.get("/v1/chat/entries")
    assert res.status_code == 200, res.text
    return res.json()["items"]


def test_save_and_list_with_photo(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, user = _client(monkeypatch)
    key = _upload(client, store)
    assert key.startswith(f"tmp/u/{user}/r/") and key.endswith(".jpg")

    res = client.put(
        "/v1/chat/entries/read-0001",
        json={"text": "今日はいい天気", "translation": "오늘은 날씨가 좋아", "source_lang": "ja", "photo_key": key},
    )
    assert res.status_code == 200, res.text
    final = key.removeprefix("tmp/")
    assert res.json()["photo_url"] == f"https://r2.test/get/{final}"
    assert key not in store.files and final in store.files

    listing = client.get("/v1/chat/entries").json()
    assert listing["photo_limit"] == entries.FREE_PHOTOS
    [item] = listing["items"]
    assert item["text"] == "今日はいい天気"
    assert item["translation"] == "오늘은 날씨가 좋아"
    assert item["source_lang"] == "ja"
    assert item["photo_removed"] is False


def test_resend_same_id_keeps_one_row_and_photo(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client(monkeypatch)
    key = _upload(client, store)
    first = client.put("/v1/chat/entries/read-0001", json={"text": "猫", "photo_key": key}).json()
    # 응답이 끊겨 같은 요청을 다시 — tmp 파일은 이미 옮겨져 없지만 성공한다
    again = client.put("/v1/chat/entries/read-0001", json={"text": "猫", "photo_key": key})
    assert again.status_code == 200, again.text
    # 번역이 늦게 와서 사진 없이 다시 보낸다
    later = client.put("/v1/chat/entries/read-0001", json={"text": "猫", "translation": "고양이"}).json()
    assert later["photo_url"] == first["photo_url"]
    assert later["translation"] == "고양이"
    assert len(_items(client)) == 1


def test_free_keeps_latest_ten_photos(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client(monkeypatch)
    for n in range(12):
        _save(client, store, f"read-{n:04d}")
    items = _items(client)
    assert len(items) == 12
    # 최근 것부터 — 앞 10줄은 사진이 있고, 오래된 2줄은 사진만 빠졌다(글자는 남는다)
    assert [bool(item["photo_url"]) for item in items] == [True] * 10 + [False] * 2
    assert [item["photo_removed"] for item in items] == [False] * 10 + [True] * 2
    assert items[-1]["text"] == "文 read-0000"
    assert len([k for k in store.files if not k.startswith("tmp/")]) == 10


def test_premium_keeps_more_photos(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client(monkeypatch, premium=True)
    for n in range(12):
        _save(client, store, f"read-{n:04d}")
    listing = client.get("/v1/chat/entries").json()
    assert listing["photo_limit"] == entries.PREMIUM_PHOTOS
    assert all(item["photo_url"] for item in listing["items"])


def test_only_latest_rows_are_kept(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(entries, "MAX_ENTRIES", 3)
    client, _ = _client(monkeypatch)
    for n in range(5):
        _save(client, store, f"read-{n:04d}")
    assert [item["text"] for item in _items(client)] == ["文 read-0004", "文 read-0003", "文 read-0002"]
    # 지운 줄의 사진 파일도 지워졌다
    assert len([k for k in store.files if not k.startswith("tmp/")]) == 3


def test_bad_photo_keys_are_refused(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    other, _ = _client(monkeypatch)
    others_key = _upload(other, store)
    client, user = _client(monkeypatch)
    mine = _upload(client, store)
    for key in (
        others_key,  # 남의 키
        mine.removeprefix("tmp/"),  # tmp/가 아닌 키
        mine.replace(".jpg", ".JPG"),  # 모양이 다른 키
        f"tmp/u/{user}/r/../../x/{'a' * 32}.jpg",
        f"tmp/u/{user}/r/{'b' * 32}.jpg",  # 안 올라온 키
    ):
        res = client.put("/v1/chat/entries/read-0001", json={"text": "猫", "photo_key": key})
        assert res.status_code == 400, (key, res.text)
        assert res.json()["detail"] == "올린 사진을 찾을 수 없어요."
    # 실패한 저장은 줄을 남기지 않는다
    assert _items(client) == []

    big = _upload(client, store, size=MAX_PHOTO_BYTES)
    store.files[big] = MAX_PHOTO_BYTES + 1  # 서명 주소로는 크기를 못 막는다 — 올라온 뒤 잰다
    res = client.put("/v1/chat/entries/read-0002", json={"text": "猫", "photo_key": big})
    assert res.status_code == 413
    assert big not in store.files


def test_no_storage_saves_text_only(monkeypatch: pytest.MonkeyPatch) -> None:
    set_photo_store(None)
    try:
        client, _ = _client(monkeypatch)
        res = client.post("/v1/chat/entries/upload-url", json={"content_type": "image/jpeg", "size": 10})
        assert res.status_code == 503
        assert client.put("/v1/chat/entries/read-0001", json={"text": "猫"}).status_code == 200
        listing = client.get("/v1/chat/entries").json()
        assert listing["photo_limit"] == 0
        assert listing["items"][0]["photo_url"] is None
    finally:
        reset_photo_store()
        app.dependency_overrides.pop(get_current_user_id, None)


def test_delete_one_and_all_remove_files(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client(monkeypatch)
    for n in range(3):
        _save(client, store, f"read-{n:04d}")
    assert client.delete("/v1/chat/entries/read-0001").status_code == 204
    assert [item["id"] for item in _items(client)] == ["read-0002", "read-0000"]
    assert len(store.files) == 2
    assert client.delete("/v1/chat/entries").status_code == 204
    assert _items(client) == []
    assert store.files == {}


def test_reads_are_private(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    owner, _ = _client(monkeypatch)
    _save(owner, store, "read-0001")
    stranger, _ = _client(monkeypatch)
    assert _items(stranger) == []
    # 같은 id로 저장해도 남의 줄을 덮지 않는다(사람마다 따로)
    _save(stranger, store, "read-0001", photo=False)
    app.dependency_overrides.pop(get_current_user_id, None)


def test_bad_ids_and_empty_text_are_refused(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client(monkeypatch)
    assert client.put("/v1/chat/entries/short", json={"text": "猫"}).status_code == 422
    assert client.put("/v1/chat/entries/read-0001", json={"text": ""}).status_code == 422


def test_login_required() -> None:
    app.dependency_overrides.pop(get_current_user_id, None)
    client = TestClient(app)
    assert client.get("/v1/chat/entries").status_code == 401


# ── AI 문답 · 단어 알림 ────────────────────────────────────


def _word(word_id: str = "w1", term: str = "猫") -> dict:
    return {
        "book_id": "b1",
        "book_title": "일본어",
        "word_id": word_id,
        "term": term,
        "meaning": "고양이",
        "photo": False,
        "at": "2026-12-28T01:00:00+00:00",
    }


def test_ask_is_saved_with_question_and_prompt(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client(monkeypatch)
    res = client.put(
        "/v1/chat/entries/ask-0001",
        json={
            "kind": "ask",
            "question": "이건 무슨 뜻이야?",
            "quote": "今日はいい天気",
            "prompt": "화면에서 읽은 글:\n今日はいい天気\n\n이건 무슨 뜻이야?",
            "text": "오늘은 날씨가 좋다는 뜻이다냥.",
        },
    )
    assert res.status_code == 200, res.text
    [item] = _items(client)
    assert item["kind"] == "ask"
    assert item["question"] == "이건 무슨 뜻이야?"
    assert item["quote"] == "今日はいい天気"
    assert item["prompt"].endswith("이건 무슨 뜻이야?")
    assert item["text"] == "오늘은 날씨가 좋다는 뜻이다냥."
    assert item["photo_url"] is None
    assert item["added"] == []


def test_each_kind_needs_its_fields(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client(monkeypatch)
    # 답이 없는 문답 · 질문이 없는 문답 · 단어가 없는 알림
    for body in (
        {"kind": "ask", "question": "뜻?", "prompt": "뜻?"},
        {"kind": "ask", "text": "답이다냥", "prompt": "뜻?"},
        {"kind": "word", "added": []},
    ):
        res = client.put("/v1/chat/entries/entry-0001", json=body)
        assert res.status_code == 422, (body, res.text)
    assert _items(client) == []


def test_word_entry_lists_the_added_word(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client(monkeypatch)
    res = client.put("/v1/chat/entries/word-0001", json={"kind": "word", "added": [_word()]})
    assert res.status_code == 200, res.text
    [item] = _items(client)
    assert item["kind"] == "word"
    assert item["text"] == ""
    assert item["added"][0]["term"] == "猫"
    assert item["added"][0]["book_title"] == "일본어"


def test_kind_cannot_change(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client(monkeypatch)
    _save(client, store, "entry-0001", photo=False)
    res = client.put(
        "/v1/chat/entries/entry-0001",
        json={"kind": "ask", "question": "뜻?", "prompt": "뜻?", "text": "답이다냥"},
    )
    assert res.status_code == 409
    assert _items(client)[0]["kind"] == "read"


def test_only_sent_fields_change(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client(monkeypatch)
    first = _save(client, store, "read-0001", source_lang="ja")
    # 번역만 늦게 온다 — 글자 · 언어 · 사진은 그대로
    later = client.put("/v1/chat/entries/read-0001", json={"translation": "고양이"}).json()
    assert later["text"] == first["text"]
    assert later["source_lang"] == "ja"
    assert later["photo_url"] == first["photo_url"]
    assert later["translation"] == "고양이"


def test_created_at_comes_from_the_app(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    """맥에 있던 기록을 옮기면 제 시간에 놓인다. 먼 미래 시각은 지금으로 친다."""
    client, _ = _client(monkeypatch)
    _save(client, store, "read-new1", photo=False)
    _save(client, store, "read-old1", photo=False, created_at="2026-12-01T09:00:00+09:00")
    future = _save(client, store, "read-far1", photo=False, created_at="2099-01-01T00:00:00+00:00")
    items = _items(client)
    assert [item["id"] for item in items][-1] == "read-old1"
    assert items[-1]["created_at"].startswith("2026-12-01T00:00:00")
    assert not future["created_at"].startswith("2099")
    # 다시 보내도 만든 때는 바뀌지 않는다
    again = client.put(
        "/v1/chat/entries/read-old1", json={"translation": "번역", "created_at": "2026-12-27T00:00:00+00:00"}
    ).json()
    assert again["created_at"].startswith("2026-12-01T00:00:00")


def test_added_words_are_appended_one_by_one(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client(monkeypatch)
    _save(client, store, "read-0001", photo=False)
    assert client.post("/v1/chat/entries/read-0001/added", json=_word("w1")).status_code == 200
    # 다른 기기에서 같은 줄에 하나 더 — 앞의 것을 덮지 않는다
    res = client.post("/v1/chat/entries/read-0001/added", json=_word("w2", "犬"))
    assert [word["word_id"] for word in res.json()["added"]] == ["w1", "w2"]
    # 같은 단어를 다시 적으면 하나로
    res = client.post("/v1/chat/entries/read-0001/added", json=_word("w1", "ねこ"))
    assert [(word["word_id"], word["term"]) for word in res.json()["added"]] == [("w2", "犬"), ("w1", "ねこ")]

    for n in range(entries.ADDED_LIMIT + 3):
        client.post("/v1/chat/entries/read-0001/added", json=_word(f"x{n}"))
    added = _items(client)[0]["added"]
    assert len(added) == entries.ADDED_LIMIT
    assert added[-1]["word_id"] == f"x{entries.ADDED_LIMIT + 2}"

    assert client.post("/v1/chat/entries/none-0001/added", json=_word()).status_code == 404


def test_photos_only_attach_to_reads(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client(monkeypatch)
    key = _upload(client, store)
    res = client.put(
        "/v1/chat/entries/ask-0001",
        json={"kind": "ask", "question": "뜻?", "prompt": "뜻?", "text": "답이다냥", "photo_key": key},
    )
    assert res.status_code == 200, res.text
    assert res.json()["photo_url"] is None


def test_rows_of_every_kind_share_the_limit(store: FakeStore, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(entries, "MAX_ENTRIES", 3)
    client, _ = _client(monkeypatch)
    _save(client, store, "read-0001", photo=False, created_at="2026-12-01T00:00:00+00:00")
    client.put(
        "/v1/chat/entries/ask-0002",
        json={"kind": "ask", "question": "뜻?", "prompt": "뜻?", "text": "답이다냥",
              "created_at": "2026-12-02T00:00:00+00:00"},
    )
    client.put(
        "/v1/chat/entries/word-0003",
        json={"kind": "word", "added": [_word()], "created_at": "2026-12-03T00:00:00+00:00"},
    )
    _save(client, store, "read-0004", photo=False, created_at="2026-12-04T00:00:00+00:00")
    assert [item["id"] for item in _items(client)] == ["read-0004", "word-0003", "ask-0002"]
