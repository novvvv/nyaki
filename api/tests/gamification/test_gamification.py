from datetime import date, datetime, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.auth import get_current_user_id
from app.core.database import Base, engine
from app.gamification.services import _today
from app.main import app


def test_today_turns_at_5am_kst() -> None:
    # 2026-08-27 19:59 UTC == 2026-08-28 04:59 KST — 오전 5시 전이라 아직 8/27이다.
    # 20:00 UTC == 05:00 KST부터 8/28.
    for fixed_utc, expected in (
        (datetime(2026, 8, 27, 19, 59, tzinfo=timezone.utc), date(2026, 8, 27)),
        (datetime(2026, 8, 27, 20, 0, tzinfo=timezone.utc), date(2026, 8, 28)),
    ):
        with patch("app.gamification.services.datetime") as mock_datetime:
            mock_datetime.now.side_effect = lambda tz=None, at=fixed_utc: at.astimezone(tz)
            assert _today() == expected


def test_progress_for_new_user() -> None:
    """설정 row가 없는 신규 유저도 기본값 · 할 일 · 받을 티켓을 받는다."""
    Base.metadata.create_all(bind=engine)
    app.dependency_overrides[get_current_user_id] = lambda: "firebase-user-fresh"
    client = TestClient(app)

    body = client.get("/v1/progress").json()
    assert "churu_balance" not in body
    assert body["tickets"] == {
        "plan": "free",
        "left": 10,
        "limit": 30,
        "monthly": 0,
        "resets_at": None,
        "attendance": 1,
        "quests": 1,
    }
    assert body["quests"]["pet"] == {"status": "open", "left": 0}
    assert body["quests"]["review"]["status"] == "empty"  # 복습할 카드가 없다
    assert body["quests"]["rewarded"] is False
