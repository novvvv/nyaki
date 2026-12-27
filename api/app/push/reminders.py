"""복습 알림을 보내는 차례 — 서버가 1분마다 next_at이 지난 기기를 찾아 보낸다.

- 복습할 카드가 있을 때만 보낸다(없으면 조용히 다음 차례). 수는 웹 · 맥의 "복습할 카드"와 같은 셈.
- 밤에는 쉬기(quiet)를 켠 기기는 그 기기 시각으로 밤 11시~아침 8시에 보내지 않고 아침 8시로 미룬다.
  맥 냐키(desktop/review.js)와 같은 시간대다.
- 한 기기에 두 번 보내지 않도록, 보내기 전에 next_at을 "읽은 값 그대로일 때만" 다음 차례로 바꾼다.
- 푸시 서비스가 없는 주소(404 · 410)라고 하면 그 기기를 지운다. 다른 실패가 FAILURE_LIMIT번
  이어져도 지운다(기기에서 다시 켜면 된다).
"""

import asyncio
import hashlib
import json
import logging
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import urlsplit

from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from ..core.config import get_settings
from ..core.database import SessionLocal
from ..models import PushSubscriptionModel
from ..vocab.services import count_due_cards

logger = logging.getLogger(__name__)

QUIET_FROM = 23
QUIET_UNTIL = 8
FAILURE_LIMIT = 10
BATCH = 100
TICK_SECONDS = 60
# 알림이 늦게 닿으면 의미가 없다 — 4시간 안에 못 닿으면 푸시 서비스가 버린다
PUSH_TTL_SECONDS = 4 * 3600
PUSH_TIMEOUT_SECONDS = 10

# 브라우저가 주는 푸시 주소는 이 서비스들 중 하나다. 아무 주소로나 서버가 요청을 보내지 않게 막는다.
PUSH_HOSTS = {
    "fcm.googleapis.com",
    "android.googleapis.com",
    "updates.push.services.mozilla.com",
    "web.push.apple.com",
}
PUSH_HOST_SUFFIXES = (".push.apple.com", ".notify.windows.com")


class PushGone(Exception):
    """푸시 서비스가 이 주소는 이제 없다고 했다(404 · 410) — 기기를 지운다."""


class PushFailed(Exception):
    """잠깐의 실패일 수 있다 — 다음 차례에 다시 해 본다."""


def endpoint_id(endpoint: str) -> str:
    return hashlib.sha256(endpoint.encode()).hexdigest()


def push_host_allowed(endpoint: str) -> bool:
    try:
        parts = urlsplit(endpoint)
        port = parts.port
    except ValueError:
        return False
    host = (parts.hostname or "").lower()
    if parts.scheme != "https" or port is not None or parts.username or parts.password:
        return False
    return host in PUSH_HOSTS or host.endswith(PUSH_HOST_SUFFIXES)


def as_utc(value: datetime) -> datetime:
    # SQLite는 시간대를 버리고 돌려준다 — 저장할 때 늘 UTC였다
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def in_quiet(now: datetime, tz_offset: int) -> bool:
    hour = (as_utc(now) + timedelta(minutes=tz_offset)).hour
    return hour >= QUIET_FROM or hour < QUIET_UNTIL


def quiet_end(now: datetime, tz_offset: int) -> datetime:
    """그 기기 시각으로 다음 아침 8시(UTC로)."""
    offset = timedelta(minutes=tz_offset)
    local = as_utc(now) + offset
    morning = local.replace(hour=QUIET_UNTIL, minute=0, second=0, microsecond=0)
    if local >= morning:
        morning += timedelta(days=1)
    return morning - offset


def message(count: int) -> dict[str, str]:
    return {
        "title": "냐키",
        "body": f"복습할 단어 {count}개다냥! 지금 해 볼까냥?",
        "url": "/review",
        "tag": "nyaki-review",
    }


def send_web_push(subscription: PushSubscriptionModel, payload: dict[str, Any]) -> None:
    from pywebpush import WebPushException, webpush
    from requests import RequestException

    settings = get_settings()
    try:
        webpush(
            subscription_info={
                "endpoint": subscription.endpoint,
                "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth},
            },
            data=json.dumps(payload, ensure_ascii=False),
            vapid_private_key=settings.vapid_private_key,
            # webpush가 이 dict에 aud · exp를 써 넣는다 — 매번 새로 만든다
            vapid_claims={"sub": settings.vapid_subject},
            ttl=PUSH_TTL_SECONDS,
            timeout=PUSH_TIMEOUT_SECONDS,
        )
    except WebPushException as error:
        status = getattr(error.response, "status_code", None)
        if status in (404, 410):
            raise PushGone(str(status)) from error
        raise PushFailed(str(status)) from error
    except RequestException as error:
        raise PushFailed(type(error).__name__) from error


def due_total(session: Session, user_id: str) -> int:
    return sum(count_due_cards(session, user_id).values())


def _claim(session: Session, row_id: str, seen: datetime, next_at: datetime) -> bool:
    """처음 읽은 next_at(seen) 그대로일 때만 다음 차례로 바꾼다 — 바꾼 쪽만 보낸다."""
    result = session.execute(
        update(PushSubscriptionModel)
        .where(PushSubscriptionModel.id == row_id, PushSubscriptionModel.next_at == seen)
        .values(next_at=next_at)
        .execution_options(synchronize_session=False)
    )
    session.commit()
    return result.rowcount == 1


def run_tick(
    now: datetime | None = None,
    *,
    send: Callable[[PushSubscriptionModel, dict[str, Any]], None] = send_web_push,
    count_due: Callable[[Session, str], int] = due_total,
) -> int:
    """차례가 된 기기를 한 묶음 처리하고, 보낸 알림 수를 돌려준다."""
    now = as_utc(now or datetime.now(timezone.utc))
    sent = 0
    with SessionLocal() as session:
        rows = session.scalars(
            select(PushSubscriptionModel)
            .where(PushSubscriptionModel.next_at <= now)
            .order_by(PushSubscriptionModel.next_at)
            .limit(BATCH)
        ).all()
        # commit하면 줄을 다시 읽는다 — 처음 읽은 next_at을 따로 잡아 둬야 두 번 보내지 않는다
        seen = [(row, row.next_at) for row in rows]
        for row, seen_at in seen:
            if row.quiet and in_quiet(now, row.tz_offset):
                _claim(session, row.id, seen_at, quiet_end(now, row.tz_offset))
                continue
            if not _claim(session, row.id, seen_at, now + timedelta(minutes=row.every_minutes)):
                continue
            count = count_due(session, row.user_id)
            if count <= 0:
                continue
            try:
                send(row, message(count))
            except PushGone:
                session.execute(delete(PushSubscriptionModel).where(PushSubscriptionModel.id == row.id))
            except Exception as error:  # 잠깐의 실패 — 다음 차례에 다시
                logger.warning("복습 알림을 못 보냈다: %s", error)
                failures = row.failures + 1
                if failures >= FAILURE_LIMIT:
                    session.execute(delete(PushSubscriptionModel).where(PushSubscriptionModel.id == row.id))
                else:
                    session.execute(
                        update(PushSubscriptionModel)
                        .where(PushSubscriptionModel.id == row.id)
                        .values(failures=failures)
                    )
            else:
                sent += 1
                if row.failures:
                    session.execute(
                        update(PushSubscriptionModel)
                        .where(PushSubscriptionModel.id == row.id)
                        .values(failures=0)
                    )
            session.commit()
    return sent


async def reminder_loop() -> None:
    """서버가 켜져 있는 동안 1분마다 run_tick — app/main.py lifespan이 VAPID 키가 있을 때만 켠다."""
    while True:
        try:
            await asyncio.to_thread(run_tick)
        except Exception:
            logger.exception("복습 알림 차례를 못 돌렸다")
        await asyncio.sleep(TICK_SECONDS)
