"""복습할 카드를 고른 단어장 것만 받는다 — 맥 · 휴대폰 복습의 '단어장 고르기'."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.core.auth import get_current_user_id
from app.core.database import Base, engine
from app.main import app


def _client(user: str) -> TestClient:
    Base.metadata.create_all(bind=engine)
    app.dependency_overrides[get_current_user_id] = lambda: user
    return TestClient(app)


def _book(client: TestClient, book_id: str) -> None:
    now = datetime.now(timezone.utc).isoformat()
    response = client.put(
        f"/v1/word-books/{book_id}",
        json={
            "id": book_id,
            "title": book_id,
            "created_at": now,
            "updated_at": now,
            "is_deleted": False,
        },
    )
    assert response.status_code == 200


def _word(client: TestClient, book_id: str, word_id: str) -> None:
    created = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    response = client.put(
        f"/v1/word-books/{book_id}/words/{word_id}",
        json={
            "id": word_id,
            "word_book_id": book_id,
            "term": word_id,
            "meaning": "뜻",
            "created_at": created,
            "updated_at": created,
            "is_deleted": False,
        },
    )
    assert response.status_code == 200


def _due_ids(client: TestClient, query: str = "") -> set[str]:
    response = client.get(f"/v1/review/due?limit=9999{query}")
    assert response.status_code == 200
    return {card["word"]["id"] for card in response.json()["cards"]}


def _setup(user: str) -> TestClient:
    client = _client(user)
    for book in ("book-a", "book-b", "book-c"):
        _book(client, book)
    _word(client, "book-a", "a1")
    _word(client, "book-a", "a2")
    _word(client, "book-b", "b1")
    _word(client, "book-c", "c1")
    return client


def test_without_books_every_book_is_due() -> None:
    client = _setup("firebase-user-due-books-all")

    assert _due_ids(client) == {"a1", "a2", "b1", "c1"}

    app.dependency_overrides.clear()


def test_one_book_gives_only_its_cards() -> None:
    client = _setup("firebase-user-due-books-one")

    assert _due_ids(client, "&book_id=book-a") == {"a1", "a2"}

    app.dependency_overrides.clear()


def test_several_books_are_joined() -> None:
    client = _setup("firebase-user-due-books-two")

    assert _due_ids(client, "&book_id=book-a&book_id=book-c") == {"a1", "a2", "c1"}

    app.dependency_overrides.clear()


def test_unknown_or_other_users_book_gives_nothing() -> None:
    """남의 단어장 id를 넣어도 그 사람 카드는 오지 않는다."""
    _setup("firebase-user-due-books-owner")
    client = _client("firebase-user-due-books-stranger")

    assert _due_ids(client, "&book_id=book-a") == set()
    assert _due_ids(client, "&book_id=nope") == set()

    app.dependency_overrides.clear()
