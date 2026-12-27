"""오늘 할 일 — 냐키 쓰다듬기 · 단어 추가하기 · 복습하기. 다 하면 티켓.

여기서 지키는 것
- 쓰다듬기는 누르기만 하면 된다. 다시 눌러도 안전하다
- 단어 · 빈칸 노트를 새로 넣으면 '단어 추가하기'. 고치기는 아니다
- 복습할 카드가 없으면 '복습하기'는 할 수 없다(empty). 한 장이라도 채점하면 했다(남은 카드가 있어도)
- 세 번째 일을 하는 순간 서버가 바로 티켓을 넣는다(무료 1 · Pro 5). 하루에 한 번만
- 오전 5시(KST)가 지나면 다시 처음부터
"""

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.core.auth import get_current_user_id
from app.core.config import get_settings
from app.core.database import Base, engine
from app.gamification import services
from app.main import app

KST = timezone(timedelta(hours=9))


@pytest.fixture(autouse=True)
def _logout():
    yield
    app.dependency_overrides.pop(get_current_user_id, None)


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> dict[str, datetime]:
    """할 일을 판정하는 "지금"(KST). 카드 복습 시각은 진짜 시계를 쓴다."""
    now = {"kst": datetime.now(KST)}
    monkeypatch.setattr(services, "_now_kst", lambda: now["kst"])
    return now


def _client() -> tuple[TestClient, str]:
    Base.metadata.create_all(bind=engine)
    user = f"quest-{uuid.uuid4().hex[:8]}"
    app.dependency_overrides[get_current_user_id] = lambda: user
    return TestClient(app), user


def _stamp() -> dict[str, str]:
    now = datetime.now(timezone.utc).isoformat()
    return {"created_at": now, "updated_at": now}


def _book(client: TestClient) -> None:
    res = client.put("/v1/word-books/b1", json={"id": "b1", "title": "단어장", **_stamp()})
    assert res.status_code == 200, res.text


def _word(client: TestClient, word_id: str = "w1", meaning: str = "고양이") -> None:
    res = client.put(
        f"/v1/word-books/b1/words/{word_id}",
        json={"id": word_id, "word_book_id": "b1", "term": "猫", "meaning": meaning, **_stamp()},
    )
    assert res.status_code == 200, res.text


def _quests(client: TestClient) -> dict:
    return client.get("/v1/progress").json()["quests"]


def _left(client: TestClient) -> int:
    return client.get("/v1/progress").json()["tickets"]["left"]


def _finish_reviews(client: TestClient) -> None:
    """지금 낼 카드를 0장이 될 때까지 '외움'으로 채점한다."""
    for _ in range(5):
        cards = client.get("/v1/review/due?limit=50").json()["cards"]
        if not cards:
            return
        grades = [
            {
                "id": f"g-{uuid.uuid4().hex[:8]}",
                "word_id": card["word"]["id"],
                "card_id": card["id"],
                "grade": "good",
                "reviewed_at": datetime.now(timezone.utc).isoformat(),
            }
            for card in cards
        ]
        assert client.post("/v1/review/grades", json={"grades": grades}).status_code == 200
    raise AssertionError("카드가 줄지 않는다")


def _grade_one(client: TestClient, grade: str = "good") -> None:
    """지금 낼 카드 중 한 장만 채점한다."""
    card = client.get("/v1/review/due?limit=1").json()["cards"][0]
    grades = [
        {
            "id": f"g-{uuid.uuid4().hex[:8]}",
            "word_id": card["word"]["id"],
            "card_id": card["id"],
            "grade": grade,
            "reviewed_at": datetime.now(timezone.utc).isoformat(),
        }
    ]
    assert client.post("/v1/review/grades", json={"grades": grades}).status_code == 200


def test_pet_is_one_tap_and_safe_to_repeat(clock) -> None:
    client, _ = _client()
    first = client.post("/v1/progress/pet").json()
    assert first["granted"] == 0
    assert first["quests"]["pet"]["status"] == "done"
    again = client.post("/v1/progress/pet").json()
    assert again["granted"] == 0
    assert again["quests"]["pet"]["status"] == "done"


def test_review_is_empty_without_cards_and_opens_after_adding_a_word(clock) -> None:
    client, _ = _client()
    assert _quests(client)["review"] == {"status": "empty", "left": 0}

    _book(client)
    _word(client)
    quests = _quests(client)
    assert quests["add_word"]["status"] == "done"
    assert quests["review"]["status"] == "open"
    assert quests["review"]["left"] >= 1


def test_all_three_give_tickets_right_away_and_only_once(clock) -> None:
    client, _ = _client()
    _book(client)
    _word(client)
    _finish_reviews(client)
    quests = _quests(client)
    assert quests["review"]["status"] == "done"
    assert quests["rewarded"] is False
    before = _left(client)

    pet = client.post("/v1/progress/pet").json()
    assert pet["granted"] == 1
    assert pet["quests"]["rewarded"] is True
    assert pet["tickets"]["left"] == before + 1

    # 같은 날 다시 해도 더 주지 않는다
    assert client.post("/v1/progress/pet").json()["granted"] == 0
    _word(client, "w2")
    assert _left(client) == before + 1


def test_finishing_review_last_also_rewards(clock, monkeypatch: pytest.MonkeyPatch) -> None:
    client, user = _client()
    monkeypatch.setattr(get_settings(), "premium_uids", user)
    client.post("/v1/progress/pet")
    _book(client)
    _word(client)
    before = _left(client)

    _finish_reviews(client)

    quests = _quests(client)
    assert quests["rewarded"] is True
    assert quests["reward"] == 5
    assert _left(client) == before + 5


def test_one_grade_is_enough_even_with_cards_left(clock) -> None:
    """'모름' 한 장이어도 했다 — 남은 카드를 다 보지 않아도 된다."""
    client, _ = _client()
    _book(client)
    _word(client, "w1")
    _word(client, "w2")
    assert _quests(client)["review"]["status"] == "open"

    _grade_one(client, "again")

    assert client.get("/v1/review/due?limit=50").json()["cards"]  # 아직 남은 카드가 있다
    assert _quests(client)["review"]["status"] == "done"


def test_editing_a_word_is_not_adding(clock) -> None:
    client, _ = _client()
    _book(client)
    _word(client)
    clock["kst"] += timedelta(days=1)
    assert _quests(client)["add_word"]["status"] == "open"

    _word(client, meaning="야옹이")  # 같은 단어를 고친다
    assert _quests(client)["add_word"]["status"] == "open"


def test_cloze_note_counts_as_adding(clock) -> None:
    client, _ = _client()
    _book(client)
    res = client.put(
        "/v1/word-books/b1/cloze-notes/n1",
        json={"id": "n1", "word_book_id": "b1", "text": "{{c1::猫}}が好き", **_stamp()},
    )
    assert res.status_code == 200, res.text
    assert _quests(client)["add_word"]["status"] == "done"


def test_tasks_start_over_at_5am(clock) -> None:
    client, _ = _client()
    clock["kst"] = clock["kst"].replace(hour=4, minute=59)
    client.post("/v1/progress/pet")
    assert _quests(client)["pet"]["status"] == "done"

    clock["kst"] = clock["kst"].replace(hour=5, minute=0)
    assert _quests(client)["pet"]["status"] == "open"
