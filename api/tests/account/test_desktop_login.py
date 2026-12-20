"""맥 냐키 앱 로그인 — 웹이 일회용 code를 받고, 앱이 code + verifier로 custom token을 받는다.

여기서 지키는 것
- code는 로그인한 사람만 받는다
- 맞는 verifier를 내면 그 사람의 custom token이 나온다
- code는 한 번만 쓴다 — verifier가 틀려도 사라진다
- 2분이 지나면 못 쓴다
- 새 code를 받으면 예전 code는 못 쓴다
- DB에는 code 자체가 남지 않는다
"""

import hashlib
import secrets
import uuid
from base64 import urlsafe_b64encode
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from firebase_admin import auth
from sqlalchemy import select, update

from app.core.auth import get_current_user_id
from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.models import DesktopLoginCodeModel


def _pair() -> tuple[str, str]:
    """앱이 하듯 verifier(32바이트 난수)와 그 challenge(SHA-256, base64url)를 만든다."""
    verifier = secrets.token_urlsafe(32)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return verifier, urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def _client(user: str | None) -> TestClient:
    Base.metadata.create_all(bind=engine)
    if user is None:
        app.dependency_overrides.pop(get_current_user_id, None)
    else:
        app.dependency_overrides[get_current_user_id] = lambda: user
    return TestClient(app)


def _user() -> str:
    return f"desktop-{uuid.uuid4().hex[:8]}"


@pytest.fixture(autouse=True)
def custom_tokens(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    """Firebase를 실제로 부르지 않는다. 누구 것을 만들었는지만 적는다."""
    made: list[str] = []

    def create(uid: str) -> bytes:
        made.append(uid)
        return f"custom-token-for-{uid}".encode()

    monkeypatch.setattr(auth, "create_custom_token", create)
    return made


def _issue(client: TestClient, challenge: str) -> str:
    response = client.post("/v1/desktop-login/codes", json={"challenge": challenge})
    assert response.status_code == 201, response.text
    assert response.json()["expires_in"] == 120
    return response.json()["code"]


def _exchange(client: TestClient, code: str, verifier: str):
    return client.post("/v1/desktop-login/exchange", json={"code": code, "verifier": verifier})


def test_code_needs_login() -> None:
    _, challenge = _pair()
    response = _client(None).post("/v1/desktop-login/codes", json={"challenge": challenge})
    assert response.status_code == 401


def test_right_verifier_gets_my_custom_token(custom_tokens: list[str]) -> None:
    user = _user()
    client = _client(user)
    verifier, challenge = _pair()
    code = _issue(client, challenge)

    # 앱은 로그인 없이 부른다.
    response = _exchange(_client(None), code, verifier)

    assert response.status_code == 200, response.text
    assert response.json() == {"custom_token": f"custom-token-for-{user}"}
    assert custom_tokens == [user]


def test_code_works_only_once() -> None:
    client = _client(_user())
    verifier, challenge = _pair()
    code = _issue(client, challenge)

    assert _exchange(client, code, verifier).status_code == 200
    assert _exchange(client, code, verifier).status_code == 400


def test_wrong_verifier_burns_the_code(custom_tokens: list[str]) -> None:
    client = _client(_user())
    verifier, challenge = _pair()
    other, _ = _pair()
    code = _issue(client, challenge)

    assert _exchange(client, code, other).status_code == 400
    # 맞는 verifier로 다시 내도 이미 사라졌다.
    assert _exchange(client, code, verifier).status_code == 400
    assert custom_tokens == []


def test_expired_code_is_refused(custom_tokens: list[str]) -> None:
    client = _client(_user())
    verifier, challenge = _pair()
    code = _issue(client, challenge)
    code_hash = hashlib.sha256(code.encode()).hexdigest()
    with SessionLocal() as session:
        session.execute(
            update(DesktopLoginCodeModel)
            .where(DesktopLoginCodeModel.code_hash == code_hash)
            .values(expires_at=datetime.now(timezone.utc) - timedelta(seconds=1))
        )
        session.commit()

    assert _exchange(client, code, verifier).status_code == 400
    assert custom_tokens == []


def test_new_code_replaces_the_old_one() -> None:
    client = _client(_user())
    old_verifier, old_challenge = _pair()
    old_code = _issue(client, old_challenge)
    new_verifier, new_challenge = _pair()
    new_code = _issue(client, new_challenge)

    assert _exchange(client, old_code, old_verifier).status_code == 400
    assert _exchange(client, new_code, new_verifier).status_code == 200


def test_other_users_codes_survive_a_new_code() -> None:
    first = _client(_user())
    verifier, challenge = _pair()
    code = _issue(first, challenge)
    # 다른 사람이 code를 받아도 내 code는 그대로다.
    _issue(_client(_user()), _pair()[1])

    assert _exchange(first, code, verifier).status_code == 200


def test_only_the_hash_is_stored() -> None:
    user = _user()
    client = _client(user)
    _, challenge = _pair()
    code = _issue(client, challenge)

    with SessionLocal() as session:
        stored = session.scalars(
            select(DesktopLoginCodeModel.code_hash).where(DesktopLoginCodeModel.user_id == user)
        ).all()
    assert stored == [hashlib.sha256(code.encode()).hexdigest()]


@pytest.mark.parametrize("challenge", ["", "short", "a" * 42, "a" * 44, "a" * 42 + "="])
def test_bad_challenge_is_refused(challenge: str) -> None:
    response = _client(_user()).post("/v1/desktop-login/codes", json={"challenge": challenge})
    assert response.status_code == 422


def test_unknown_code_is_refused() -> None:
    verifier, _ = _pair()
    assert _exchange(_client(None), secrets.token_urlsafe(32), verifier).status_code == 400
