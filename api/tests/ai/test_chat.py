"""냐키 AI 채팅 — 실제 Anthropic 대신 가짜 모델로 돈다(돈이 안 나간다).

여기서 지키는 것
- 키가 없는 서버면 503 — 모델을 부르지 않는다. 무료도 티켓이 있으면 묻는다(처음 10장)
- 끝까지 받은 답만 티켓 한 장. 거절 · 오류는 그대로(토큰은 남긴다)
- 티켓을 다 쓰면 429 — 무료는 출석 · 할 일, 유료는 다시 차는 날짜와 장수
- 앞 대화는 최근 10개만, 질문으로 시작하게 보낸다. 마지막은 질문, 1,000자까지
- 한 사람이 동시에 둘 · 1분에 너무 많이는 못 묻는다
- 한 달은 지갑을 만든 날부터 — 31일에 시작하면 짧은 달은 마지막 날에 다시 찬다
- 기능 확인(/v1/me/features)에 티켓이 보인다
"""

import json
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.ai import routes as chat
from app.ai.model import ModelError, ReplyEnd, reset_chat_model, set_chat_model
from app.ai.prompt import SYSTEM_PROMPT
from app.ai.tickets import add_months, current_period, peek, record
from app.core.auth import get_current_user_id
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.models import AiUsageModel


class FakeModel:
    def __init__(
        self,
        chunks: tuple[str, ...] = ("雨(あめ)は ", "비라는 뜻이다냥."),
        stop: str = "end_turn",
        fail: bool = False,
    ) -> None:
        self.chunks, self.stop, self.fail = chunks, stop, fail
        self.calls: list[tuple[str, list[dict[str, str]]]] = []

    def stream(self, system, messages):
        self.calls.append((system, messages))
        if self.fail:
            raise ModelError()
        yield from self.chunks
        yield ReplyEnd(stop_reason=self.stop, input_tokens=1200, output_tokens=80)


@pytest.fixture(autouse=True)
def _clean():
    chat.gate.reset()
    yield
    reset_chat_model()
    chat.gate.reset()
    app.dependency_overrides.pop(get_current_user_id, None)


def _client(monkeypatch: pytest.MonkeyPatch, *, pro: bool = True) -> tuple[TestClient, str]:
    Base.metadata.create_all(bind=engine)
    user = f"ai-{uuid.uuid4().hex[:8]}"
    monkeypatch.setattr(get_settings(), "premium_uids", user if pro else "")
    app.dependency_overrides[get_current_user_id] = lambda: user
    return TestClient(app), user


def _ask(client: TestClient, question: str = "雨는 무슨 뜻이야?", history: list[dict] | None = None):
    messages = (history or []) + [{"role": "user", "content": question}]
    return client.post("/v1/ai/chat", json={"messages": messages})


def _events(res) -> list[dict]:
    assert res.status_code == 200, res.text
    assert res.headers["content-type"].startswith("text/event-stream")
    return [json.loads(line[6:]) for line in res.text.splitlines() if line.startswith("data: ")]


def _usage(user: str) -> AiUsageModel | None:
    with SessionLocal() as session:
        return session.get(AiUsageModel, user)


def test_server_without_key_is_off(monkeypatch: pytest.MonkeyPatch) -> None:
    set_chat_model(None)
    client, _ = _client(monkeypatch)
    res = _ask(client)
    assert res.status_code == 503
    assert client.get("/v1/me/features").json()["ai_chat"] is False


def test_free_account_chats_with_welcome_tickets(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = FakeModel()
    set_chat_model(fake)
    client, _ = _client(monkeypatch, pro=False)

    features = client.get("/v1/me/features").json()
    assert features["ai_chat"] is True
    assert features["plan"] == "free"
    assert (features["ai_tickets"], features["ai_tickets_left"]) == (30, 10)
    assert features["ai_tickets_monthly"] == 0
    assert features["ai_tickets_reset_at"] is None  # 무료는 매달 채우지 않는다

    done = _events(_ask(client))[-1]
    assert done["type"] == "done"
    assert done["tickets"]["plan"] == "free"
    assert done["tickets"]["left"] == 9
    assert client.get("/v1/me/features").json()["ai_tickets_left"] == 9


def test_pro_answer_streams_and_uses_one_ticket(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = FakeModel()
    set_chat_model(fake)
    client, user = _client(monkeypatch)

    before = client.get("/v1/me/features").json()
    assert before["ai_chat"] is True
    assert before["plan"] == "pro"
    assert (before["ai_tickets"], before["ai_tickets_left"]) == (300, 100)
    assert before["ai_tickets_monthly"] == 100

    events = _events(_ask(client))
    assert [e["text"] for e in events if e["type"] == "text"] == list(fake.chunks)
    done = events[-1]
    assert done["type"] == "done"
    assert (done["tickets"]["limit"], done["tickets"]["left"]) == (300, 99)
    assert fake.calls[0][0] == SYSTEM_PROMPT

    usage = _usage(user)
    assert usage is not None
    assert (usage.used, usage.input_tokens, usage.output_tokens) == (1, 1200, 80)

    after = client.get("/v1/me/features").json()
    assert after["ai_tickets_left"] == 99
    assert after["ai_tickets_reset_at"] is not None


def test_refusal_and_errors_keep_the_ticket(monkeypatch: pytest.MonkeyPatch) -> None:
    client, user = _client(monkeypatch)

    set_chat_model(FakeModel(stop="refusal"))
    events = _events(_ask(client))
    assert events[-1]["type"] == "refusal"
    usage = _usage(user)
    assert usage is not None and usage.used == 0
    assert usage.input_tokens == 1200  # 비용은 남긴다

    set_chat_model(FakeModel(fail=True))
    assert _events(_ask(client))[-1]["type"] == "error"

    set_chat_model(FakeModel(chunks=("  ",)))
    assert _events(_ask(client))[-1]["type"] == "error"

    assert _usage(user).used == 0
    assert client.get("/v1/me/features").json()["ai_tickets_left"] == 100


def _set_balance(user: str, balance: int) -> None:
    """지갑을 만들고 남은 장수를 정한다."""
    with SessionLocal() as session:
        record(session, user, datetime.now(timezone.utc), counted=False, input_tokens=0, output_tokens=0)
        session.get(AiUsageModel, user).balance = balance
        session.commit()


def test_no_tickets_left(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = FakeModel()
    set_chat_model(fake)
    client, user = _client(monkeypatch)
    _set_balance(user, 2)

    for _ in range(2):
        assert _events(_ask(client))[-1]["type"] == "done"
    res = _ask(client)
    assert res.status_code == 429
    detail = res.json()["detail"]
    assert "티켓을 다 썼어요" in detail
    assert "100장이 채워지고" in detail
    assert len(fake.calls) == 2


def test_free_account_out_of_tickets_is_told_to_check_in(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = FakeModel()
    set_chat_model(fake)
    client, user = _client(monkeypatch, pro=False)
    _set_balance(user, 0)
    res = _ask(client)
    assert res.status_code == 429
    assert "출석" in res.json()["detail"]
    assert fake.calls == []


def test_history_is_trimmed_and_starts_with_a_question(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = FakeModel()
    set_chat_model(fake)
    client, _ = _client(monkeypatch)
    history = [
        {"role": "user" if i % 2 == 0 else "assistant", "content": f"말 {i}"} for i in range(12)
    ]
    _events(_ask(client, "마지막 질문", history))
    sent = fake.calls[0][1]
    assert len(sent) == 9  # 최근 10개 중 맨 앞 답을 뺐다
    assert sent[0] == {"role": "user", "content": "말 4"}
    assert sent[-1] == {"role": "user", "content": "마지막 질문"}


def test_bad_requests(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = FakeModel()
    set_chat_model(fake)
    client, _ = _client(monkeypatch)
    ends_with_answer = [{"role": "user", "content": "질문"}, {"role": "assistant", "content": "답"}]
    assert client.post("/v1/ai/chat", json={"messages": ends_with_answer}).status_code == 422
    assert _ask(client, "あ" * 1001).status_code == 422
    assert _ask(client, "   ").status_code == 422
    assert fake.calls == []


def test_one_question_at_a_time_and_not_too_fast() -> None:
    gate = chat._Gate()
    assert gate.enter("u", 0.0) is None
    assert gate.enter("u", 1.0) == chat.BUSY
    assert gate.enter("other", 1.0) is None  # 다른 사람은 상관없다
    assert gate.enter("u", chat.BUSY_TIMEOUT_SECONDS + 1) is None  # 끊긴 요청은 풀린다
    gate.leave("u")

    gate = chat._Gate()
    for i in range(chat.PER_MINUTE):
        assert gate.enter("u", float(i)) is None
        gate.leave("u")
    assert gate.enter("u", 30.0) == chat.TOO_FAST
    assert gate.enter("u", 61.0) is None


def test_month_starts_on_the_first_question() -> None:
    utc = timezone.utc
    start = datetime(2027, 1, 31, 9, 0, tzinfo=utc)
    assert add_months(start, 1) == datetime(2027, 2, 28, 9, 0, tzinfo=utc)
    assert add_months(start, 2) == datetime(2027, 3, 31, 9, 0, tzinfo=utc)
    assert add_months(start, 12) == datetime(2028, 1, 31, 9, 0, tzinfo=utc)

    assert current_period(start, datetime(2027, 2, 27, tzinfo=utc)) == (
        start,
        datetime(2027, 2, 28, 9, 0, tzinfo=utc),
    )
    assert current_period(start, datetime(2027, 3, 5, tzinfo=utc))[0] == datetime(
        2027, 2, 28, 9, 0, tzinfo=utc
    )


def test_tickets_refill_when_the_month_turns(monkeypatch: pytest.MonkeyPatch) -> None:
    Base.metadata.create_all(bind=engine)
    user = f"ai-{uuid.uuid4().hex[:8]}"
    monkeypatch.setattr(get_settings(), "premium_uids", user)
    first = datetime(2027, 1, 10, 12, 0, tzinfo=timezone.utc)
    with SessionLocal() as session:
        for _ in range(3):
            record(session, user, first, counted=True, input_tokens=10, output_tokens=5)
        assert peek(session, user, first + timedelta(days=5)).left == 97

        later = datetime(2027, 2, 11, tzinfo=timezone.utc)
        refilled = peek(session, user, later)
        assert refilled.left == 197  # 남은 97에 매달 100을 더한다
        assert refilled.resets_at == datetime(2027, 3, 10, 12, 0, tzinfo=timezone.utc)

        tickets = record(session, user, later, counted=True, input_tokens=10, output_tokens=5)
        assert tickets.left == 196
        row = session.get(AiUsageModel, user)
        assert (row.used, row.input_tokens) == (1, 10)
