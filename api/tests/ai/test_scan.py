"""휴대폰 단어장의 '사진으로 넣기'(실험) — 실제 Anthropic 대신 가짜 모델로 돈다(돈이 안 나간다).

여기서 지키는 것
- 키가 없는 서버면 503. 사진이 아니거나 너무 크면 422 — 모델을 부르지 않는다
- 단어를 하나라도 읽었을 때만 티켓 한 장. 거절 · 빈 답 · 잘림 · 오류는 그대로(토큰은 남긴다)
- 티켓을 다 쓰면 429
- 모델에는 지시문 · 사진 · 형식이 그대로 간다
- 모델 JSON은 단어 목록으로 고르고(빈 단어 · 같은 단어 빼기, 줄바꿈 정리), 모양이 다르면 버린다
"""

import base64
import json
import uuid
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.ai import routes as chat
from app.ai.model import (
    SCAN_MAX_WORDS,
    ModelError,
    ScanReply,
    parse_scan,
    reset_chat_model,
    set_chat_model,
)
from app.ai.prompt import SCAN_PROMPT
from app.core.auth import get_current_user_id
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.models import AiUsageModel

JPEG = base64.b64encode(b"\xff\xd8\xff\xe0" + b"\x00" * 64).decode()
PNG = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64).decode()

WORDS = [
    {
        "word": "脱出",
        "reading": "だっしゅつ",
        "meaning": "탈출",
        "example": "どうにかして脱出しないと。",
        "example_meaning": "어떻게든 탈출해야 해.",
        "example_term": "脱出",
    },
    {
        "word": "懸念",
        "reading": "けねん",
        "meaning": "걱정, 우려",
        "example": "",
        "example_meaning": "",
        "example_term": "",
    },
]


class FakeModel:
    def __init__(
        self,
        words: list[dict[str, str]] | None = None,
        stop: str = "end_turn",
        fail: bool = False,
    ) -> None:
        self.words = [dict(word) for word in WORDS] if words is None else words
        self.stop, self.fail = stop, fail
        self.calls: list[tuple[str, str, str]] = []

    def stream(self, system, messages):  # 채팅은 여기서 안 쓴다
        raise AssertionError("chat is not used here")

    def fill(self, system, text):  # 채우기는 여기서 안 쓴다
        raise AssertionError("fill is not used here")

    def scan(self, system: str, image: str, media_type: str) -> ScanReply:
        self.calls.append((system, image, media_type))
        if self.fail:
            raise ModelError()
        words = self.words if self.stop == "end_turn" else None
        return ScanReply(words=words, stop_reason=self.stop, input_tokens=1800, output_tokens=300)


@pytest.fixture(autouse=True)
def _clean():
    chat.gate.reset()
    yield
    reset_chat_model()
    chat.gate.reset()
    app.dependency_overrides.pop(get_current_user_id, None)


def _client(monkeypatch: pytest.MonkeyPatch, *, pro: bool = True) -> tuple[TestClient, str]:
    Base.metadata.create_all(bind=engine)
    user = f"scan-{uuid.uuid4().hex[:8]}"
    monkeypatch.setattr(get_settings(), "premium_uids", user if pro else "")
    app.dependency_overrides[get_current_user_id] = lambda: user
    return TestClient(app), user


def _scan(client: TestClient, image: str = JPEG, media_type: str = "image/jpeg"):
    return client.post("/v1/ai/scan", json={"image": image, "media_type": media_type})


def _usage(user: str) -> AiUsageModel | None:
    with SessionLocal() as session:
        return session.get(AiUsageModel, user)


def test_server_without_key_is_off(monkeypatch: pytest.MonkeyPatch) -> None:
    set_chat_model(None)
    client, _ = _client(monkeypatch)
    assert _scan(client).status_code == 503


def test_scan_returns_words_and_uses_one_ticket(monkeypatch: pytest.MonkeyPatch) -> None:
    model = FakeModel()
    set_chat_model(model)
    client, user = _client(monkeypatch)
    res = _scan(client)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["words"] == WORDS
    assert body["tickets"]["left"] == 99

    system, image, media_type = model.calls[0]
    assert system == SCAN_PROMPT
    assert (image, media_type) == (JPEG, "image/jpeg")

    row = _usage(user)
    assert row is not None and row.used == 1
    assert (row.input_tokens, row.output_tokens) == (1800, 300)


def test_free_account_scans_with_its_tickets(monkeypatch: pytest.MonkeyPatch) -> None:
    set_chat_model(FakeModel())
    client, user = _client(monkeypatch, pro=False)
    res = _scan(client, PNG, "image/png")
    assert res.status_code == 200, res.text
    assert res.json()["tickets"]["plan"] == "free"
    assert _usage(user).used == 1


def test_refusal_empty_long_and_errors_keep_the_ticket(monkeypatch: pytest.MonkeyPatch) -> None:
    client, user = _client(monkeypatch)

    set_chat_model(FakeModel(stop="refusal"))
    res = _scan(client)
    assert res.status_code == 400
    assert "티켓은 그대로" in res.json()["detail"]

    set_chat_model(FakeModel(words=[]))
    res = _scan(client)
    assert res.status_code == 422
    assert "단어를 찾지 못했어요" in res.json()["detail"]

    set_chat_model(FakeModel(stop="max_tokens"))
    res = _scan(client)
    assert res.status_code == 502
    assert "나눠 찍어" in res.json()["detail"]

    row = _usage(user)
    assert row is not None and row.used == 0
    assert row.input_tokens == 5400  # 세 번 모두 토큰은 남긴다

    set_chat_model(FakeModel(fail=True))
    res = _scan(client)
    assert res.status_code == 502
    assert "티켓은 그대로" in res.json()["detail"]
    assert _usage(user).used == 0
    # 실패해도 문은 열린다 — 바로 다시 읽을 수 있다
    set_chat_model(FakeModel())
    assert _scan(client).status_code == 200


def test_no_tickets_left(monkeypatch: pytest.MonkeyPatch) -> None:
    model = FakeModel()
    set_chat_model(model)
    client, user = _client(monkeypatch)
    with SessionLocal() as session:
        session.add(
            AiUsageModel(
                user_id=user,
                balance=1,
                plan="pro",
                started_at=datetime.now(timezone.utc),
                period_start=datetime.now(timezone.utc),
                updated_at=datetime.now(timezone.utc),
            )
        )
        session.commit()
    assert _scan(client).status_code == 200
    res = _scan(client)
    assert res.status_code == 429
    assert len(model.calls) == 1


def test_bad_images_never_reach_the_model(monkeypatch: pytest.MonkeyPatch) -> None:
    model = FakeModel()
    set_chat_model(model)
    client, _ = _client(monkeypatch)
    # base64가 아니다
    assert _scan(client, "이건 사진이 아니다" * 4).status_code == 422
    # 머리가 형식과 다르다(PNG를 JPEG라고)
    assert _scan(client, PNG, "image/jpeg").status_code == 422
    # 받지 않는 형식
    assert _scan(client, JPEG, "image/gif").status_code == 422
    # 너무 크다
    big = base64.b64encode(b"\xff\xd8\xff" + b"\x00" * chat.MAX_SCAN_BYTES).decode()
    assert _scan(client, big).status_code == 422
    assert model.calls == []


def test_parse_scan_cleans_the_list() -> None:
    text = json.dumps(
        {
            "words": [
                {
                    "word": " 脱\n出 ",
                    "reading": "だっ\nしゅつ",
                    "meaning": "탈출,\n빠져나옴",
                    "example": "どうにかして\n脱出しないと。",
                    "example_meaning": "어떻게든\n탈출해야 해.",
                    "example_term": "脱出",
                    "extra": "버린다",
                },
                {"word": "  ", "reading": "", "meaning": "빈 단어", "example": "",
                 "example_meaning": "", "example_term": ""},
                {"word": "脱出", "reading": "だっしゅつ", "meaning": "같은 단어",
                 "example": "", "example_meaning": "", "example_term": ""},
                {"word": "懸念", "reading": "けねん", "meaning": "걱정", "example": "",
                 "example_meaning": "해석만 있다", "example_term": "懸念"},
                "단어가 아니다",
            ]
        },
        ensure_ascii=False,
    )
    assert parse_scan(text) == [
        {
            "word": "脱出",
            "reading": "だっしゅつ",
            "meaning": "탈출, 빠져나옴",
            "example": "どうにかして脱出しないと。",
            "example_meaning": "어떻게든 탈출해야 해.",
            "example_term": "脱出",
        },
        # 예문이 없으면 해석 · 강조도 비운다
        {
            "word": "懸念",
            "reading": "けねん",
            "meaning": "걱정",
            "example": "",
            "example_meaning": "",
            "example_term": "",
        },
    ]


def test_parse_scan_rejects_other_shapes_and_caps_the_count() -> None:
    assert parse_scan("깨진 글") is None
    assert parse_scan("[]") is None
    assert parse_scan('{"words": "없다"}') is None
    assert parse_scan('{"words": []}') == []
    many = {
        "words": [
            {"word": f"語{i}", "reading": "", "meaning": "뜻", "example": "",
             "example_meaning": "", "example_term": ""}
            for i in range(SCAN_MAX_WORDS + 5)
        ]
    }
    assert len(parse_scan(json.dumps(many, ensure_ascii=False))) == SCAN_MAX_WORDS
