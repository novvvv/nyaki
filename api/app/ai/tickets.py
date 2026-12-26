"""AI 티켓 — 누가 쓸 수 있고, 이번 달 몇 장 남았고, 언제 다시 차는지.

- Pro(지금은 PREMIUM_UIDS)만 쓴다. 한 달에 ai_monthly_tickets장(기본 300).
- 한 달은 처음 쓴 날부터 센다. 1월 31일에 시작했으면 2월 28일, 3월 31일 …에 다시 찬다.
- 끝까지 받은 답만 한 장. 거절 · 오류는 장수는 그대로 두고 토큰만 남긴다.
"""

from __future__ import annotations

import calendar
from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from ..core.config import get_settings
from ..models import AiUsageModel


@dataclass(frozen=True)
class Tickets:
    limit: int
    used: int
    # 다음에 티켓이 다시 차는 때. 아직 한 번도 안 썼으면 None(첫 질문부터 한 달).
    resets_at: datetime | None

    @property
    def left(self) -> int:
        return max(self.limit - self.used, 0)


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime) -> datetime:
    # SQLite는 시간대를 버린다 — 저장한 값은 모두 UTC다.
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def has_ai_chat(user_id: str) -> bool:
    """AI 채팅을 쓸 수 있는 계정인가.

    결제를 붙이면 여기만 바꾼다(PREMIUM_UIDS 대신 결제 상태).
    """
    return user_id in get_settings().premium_uid_list


def monthly_limit(user_id: str) -> int:
    return get_settings().ai_monthly_tickets if has_ai_chat(user_id) else 0


def add_months(start: datetime, months: int) -> datetime:
    """같은 날짜로 몇 달 뒤. 그달에 그날이 없으면 그달 마지막 날."""
    total = start.month - 1 + months
    year, month = start.year + total // 12, total % 12 + 1
    day = min(start.day, calendar.monthrange(year, month)[1])
    return start.replace(year=year, month=month, day=day)


def current_period(started_at: datetime, now: datetime) -> tuple[datetime, datetime]:
    """started_at부터 한 달씩 잘랐을 때 now가 들어 있는 [시작, 끝)."""
    started_at = _aware(started_at)
    months = max((now.year - started_at.year) * 12 + (now.month - started_at.month), 0)
    while months > 0 and add_months(started_at, months) > now:
        months -= 1
    return add_months(started_at, months), add_months(started_at, months + 1)


def _roll(row: AiUsageModel, now: datetime) -> datetime:
    """달이 넘어갔으면 이번 달로 옮기고 장수 · 토큰을 0으로. 다음에 다시 차는 때를 돌려준다."""
    start, end = current_period(row.started_at, now)
    if _aware(row.period_start) < start:
        row.period_start = start
        row.used = 0
        row.input_tokens = 0
        row.output_tokens = 0
    return end


def peek(session: Session, user_id: str, now: datetime) -> Tickets:
    """지금 남은 티켓. 아무것도 바꾸지 않는다."""
    limit = monthly_limit(user_id)
    row = session.get(AiUsageModel, user_id)
    if row is None:
        return Tickets(limit=limit, used=0, resets_at=None)
    start, end = current_period(row.started_at, now)
    used = row.used if _aware(row.period_start) >= start else 0
    return Tickets(limit=limit, used=used, resets_at=end)


def record(
    session: Session,
    user_id: str,
    now: datetime,
    *,
    counted: bool,
    input_tokens: int,
    output_tokens: int,
) -> Tickets:
    """답 하나를 남긴다. counted면 티켓 한 장. 커밋까지 한다."""
    row = session.get(AiUsageModel, user_id)
    if row is None:
        row = AiUsageModel(
            user_id=user_id,
            started_at=now,
            period_start=now,
            used=0,
            input_tokens=0,
            output_tokens=0,
            updated_at=now,
        )
        session.add(row)
    end = _roll(row, now)
    if counted:
        row.used += 1
    row.input_tokens += input_tokens
    row.output_tokens += output_tokens
    row.updated_at = now
    session.commit()
    return Tickets(limit=monthly_limit(user_id), used=row.used, resets_at=end)
