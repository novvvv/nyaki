"""휴대폰 복습 알림 API — /v1/push. 휴대폰 냐키(nyaki.kr/app) 설정의 '복습 알림'이 쓴다.

- GET /key — 알림을 켤 수 있는 서버인지와 VAPID 공개 키
- GET /subscription?endpoint= — 이 기기가 지금 내 계정으로 알림을 받는지와 알리는 때(정한 시각 · 간격) ·
  밤에는 쉬기
- PUT /subscription — 켜기 · 알리는 때 바꾸기(같은 기기면 같은 줄을 고친다)
- DELETE /subscription?endpoint= — 끄기
보내는 일은 reminders.py가 한다.
"""

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from ..core.auth import get_current_user_id
from ..core.config import get_settings
from ..core.database import get_session
from ..models import PushSubscriptionModel
from .reminders import (
    DEFAULT_TIMES,
    MAX_TIMES,
    clean_times,
    endpoint_id,
    next_turn,
    push_host_allowed,
    split_times,
)

router = APIRouter(prefix="/v1/push", tags=["push"])

DEFAULT_EVERY = 180
MAX_ENDPOINT = 1000


class KeyResponse(BaseModel):
    enabled: bool
    public_key: str


class PushKeys(BaseModel):
    p256dh: str = Field(min_length=1, max_length=200)
    auth: str = Field(min_length=1, max_length=100)


class SubscriptionRequest(BaseModel):
    endpoint: str = Field(min_length=1, max_length=MAX_ENDPOINT)
    keys: PushKeys
    # 정한 시각(매일 그 시각들 — 처음엔 오후 6시) 또는 간격마다
    mode: Literal["times", "every"] = "times"
    # 그 기기 시각으로 "HH:MM", 1~4개(맥 냐키와 같다)
    times: list[str] = Field(default_factory=lambda: list(DEFAULT_TIMES), min_length=1, max_length=MAX_TIMES)
    # 맥 냐키와 같은 범위 — 5분~하루
    every_minutes: int = Field(default=DEFAULT_EVERY, ge=5, le=1440)
    quiet: bool = True
    # 동쪽으로 몇 분(KST 540) — 정한 시각 · 밤에는 쉬기를 그 기기 시각으로 센다
    tz_offset: int = Field(default=540, ge=-840, le=840)

    @field_validator("times")
    @classmethod
    def _times(cls, value: list[str]) -> list[str]:
        return clean_times(value)


class SubscriptionResponse(BaseModel):
    enabled: bool
    mode: Literal["times", "every"]
    times: list[str]
    every_minutes: int
    quiet: bool
    next_at: datetime | None


def _response(row: PushSubscriptionModel | None) -> SubscriptionResponse:
    if row is None:
        return SubscriptionResponse(
            enabled=False,
            mode="times",
            times=list(DEFAULT_TIMES),
            every_minutes=DEFAULT_EVERY,
            quiet=True,
            next_at=None,
        )
    next_at = row.next_at.replace(tzinfo=timezone.utc) if row.next_at.tzinfo is None else row.next_at
    return SubscriptionResponse(
        enabled=True,
        mode="every" if row.mode == "every" else "times",
        times=split_times(row.times),
        every_minutes=row.every_minutes,
        quiet=row.quiet,
        next_at=next_at,
    )


@router.get("/key", response_model=KeyResponse)
def push_key() -> KeyResponse:
    settings = get_settings()
    enabled = settings.push_configured
    return KeyResponse(enabled=enabled, public_key=settings.vapid_public_key if enabled else "")


@router.get("/subscription", response_model=SubscriptionResponse)
def get_subscription(
    endpoint: str = Query(min_length=1, max_length=MAX_ENDPOINT),
    user_id: str = Depends(get_current_user_id),
    session: Session = Depends(get_session),
) -> SubscriptionResponse:
    row = session.get(PushSubscriptionModel, endpoint_id(endpoint))
    return _response(row if row is not None and row.user_id == user_id else None)


@router.put("/subscription", response_model=SubscriptionResponse)
def save_subscription(
    body: SubscriptionRequest,
    user_id: str = Depends(get_current_user_id),
    session: Session = Depends(get_session),
) -> SubscriptionResponse:
    if not get_settings().push_configured:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "알림을 보낼 준비가 안 된 서버예요.")
    if not push_host_allowed(body.endpoint):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "알림 주소가 올바르지 않아요.")

    now = datetime.now(timezone.utc)
    times = ",".join(body.times)
    row = session.get(PushSubscriptionModel, endpoint_id(body.endpoint))
    if row is None:
        row = PushSubscriptionModel(
            id=endpoint_id(body.endpoint),
            user_id=user_id,
            endpoint=body.endpoint,
            p256dh=body.keys.p256dh,
            auth=body.keys.auth,
            mode=body.mode,
            times=times,
            every_minutes=body.every_minutes,
            quiet=body.quiet,
            tz_offset=body.tz_offset,
            next_at=now,
            failures=0,
            created_at=now,
            updated_at=now,
        )
        row.next_at = next_turn(row, now)
        session.add(row)
    else:
        # 알리는 때(방식 · 시각 · 간격 · 시간대)가 바뀌거나 다른 계정이 이 기기를 가져가면 지금부터 다시 센다
        changed = (
            row.mode != body.mode
            or (body.mode == "times" and (row.times != times or row.tz_offset != body.tz_offset))
            or (body.mode == "every" and row.every_minutes != body.every_minutes)
            or row.user_id != user_id
        )
        row.user_id = user_id
        row.p256dh = body.keys.p256dh
        row.auth = body.keys.auth
        row.mode = body.mode
        row.times = times
        row.every_minutes = body.every_minutes
        row.quiet = body.quiet
        row.tz_offset = body.tz_offset
        row.failures = 0
        row.updated_at = now
        if changed:
            row.next_at = next_turn(row, now)
    session.commit()
    session.refresh(row)
    return _response(row)


@router.delete("/subscription", status_code=status.HTTP_204_NO_CONTENT)
def delete_subscription(
    endpoint: str = Query(min_length=1, max_length=MAX_ENDPOINT),
    user_id: str = Depends(get_current_user_id),
    session: Session = Depends(get_session),
) -> Response:
    row = session.get(PushSubscriptionModel, endpoint_id(endpoint))
    if row is not None and row.user_id == user_id:
        session.delete(row)
        session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
