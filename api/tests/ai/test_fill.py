"""단어장에 추가 폼의 'AI로 채우기' — 실제 Anthropic 대신 가짜 모델로 돈다(돈이 안 나간다).

여기서 지키는 것
- 키가 없는 서버면 503 — 모델을 부르지 않는다. 무료도 티켓이 있으면 채운다
- 채운 칸이 있을 때만 티켓 한 장. 거절 · 빈 답 · 오류는 그대로(토큰은 남긴다)
- 티켓을 다 쓰면 429
- 모델에는 빈 칸을 뺀 이름표 붙은 글이 간다
- 모델 JSON은 다섯 칸으로 고르고, 모양이 다르면 버린다
"""

import uuid
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.ai import routes as chat
from app.ai.model import FillReply, ModelError, parse_fill, reset_chat_model, set_chat_model
from app.ai.prompt import FILL_PROMPT
from app.core.auth import get_current_user_id
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.models import AiUsageModel

FILLED = {
    "reading": "だっしゅつ",
    "meaning": "탈출",
    "explanation": "명사 · する를 붙여 동사로 쓴다",
    "example": "どうにかして脱出しないと。",
    "example_meaning": "어떻게든 탈출해야 해.",
    "example_term": "脱出",
}


class FakeModel:
    def __init__(
        self,
        fields: dict[str, str] | None = None,
        stop: str = "end_turn",
        fail: bool = False,
    ) -> None:
        self.fields = dict(FILLED) if fields is None else fields
        self.stop, self.fail = stop, fail
        self.calls: list[tuple[str, str]] = []

    def stream(self, system, messages):  # 채팅은 여기서 안 쓴다
        raise AssertionError("chat is not used here")

    def fill(self, system: str, text: str) -> FillReply:
        self.calls.append((system, text))
        if self.fail:
            raise ModelError()
        fields = self.fields if self.stop == "end_turn" else None
        return FillReply(fields=fields, stop_reason=self.stop, input_tokens=400, output_tokens=90)


@pytest.fixture(autouse=True)
def _clean():
    chat.gate.reset()
    yield
    reset_chat_model()
    chat.gate.reset()
    app.dependency_overrides.pop(get_current_user_id, None)


def _client(monkeypatch: pytest.MonkeyPatch, *, pro: bool = True) -> tuple[TestClient, str]:
    Base.metadata.create_all(bind=engine)
    user = f"fill-{uuid.uuid4().hex[:8]}"
    monkeypatch.setattr(get_settings(), "premium_uids", user if pro else "")
    app.dependency_overrides[get_current_user_id] = lambda: user
    return TestClient(app), user


def _fill(client: TestClient, **body):
    return client.post("/v1/ai/fill", json={"word": "脱出", **body})


def _usage(user: str) -> AiUsageModel | None:
    with SessionLocal() as session:
        return session.get(AiUsageModel, user)


def test_server_without_key_is_off(monkeypatch: pytest.MonkeyPatch) -> None:
    set_chat_model(None)
    client, _ = _client(monkeypatch)
    assert _fill(client).status_code == 503


def test_free_account_fills_with_welcome_tickets(monkeypatch: pytest.MonkeyPatch) -> None:
    model = FakeModel()
    set_chat_model(model)
    client, user = _client(monkeypatch, pro=False)
    res = _fill(client)
    assert res.status_code == 200, res.text
    assert res.json()["tickets"]["plan"] == "free"
    assert res.json()["tickets"]["left"] == 9
    assert res.json()["tickets"]["resets_at"] is None
    assert _usage(user).used == 1


def test_fill_returns_fields_and_uses_one_ticket(monkeypatch: pytest.MonkeyPatch) -> None:
    model = FakeModel()
    set_chat_model(model)
    client, user = _client(monkeypatch)
    res = _fill(client, example="どうにかして\n脱出しないと…・", example_meaning="  ", meaning="탈출")
    assert res.status_code == 200, res.text
    body = res.json()
    assert {key: body[key] for key in FILLED} == FILLED
    assert body["tickets"]["limit"] == 300
    assert body["tickets"]["left"] == 99
    assert body["tickets"]["resets_at"]

    system, text = model.calls[0]
    assert system == FILL_PROMPT
    # 빈 칸(예문 뜻)은 빼고, 줄마다 이름표
    assert text == "단어: 脱出\n사용자가 적은 뜻: 탈출\n예문: どうにかして\n脱出しないと…・"

    row = _usage(user)
    assert row is not None and row.used == 1
    assert (row.input_tokens, row.output_tokens) == (400, 90)


def test_refusal_empty_and_errors_keep_the_ticket(monkeypatch: pytest.MonkeyPatch) -> None:
    client, user = _client(monkeypatch)

    set_chat_model(FakeModel(stop="refusal"))
    res = _fill(client)
    assert res.status_code == 400
    assert "티켓은 그대로" in res.json()["detail"]

    set_chat_model(FakeModel(fields={key: "" for key in FILLED}))
    res = _fill(client)
    assert res.status_code == 502

    set_chat_model(FakeModel(stop="max_tokens"))
    assert _fill(client).status_code == 502

    row = _usage(user)
    assert row is not None and row.used == 0
    assert row.input_tokens == 1200  # 세 번 모두 토큰은 남긴다

    set_chat_model(FakeModel(fail=True))
    res = _fill(client)
    assert res.status_code == 502
    assert "티켓은 그대로" in res.json()["detail"]
    assert _usage(user).used == 0
    # 실패해도 문은 열린다 — 바로 다시 채울 수 있다
    set_chat_model(FakeModel())
    assert _fill(client).status_code == 200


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
    assert _fill(client).status_code == 200
    res = _fill(client)
    assert res.status_code == 429
    assert "100장이 채워지고" in res.json()["detail"]
    assert len(model.calls) == 1


def test_bad_requests(monkeypatch: pytest.MonkeyPatch) -> None:
    model = FakeModel()
    set_chat_model(model)
    client, _ = _client(monkeypatch)
    assert client.post("/v1/ai/fill", json={"word": "   "}).status_code == 422
    assert client.post("/v1/ai/fill", json={"word": "あ" * 101}).status_code == 422
    assert _fill(client, example="あ" * 501).status_code == 422
    assert model.calls == []


def test_parse_fill_keeps_only_the_six_fields() -> None:
    parsed = parse_fill('{"reading": " だっしゅつ ", "meaning": "탈출", "extra": "x", "example": null}')
    assert parsed == {
        "reading": "だっしゅつ",
        "meaning": "탈출",
        "explanation": "",
        "example": "",
        "example_meaning": "",
        "example_term": "",
    }
    # 예문에 없는 강조 자리는 비운다
    parsed = parse_fill('{"example": "ご飯を食べた。", "example_term": "食べる"}')
    assert parsed is not None and parsed["example_term"] == ""
    parsed = parse_fill('{"example": "ご飯を食べた。", "example_term": "食べた"}')
    assert parsed is not None and parsed["example_term"] == "食べた"
    assert parse_fill("not json") is None
    assert parse_fill("[1, 2]") is None


def test_parse_fill_drops_nyang_after_japanese_example() -> None:
    parsed = parse_fill('{"example": "ほら観念して口に入れなさい냥.", "example_term": "観念して"}')
    assert parsed is not None and parsed["example"] == "ほら観念して口に入れなさい"
    assert parsed["example_term"] == "観念して"
    parsed = parse_fill('{"example": "雨が降りそうだ다냥"}')
    assert parsed is not None and parsed["example"] == "雨が降りそうだ"
    # 한국어 문장 끝의 냥이나 일본어 끝 냥이 아닌 것은 그대로
    parsed = parse_fill('{"example": "猫が好きだ。"}')
    assert parsed is not None and parsed["example"] == "猫が好きだ。"
