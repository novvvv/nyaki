"""AI 티켓 지갑의 규칙 — 모델 없이 app/ai/tickets.py만 본다.

여기서 지키는 것
- 무료는 처음 10장, Pro는 100장, Max는 200장으로 시작한다
- 받는 건 상한(무료 30 · Pro 300 · Max 600)을 넘지 않는다
- 유료는 한 달마다 매달 장수를 더한다. 여러 달 만에 와도 상한까지만
- 플랜을 올리면 바로 매달 장수를 더하고 그때가 새 기준일이다
- 플랜을 내려도 남은 티켓은 그대로 — 새 상한 아래로 내려갈 때까지 받지 못한다
- 조회(peek)는 지갑을 만들지 않는다
"""

import uuid
from datetime import datetime, timedelta, timezone

import pytest

from app.ai.tickets import grant, peek, record
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.models import AiUsageModel

T0 = datetime(2027, 1, 10, 12, 0, tzinfo=timezone.utc)


@pytest.fixture
def user(monkeypatch: pytest.MonkeyPatch) -> str:
    Base.metadata.create_all(bind=engine)
    monkeypatch.setattr(get_settings(), "premium_uids", "")
    monkeypatch.setattr(get_settings(), "max_uids", "")
    return f"wallet-{uuid.uuid4().hex[:8]}"


def _plan(monkeypatch: pytest.MonkeyPatch, user: str, plan: str) -> None:
    monkeypatch.setattr(get_settings(), "premium_uids", user if plan == "pro" else "")
    monkeypatch.setattr(get_settings(), "max_uids", user if plan == "max" else "")


def _spend(session, user: str, now: datetime, times: int = 1) -> None:
    for _ in range(times):
        record(session, user, now, counted=True, input_tokens=1, output_tokens=1)


def test_starting_balance_per_plan(monkeypatch: pytest.MonkeyPatch, user: str) -> None:
    with SessionLocal() as session:
        free = peek(session, user, T0)
        assert (free.plan, free.left, free.limit, free.monthly, free.resets_at) == (
            "free", 10, 30, 0, None,
        )
        assert session.get(AiUsageModel, user) is None  # 조회는 지갑을 만들지 않는다

        _plan(monkeypatch, user, "pro")
        assert (peek(session, user, T0).left, peek(session, user, T0).limit) == (100, 300)
        _plan(monkeypatch, user, "max")
        assert (peek(session, user, T0).left, peek(session, user, T0).limit) == (200, 600)


def test_rewards_stop_at_the_cap(user: str) -> None:
    with SessionLocal() as session:
        for _ in range(25):
            grant(session, user, "attendance", T0)
        session.commit()
        assert peek(session, user, T0).left == 30
        granted, tickets = grant(session, user, "quests", T0)
        assert (granted, tickets.left) == (0, 30)


def test_monthly_fill_adds_and_caps(monkeypatch: pytest.MonkeyPatch, user: str) -> None:
    _plan(monkeypatch, user, "pro")
    with SessionLocal() as session:
        _spend(session, user, T0, 10)
        assert peek(session, user, T0).left == 90

        next_month = datetime(2027, 2, 10, 12, 0, tzinfo=timezone.utc)
        assert peek(session, user, next_month - timedelta(seconds=1)).left == 90
        assert peek(session, user, next_month).left == 190

        # 다섯 달 만에 와도 상한까지만
        later = datetime(2027, 7, 1, tzinfo=timezone.utc)
        assert peek(session, user, later).left == 300
        _spend(session, user, later)
        row = session.get(AiUsageModel, user)
        assert (row.balance, row.used) == (299, 1)


def test_free_plan_has_no_monthly_fill(user: str) -> None:
    with SessionLocal() as session:
        _spend(session, user, T0, 3)
        assert peek(session, user, datetime(2027, 6, 1, tzinfo=timezone.utc)).left == 7


def test_upgrade_adds_monthly_now_and_moves_the_billing_day(
    monkeypatch: pytest.MonkeyPatch, user: str
) -> None:
    with SessionLocal() as session:
        _spend(session, user, T0, 4)  # 무료 10 → 6
        _plan(monkeypatch, user, "pro")
        upgraded_at = T0 + timedelta(days=3)
        tickets = peek(session, user, upgraded_at)
        assert (tickets.plan, tickets.left) == ("pro", 106)
        assert tickets.resets_at == datetime(2027, 2, 13, 12, 0, tzinfo=timezone.utc)

        _spend(session, user, upgraded_at)
        _plan(monkeypatch, user, "max")
        assert peek(session, user, upgraded_at).left == 305  # 105 + 200


def test_downgrade_keeps_the_balance_but_stops_rewards(
    monkeypatch: pytest.MonkeyPatch, user: str
) -> None:
    _plan(monkeypatch, user, "max")
    with SessionLocal() as session:
        _spend(session, user, T0)  # 199
        _plan(monkeypatch, user, "free")
        granted, tickets = grant(session, user, "attendance", T0 + timedelta(days=1))
        session.commit()
        assert (tickets.plan, tickets.left, tickets.limit, granted) == ("free", 199, 30, 0)
        # 한 달이 지나도 무료는 채우지 않는다
        assert peek(session, user, T0 + timedelta(days=40)).left == 199
