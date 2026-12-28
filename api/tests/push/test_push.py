"""휴대폰 복습 알림(웹 푸시) — 진짜 푸시 서비스에는 보내지 않는다(가짜 send · 가짜 requests.post).

여기서 지키는 것
- VAPID 키가 없는 서버는 알림을 켤 수 없다(key는 enabled false, 켜기는 503)
- 브라우저 푸시 서비스 주소만 받는다(아무 주소로나 서버가 요청을 보내지 않게)
- 같은 기기는 한 줄 — 다른 계정이 켜면 그 계정으로 넘어간다. 남의 기기는 못 보고 못 끈다
- 처음엔 정한 시각(오후 6시) — 그 기기 시각으로 매일 그 시각들에. 시각은 HH:MM 1~4개
- 알리는 때(방식 · 시각 · 간격)가 바뀔 때만 다음 차례를 다시 센다
- 차례가 된 기기에 복습할 카드가 있을 때만 보낸다. 같은 차례를 두 번 보내지 않는다
- 밤에는 쉬기(간격마다): 그 기기 시각 밤 11시~아침 8시에는 안 보내고 아침 8시로 미룬다.
  정한 시각은 고른 시각이라 밤에도 보낸다
- 없는 주소(404 · 410)는 지우고, 다른 실패는 FAILURE_LIMIT번 이어지면 지운다
- 회원 탈퇴하면 같이 지워진다
- 만든 키로 실제 암호화 · 서명까지 된다
"""

import base64
import os
import uuid
from datetime import datetime, timedelta, timezone

import pytest
import requests
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.account.services import delete_account_data
from app.core.auth import get_current_user_id
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.models import PushSubscriptionModel
from app.push import reminders
from app.push.keys import new_keys
from app.push.reminders import (
    FAILURE_LIMIT,
    PushFailed,
    PushGone,
    endpoint_id,
    in_quiet,
    next_time_at,
    push_host_allowed,
    quiet_end,
    run_tick,
    send_web_push,
)

KST = 540
ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc123"


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _browser_keys() -> dict[str, str]:
    """브라우저가 주는 것과 같은 모양의 구독 키(p256dh · auth)."""
    key = ec.generate_private_key(ec.SECP256R1())
    public = key.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    return {"p256dh": _b64(public), "auth": _b64(os.urandom(16))}


@pytest.fixture(autouse=True)
def clean(monkeypatch: pytest.MonkeyPatch):
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        session.execute(delete(PushSubscriptionModel))
        session.commit()
    public_key, private_key = new_keys()
    monkeypatch.setattr(get_settings(), "vapid_public_key", public_key)
    monkeypatch.setattr(get_settings(), "vapid_private_key", private_key)
    yield
    app.dependency_overrides.pop(get_current_user_id, None)


def _client(user: str | None = None) -> tuple[TestClient, str]:
    user = user or f"push-{uuid.uuid4().hex[:8]}"
    app.dependency_overrides[get_current_user_id] = lambda: user
    return TestClient(app), user


def _body(endpoint: str = ENDPOINT, **extra) -> dict:
    return {"endpoint": endpoint, "keys": _browser_keys(), **extra}


def _row(
    user: str,
    *,
    next_at: datetime,
    every: int = 60,
    quiet: bool = True,
    failures: int = 0,
    endpoint: str | None = None,
    mode: str = "every",
    times: str = "18:00",
) -> str:
    endpoint = endpoint or f"https://fcm.googleapis.com/fcm/send/{uuid.uuid4().hex}"
    keys = _browser_keys()
    with SessionLocal() as session:
        session.add(
            PushSubscriptionModel(
                id=endpoint_id(endpoint),
                user_id=user,
                endpoint=endpoint,
                p256dh=keys["p256dh"],
                auth=keys["auth"],
                mode=mode,
                times=times,
                every_minutes=every,
                quiet=quiet,
                tz_offset=KST,
                next_at=next_at,
                failures=failures,
                created_at=next_at,
                updated_at=next_at,
            )
        )
        session.commit()
    return endpoint_id(endpoint)


def _get(row_id: str) -> PushSubscriptionModel | None:
    with SessionLocal() as session:
        row = session.get(PushSubscriptionModel, row_id)
        if row is not None:
            session.expunge(row)
        return row


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


# 2026-12-28 12:00 KST — 낮
NOON = datetime(2026, 12, 28, 3, 0, tzinfo=timezone.utc)


# ---------- 키 · 켜기 ----------


def test_key_needs_vapid_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    client, _ = _client()
    res = client.get("/v1/push/key")
    assert res.json() == {"enabled": True, "public_key": get_settings().vapid_public_key}

    monkeypatch.setattr(get_settings(), "vapid_private_key", "")
    assert client.get("/v1/push/key").json() == {"enabled": False, "public_key": ""}
    res = client.put("/v1/push/subscription", json=_body())
    assert res.status_code == 503


@pytest.mark.parametrize(
    "endpoint",
    [
        "https://evil.example.com/push",
        "http://fcm.googleapis.com/fcm/send/x",
        "https://fcm.googleapis.com:8443/fcm/send/x",
        "https://user@fcm.googleapis.com/fcm/send/x",
        "https://fcm.googleapis.com.evil.com/x",
        "https://notapple.com/x",
    ],
)
def test_rejects_other_hosts(endpoint: str) -> None:
    client, _ = _client()
    assert client.put("/v1/push/subscription", json=_body(endpoint)).status_code == 400


@pytest.mark.parametrize(
    "endpoint",
    [
        "https://fcm.googleapis.com/fcm/send/x",
        "https://updates.push.services.mozilla.com/wpush/v2/x",
        "https://web.push.apple.com/QH",
        "https://api.push.apple.com/3/device/x",
        "https://wns2-par02p.notify.windows.com/w/?token=x",
    ],
)
def test_allows_browser_push_hosts(endpoint: str) -> None:
    assert push_host_allowed(endpoint)


def test_interval_limits() -> None:
    client, _ = _client()
    assert client.put("/v1/push/subscription", json=_body(every_minutes=4)).status_code == 422
    assert client.put("/v1/push/subscription", json=_body(every_minutes=1441)).status_code == 422


def test_subscribe_read_and_turn_off() -> None:
    client, user = _client()
    res = client.put("/v1/push/subscription", json=_body(mode="every", every_minutes=30, quiet=False))
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["enabled"] is True and data["mode"] == "every"
    assert data["every_minutes"] == 30 and data["quiet"] is False

    assert client.get("/v1/push/subscription", params={"endpoint": ENDPOINT}).json()["enabled"] is True
    other = client.get("/v1/push/subscription", params={"endpoint": ENDPOINT + "x"}).json()
    assert other == {
        "enabled": False,
        "mode": "times",
        "times": ["18:00"],
        "every_minutes": 180,
        "quiet": True,
        "next_at": None,
    }

    # 남은 내 기기를 못 본다 · 못 끈다
    stranger, _ = _client()
    assert stranger.get("/v1/push/subscription", params={"endpoint": ENDPOINT}).json()["enabled"] is False
    assert stranger.delete("/v1/push/subscription", params={"endpoint": ENDPOINT}).status_code == 204
    assert _get(endpoint_id(ENDPOINT)) is not None

    owner, _ = _client(user)
    assert owner.delete("/v1/push/subscription", params={"endpoint": ENDPOINT}).status_code == 204
    assert _get(endpoint_id(ENDPOINT)) is None


def test_same_device_moves_to_new_account() -> None:
    first, first_user = _client()
    first.put("/v1/push/subscription", json=_body())
    second, second_user = _client()
    second.put("/v1/push/subscription", json=_body())

    with SessionLocal() as session:
        rows = session.scalars(select(PushSubscriptionModel)).all()
    assert [row.user_id for row in rows] == [second_user]
    again, _ = _client(first_user)
    assert again.get("/v1/push/subscription", params={"endpoint": ENDPOINT}).json()["enabled"] is False


def test_next_turn_resets_only_when_interval_changes() -> None:
    client, _ = _client()
    before = datetime.now(timezone.utc)
    client.put("/v1/push/subscription", json=_body(mode="every", every_minutes=60))
    first = _utc(_get(endpoint_id(ENDPOINT)).next_at)
    assert timedelta(minutes=59) < first - before < timedelta(minutes=61)

    client.put("/v1/push/subscription", json=_body(mode="every", every_minutes=60, quiet=False))
    assert _utc(_get(endpoint_id(ENDPOINT)).next_at) == first

    client.put("/v1/push/subscription", json=_body(mode="every", every_minutes=30))
    second = _utc(_get(endpoint_id(ENDPOINT)).next_at)
    assert second < first
    assert timedelta(minutes=29) < second - before < timedelta(minutes=31)


def test_starts_at_six_pm_and_keeps_chosen_times() -> None:
    client, _ = _client()
    res = client.put("/v1/push/subscription", json=_body())
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["mode"] == "times" and data["times"] == ["18:00"]
    # 다음 차례는 그 기기(KST) 시각으로 오후 6시 — 09:00 UTC
    first = _utc(_get(endpoint_id(ENDPOINT)).next_at)
    assert (first.hour, first.minute) == (9, 0)
    assert timedelta(0) < first - datetime.now(timezone.utc) <= timedelta(days=1)

    # 시각은 겹침 없이 이른 순으로 남는다
    res = client.put("/v1/push/subscription", json=_body(times=["21:00", "08:30", "21:00"]))
    assert res.json()["times"] == ["08:30", "21:00"]
    assert _get(endpoint_id(ENDPOINT)).times == "08:30,21:00"

    # 같은 시각이면 다음 차례를 그대로 둔다
    moved = _utc(_get(endpoint_id(ENDPOINT)).next_at)
    client.put("/v1/push/subscription", json=_body(times=["08:30", "21:00"], quiet=False))
    assert _utc(_get(endpoint_id(ENDPOINT)).next_at) == moved


@pytest.mark.parametrize(
    "times",
    [[], ["24:00"], ["9:00"], ["08:60"], ["noon"], ["01:00", "02:00", "03:00", "04:00", "05:00"]],
)
def test_time_limits(times: list[str]) -> None:
    client, _ = _client()
    assert client.put("/v1/push/subscription", json=_body(times=times)).status_code == 422


def test_next_time_at_picks_next_listed_time() -> None:
    def kst(day: int, hour: int, minute: int = 0) -> datetime:
        return datetime(2026, 12, day, hour, minute, tzinfo=timezone.utc) - timedelta(minutes=KST)

    times = ["08:30", "18:00"]
    assert next_time_at(kst(28, 7), times, KST) == kst(28, 8, 30)
    assert next_time_at(kst(28, 12), times, KST) == kst(28, 18)
    # 그 시각 바로 그때면 다음 시각으로
    assert next_time_at(kst(28, 18), times, KST) == kst(29, 8, 30)
    assert next_time_at(kst(28, 23), ["18:00"], KST) == kst(29, 18)


def test_times_mode_sends_at_night_and_moves_to_next_time() -> None:
    # 2026-12-29 00:30 KST, 고른 시각은 00:30 · 18:00 — 밤에는 쉬기를 켜 둬도 고른 시각이면 보낸다
    midnight = datetime(2026, 12, 28, 15, 30, tzinfo=timezone.utc)
    row_id = _row("times-user", next_at=midnight, quiet=True, mode="times", times="00:30,18:00")
    sent = Sent()
    assert run_tick(midnight, send=sent, count_due=lambda _s, _u: 2) == 1
    # 다음은 그날 오후 6시 KST = 09:00 UTC
    assert _utc(_get(row_id).next_at) == datetime(2026, 12, 29, 9, 0, tzinfo=timezone.utc)


def test_account_deletion_removes_devices() -> None:
    row_id = _row("gone-user", next_at=NOON)
    with SessionLocal() as session:
        delete_account_data(session, "gone-user")
        session.commit()
    assert _get(row_id) is None


# ---------- 보내는 차례 ----------


class Sent:
    def __init__(self, error: Exception | None = None) -> None:
        self.calls: list[tuple[str, dict]] = []
        self.error = error

    def __call__(self, row: PushSubscriptionModel, payload: dict) -> None:
        self.calls.append((row.user_id, payload))
        if self.error is not None:
            raise self.error


def test_sends_when_cards_are_due_and_moves_next_turn() -> None:
    row_id = _row("due-user", next_at=NOON - timedelta(minutes=1), every=60)
    sent = Sent()
    assert run_tick(NOON, send=sent, count_due=lambda _s, _u: 3) == 1
    assert len(sent.calls) == 1
    user, payload = sent.calls[0]
    assert user == "due-user"
    assert "3개" in payload["body"] and payload["url"] == "/review"
    assert _utc(_get(row_id).next_at) == NOON + timedelta(minutes=60)


def test_no_cards_no_push_but_next_turn_moves() -> None:
    row_id = _row("idle-user", next_at=NOON, every=30)
    sent = Sent()
    assert run_tick(NOON, send=sent, count_due=lambda _s, _u: 0) == 0
    assert sent.calls == []
    assert _utc(_get(row_id).next_at) == NOON + timedelta(minutes=30)


def test_not_yet_due_is_left_alone() -> None:
    later = NOON + timedelta(minutes=5)
    row_id = _row("later-user", next_at=later)
    sent = Sent()
    assert run_tick(NOON, send=sent, count_due=lambda _s, _u: 5) == 0
    assert _utc(_get(row_id).next_at) == later


def test_same_turn_is_sent_once() -> None:
    _row("once-user", next_at=NOON)
    sent = Sent()
    run_tick(NOON, send=sent, count_due=lambda _s, _u: 2)
    run_tick(NOON, send=sent, count_due=lambda _s, _u: 2)
    assert len(sent.calls) == 1


def test_claim_fails_when_someone_else_moved_it() -> None:
    row_id = _row("race-user", next_at=NOON)
    with SessionLocal() as session:
        stale = NOON - timedelta(minutes=1)
        assert reminders._claim(session, row_id, stale, NOON + timedelta(hours=1)) is False
        assert reminders._claim(session, row_id, _get(row_id).next_at, NOON + timedelta(hours=1)) is True


def test_quiet_hours_wait_until_morning() -> None:
    # 2026-12-29 00:30 KST
    midnight = datetime(2026, 12, 28, 15, 30, tzinfo=timezone.utc)
    quiet_id = _row("night-user", next_at=midnight, quiet=True)
    loud_id = _row("owl-user", next_at=midnight, quiet=False, every=60)
    sent = Sent()
    run_tick(midnight, send=sent, count_due=lambda _s, _u: 4)
    assert [user for user, _ in sent.calls] == ["owl-user"]
    # 아침 8시 KST = 23:00 UTC
    assert _utc(_get(quiet_id).next_at) == datetime(2026, 12, 28, 23, 0, tzinfo=timezone.utc)
    assert _utc(_get(loud_id).next_at) == midnight + timedelta(minutes=60)


def test_quiet_hours_edges() -> None:
    def kst(hour: int, minute: int = 0) -> datetime:
        return datetime(2026, 12, 28, hour, minute, tzinfo=timezone.utc) - timedelta(minutes=KST)

    assert not in_quiet(kst(22, 59), KST)
    assert in_quiet(kst(23, 0), KST)
    assert in_quiet(kst(7, 59), KST)
    assert not in_quiet(kst(8, 0), KST)
    # 밤 11시 반이면 다음 날 아침, 새벽 3시면 그날 아침
    assert quiet_end(kst(23, 30), KST) == kst(8) + timedelta(days=1)
    assert quiet_end(kst(3), KST) == kst(8)
    # 다른 시간대(UTC-5)도 그 기기 시각으로 센다
    assert in_quiet(datetime(2026, 12, 28, 4, 0, tzinfo=timezone.utc), -300)


def test_gone_device_is_removed() -> None:
    row_id = _row("gone-device", next_at=NOON)
    run_tick(NOON, send=Sent(PushGone("410")), count_due=lambda _s, _u: 1)
    assert _get(row_id) is None


def test_failures_count_up_then_remove() -> None:
    row_id = _row("flaky-user", next_at=NOON)
    run_tick(NOON, send=Sent(PushFailed("500")), count_due=lambda _s, _u: 1)
    assert _get(row_id).failures == 1

    last_id = _row("dead-user", next_at=NOON, failures=FAILURE_LIMIT - 1)
    run_tick(NOON, send=Sent(PushFailed("500")), count_due=lambda _s, _u: 1)
    assert _get(last_id) is None


def test_success_clears_failures() -> None:
    row_id = _row("back-user", next_at=NOON, failures=3)
    run_tick(NOON, send=Sent(), count_due=lambda _s, _u: 1)
    assert _get(row_id).failures == 0


def test_due_total_without_cards_is_zero() -> None:
    with SessionLocal() as session:
        assert reminders.due_total(session, f"nobody-{uuid.uuid4().hex[:6]}") == 0


# ---------- 실제 암호화 · 서명 ----------


class FakeResponse:
    def __init__(self, status_code: int) -> None:
        self.status_code = status_code
        self.reason = "fake"
        self.text = ""
        self.content = b""
        self.headers: dict[str, str] = {}


def _subscription() -> PushSubscriptionModel:
    keys = _browser_keys()
    return PushSubscriptionModel(endpoint=ENDPOINT, p256dh=keys["p256dh"], auth=keys["auth"])


def test_send_encrypts_and_signs(monkeypatch: pytest.MonkeyPatch) -> None:
    posted: list[dict] = []

    def fake_post(url: str, **kwargs):
        posted.append({"url": url, **kwargs})
        return FakeResponse(201)

    monkeypatch.setattr(requests, "post", fake_post)
    send_web_push(_subscription(), reminders.message(2))
    assert len(posted) == 1
    call = posted[0]
    assert call["url"] == ENDPOINT
    headers = {key.lower(): value for key, value in call["headers"].items()}
    assert headers["ttl"] == str(reminders.PUSH_TTL_SECONDS)
    assert headers["content-encoding"] == "aes128gcm"
    assert headers["authorization"].startswith("vapid t=")
    assert get_settings().vapid_public_key in headers["authorization"]
    # 암호화돼서 글자가 그대로 보이면 안 된다
    assert "복습".encode() not in call["data"]


@pytest.mark.parametrize("code, error", [(410, PushGone), (404, PushGone), (500, PushFailed), (429, PushFailed)])
def test_send_errors(monkeypatch: pytest.MonkeyPatch, code: int, error: type[Exception]) -> None:
    monkeypatch.setattr(requests, "post", lambda url, **kwargs: FakeResponse(code))
    with pytest.raises(error):
        send_web_push(_subscription(), reminders.message(1))


def test_send_network_error(monkeypatch: pytest.MonkeyPatch) -> None:
    def broken(url: str, **kwargs):
        raise requests.ConnectionError("down")

    monkeypatch.setattr(requests, "post", broken)
    with pytest.raises(PushFailed):
        send_web_push(_subscription(), reminders.message(1))
