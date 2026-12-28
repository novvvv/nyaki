"""날짜별 암기 추이 — 채점 기록을 다시 돌려 그날 끝의 OK / 전체 카드 수를 센다.

여기서 지키는 것
- 그날 아직 없던 카드는 분모에도 없다
- 외움 두 번(10분 단계 통과)이면 그날부터 OK
- 복습일을 자기 간격만큼 넘기면 X로 내려간다(암기율과 같은 기준)
- 오늘은 지금 카드 상태 — 암기율 막대와 같은 값
- 지난날은 지금 상태에서 거꾸로 — 기록 없이 동기화된 복습도 오늘만 튀지 않는다
"""

import uuid
from datetime import datetime, time, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import update

from app.core.auth import get_current_user_id
from app.core.database import Base, SessionLocal, engine
from app.core.days import study_offset
from app.main import app
from app.models import CardModel, ReviewLogModel

BOOK = "history-book"


def _client() -> tuple[TestClient, str]:
    Base.metadata.create_all(bind=engine)
    user = f"history-{uuid.uuid4().hex[:8]}"
    app.dependency_overrides[get_current_user_id] = lambda: user
    client = TestClient(app)
    now = datetime.now(timezone.utc).isoformat()
    assert (
        client.put(
            f"/v1/word-books/{BOOK}",
            json={"id": BOOK, "title": BOOK, "created_at": now, "updated_at": now},
        ).status_code
        == 200
    )
    return client, user


def _word(client: TestClient, word_id: str) -> None:
    now = datetime.now(timezone.utc).isoformat()
    assert (
        client.put(
            f"/v1/word-books/{BOOK}/words/{word_id}",
            json={
                "id": word_id,
                "word_book_id": BOOK,
                "term": word_id,
                "meaning": "뜻",
                "created_at": now,
                "updated_at": now,
            },
        ).status_code
        == 200
    )


def _noon(days_ago: int) -> datetime:
    """며칠 전 정오(UTC). 자정 경계를 피한다.

    하루는 오전 5시에 바뀐다(tz_offset 0이면 UTC 오전 5시, app/core/days.py) — UTC 0~5시에
    돌려도 서버와 같은 날을 세도록 study_offset으로 날짜를 잡는다.
    """
    day = (datetime.now(timezone.utc) + study_offset(0)).date() - timedelta(days=days_ago)
    return datetime.combine(day, time(12), tzinfo=timezone.utc)


def _backdate(user: str, word_id: str, created: datetime) -> None:
    with SessionLocal() as session:
        session.execute(
            update(CardModel)
            .where(CardModel.user_id == user, CardModel.word_id == word_id)
            .values(created_at=created, srs_due_at=created)
        )
        session.commit()


def _log(user: str, word_id: str, grade: str, at: datetime) -> None:
    with SessionLocal() as session:
        session.add(
            ReviewLogModel(
                id=uuid.uuid4().hex,
                user_id=user,
                word_id=word_id,
                card_id=f"{word_id}:recognition",
                grade=grade,
                reviewed_at=at,
                created_at=at,
            )
        )
        session.commit()


def _set_now_state(user: str, word_id: str, interval: int, due: datetime) -> None:
    with SessionLocal() as session:
        session.execute(
            update(CardModel)
            .where(CardModel.user_id == user, CardModel.word_id == word_id)
            .values(srs_interval_days=interval, srs_due_at=due)
        )
        session.commit()


def _set_state(user: str, word_id: str, **values: object) -> None:
    with SessionLocal() as session:
        session.execute(
            update(CardModel)
            .where(CardModel.user_id == user, CardModel.word_id == word_id)
            .values(**values)
        )
        session.commit()


def _points(client: TestClient, days: int) -> list[tuple[int, int]]:
    rows = client.get(
        "/v1/stats/mastery-history", params={"days": days, "tz_offset": 0}
    ).json()
    row = next(row for row in rows if row["word_book_id"] == BOOK)
    return [(p["ok"], p["cards"]) for p in row["points"]]


def test_card_counts_only_from_the_day_it_was_added() -> None:
    client, user = _client()
    _word(client, "old")
    _word(client, "new")
    _backdate(user, "old", _noon(2))

    # 2일 전 · 어제 · 오늘. "new"는 오늘 생겼다.
    assert _points(client, 3) == [(0, 1), (0, 1), (0, 2)]


def test_learning_then_forgetting_shows_up_by_date() -> None:
    client, user = _client()
    _word(client, "w1")
    _backdate(user, "w1", _noon(9))
    # 9일 전: 외움 두 번(0분 · 10분 단계) → 졸업, 1일 간격.
    _log(user, "w1", "good", _noon(9))
    _log(user, "w1", "good", _noon(9) + timedelta(minutes=10))
    # 그 뒤로 복습을 안 했다. 복습일(8일 전)에서 1일이 더 지난 7일 전 정오부터 X.
    _set_now_state(user, "w1", 1, _noon(8))

    points = _points(client, 10)
    #        9일 전   8일 전  7일 전부터 · · · 오늘
    assert points == [(1, 1), (1, 1)] + [(0, 1)] * 8


def test_today_matches_current_mastery_rate() -> None:
    client, user = _client()
    _word(client, "w1")
    _word(client, "w2")
    # 기록 없이 동기화된 카드처럼 지금 상태만 OK로 둔다.
    _set_now_state(
        user, "w1", 3, datetime.now(timezone.utc) + timedelta(days=3)
    )

    assert _points(client, 1) == [(1, 2)]
    rows = client.get("/v1/word-books/summaries").json()
    assert next(r for r in rows if r["word_book_id"] == BOOK)["mastery_rate"] == 50


def test_long_term_counts_cards_a_month_or_more_apart() -> None:
    """장기 기억(long) — OK 카드 가운데 다음 복습까지 한 달 이상 남은 카드.
    암기 단계의 마지막 칸(1달+)과 같은 값이어야 한다."""
    client, user = _client()
    for word_id in ("month", "week", "stale"):
        _word(client, word_id)
    now = datetime.now(timezone.utc)
    _set_now_state(user, "month", 30, now + timedelta(days=30))
    _set_now_state(user, "week", 7, now + timedelta(days=7))
    # 한 달 간격인데 복습일을 한 달 넘게 넘겼다 — OK에서도 장기 기억에서도 빠진다.
    _set_now_state(user, "stale", 30, now - timedelta(days=31))

    rows = client.get(
        "/v1/stats/mastery-history", params={"days": 1, "tz_offset": 0}
    ).json()
    point = next(row for row in rows if row["word_book_id"] == BOOK)["points"][-1]
    assert (point["ok"], point["cards"], point["long"]) == (2, 3, 1)

    summaries = client.get("/v1/word-books/summaries").json()
    summary = next(row for row in summaries if row["word_book_id"] == BOOK)
    assert summary["stages"][5] == point["long"]


def test_past_days_follow_the_current_state_backward() -> None:
    """오늘 장기 기억인 카드가 지난날 내내 0이다가 오늘만 튀면 안 된다.

    - synced: 앱이 기록 없이 동기화했다. 5일 전에 복습해 간격 40일(연속 5번).
      그 앞은 외움 한 번 전 — 간격 16일(16 × 2.5 = 40)로 외운 카드였다.
    - logged: 웹에서 2일 전에 외움 — 간격 20일 → 50일(연속 6번). 기록은 그 하나뿐.
    """
    client, user = _client()
    for word_id in ("synced", "logged"):
        _word(client, word_id)
        _backdate(user, word_id, _noon(12))
    _set_state(
        user,
        "synced",
        srs_ease_factor=2.5,
        srs_interval_days=40,
        srs_repetitions=5,
        srs_last_reviewed_at=_noon(5),
        srs_due_at=_noon(5) + timedelta(days=40),
        srs_learning_step=None,
    )
    _log(user, "logged", "good", _noon(2))
    _set_state(
        user,
        "logged",
        srs_ease_factor=2.5,
        srs_interval_days=50,
        srs_repetitions=6,
        srs_last_reviewed_at=_noon(2),
        srs_due_at=_noon(2) + timedelta(days=50),
        srs_learning_step=None,
    )

    rows = client.get(
        "/v1/stats/mastery-history", params={"days": 10, "tz_offset": 0}
    ).json()
    points = [
        (p["ok"], p["cards"], p["long"])
        for p in next(row for row in rows if row["word_book_id"] == BOOK)["points"]
    ]
    #          9~6일 전: 둘 다 외운 카드  5~3일 전: synced가 장기   2일 전~오늘: 둘 다 장기
    assert points == [(2, 2, 0)] * 4 + [(2, 2, 1)] * 3 + [(2, 2, 2)] * 3


def test_spans_count_cards_by_days_until_next_review() -> None:
    """기준별 장기 기억(spans) — OK 카드 가운데 다음 복습까지 N일 이상 남은 카드.
    메인의 장기 기억 곡선이 5일 · 14일 · 30일 기준을 바꿔 볼 때 쓴다. spans[30] == long."""
    client, user = _client()
    for word_id in ("i3", "i8", "i20", "i50", "stale"):
        _word(client, word_id)
    now = datetime.now(timezone.utc)
    for word_id, interval in (("i3", 3), ("i8", 8), ("i20", 20), ("i50", 50)):
        _set_now_state(user, word_id, interval, now + timedelta(days=interval))
    # 50일 간격인데 복습일을 50일 넘게 넘겼다 — 어느 기준에도 들지 않는다.
    _set_now_state(user, "stale", 50, now - timedelta(days=51))

    rows = client.get(
        "/v1/stats/mastery-history", params={"days": 1, "tz_offset": 0}
    ).json()
    point = next(row for row in rows if row["word_book_id"] == BOOK)["points"][-1]
    assert point["ok"] == 4
    assert point["spans"] == {"5": 3, "14": 2, "30": 1}
    assert point["spans"]["30"] == point["long"]


def test_spans_follow_past_days_too() -> None:
    """지난날도 그날의 간격으로 센다 — 2일 전 외움으로 간격 20일 → 50일."""
    client, user = _client()
    _word(client, "w1")
    _backdate(user, "w1", _noon(12))
    _log(user, "w1", "good", _noon(2))
    _set_state(
        user,
        "w1",
        srs_ease_factor=2.5,
        srs_interval_days=50,
        srs_repetitions=6,
        srs_last_reviewed_at=_noon(2),
        srs_due_at=_noon(2) + timedelta(days=50),
        srs_learning_step=None,
    )

    rows = client.get(
        "/v1/stats/mastery-history", params={"days": 4, "tz_offset": 0}
    ).json()
    spans = [
        p["spans"]
        for p in next(row for row in rows if row["word_book_id"] == BOOK)["points"]
    ]
    #       3일 전: 간격 20일                2일 전~오늘: 간격 50일
    assert spans == [{"5": 1, "14": 1, "30": 0}] + [{"5": 1, "14": 1, "30": 1}] * 3
