"""AI 티켓 — 남은 장수, 매달 채움, 출석 · 오늘 할 일 보상.

| 플랜 | 매달        | 출석 | 오늘 할 일 다 하면 | 보유 상한 |
|------|-------------|------|--------------------|-----------|
| 무료 | (처음 10장) | 1    | 1                  | 30        |
| Pro  | 100         | 5    | 5                  | 300       |
| Max  | 200         | 10   | 10                 | 600       |

- 누구나 AI를 쓸 수 있다. 끝까지 받은 답 하나에 한 장. 거절 · 오류는 장수 그대로.
- 받는 건 보유 상한을 넘지 않는다. 가득 차면 0장(출석 기록 · 연속 일수는 남는다).
- 유료는 기준일(started_at)부터 한 달마다 매달 장수를 더한다(상한까지). 여러 달 만에
  오면 지난 달 수만큼 더한다 — 그래도 상한을 넘지 않는다.
- 플랜을 올리면 바로 새 플랜의 매달 장수를 더하고, 그때가 새 기준일이 된다.
- 플랜을 내려도 남은 티켓은 뺏지 않는다. 새 상한 아래로 내려갈 때까지 받지 못할 뿐이다.
- 지갑은 처음 쓰거나 받을 때 만든다. 그 전에는 받을 장수(무료는 선물 10장, 유료는
  매달 장수)를 보여 주기만 한다 — 조회가 DB를 쓰지 않게.
"""

from __future__ import annotations

import calendar
from dataclasses import dataclass, replace
from datetime import datetime, timezone
from typing import Literal

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..core.plans import RANK, Plan, plan_of
from ..models import AiUsageModel


@dataclass(frozen=True)
class PlanTickets:
    monthly: int
    attendance: int
    quests: int
    cap: int


PLAN_TICKETS: dict[str, PlanTickets] = {
    "free": PlanTickets(monthly=0, attendance=1, quests=1, cap=30),
    "pro": PlanTickets(monthly=100, attendance=5, quests=5, cap=300),
    "max": PlanTickets(monthly=200, attendance=10, quests=10, cap=600),
}

# 무료 지갑을 처음 만들 때 넣어 주는 장수 — 출석을 기다리지 않고 AI를 써 보게.
WELCOME_GIFT = 10


@dataclass(frozen=True)
class Tickets:
    plan: Plan
    # 지금 남은 장수
    left: int
    # 보유 상한
    limit: int
    # 매달 채우는 장수(무료는 0)
    monthly: int
    # 다음에 매달 장수가 들어오는 때. 무료는 None.
    resets_at: datetime | None


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime) -> datetime:
    # SQLite는 시간대를 버린다 — 저장한 값은 모두 UTC다.
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def add_months(start: datetime, months: int) -> datetime:
    """같은 날짜로 몇 달 뒤. 그달에 그날이 없으면 그달 마지막 날."""
    total = start.month - 1 + months
    year, month = start.year + total // 12, total % 12 + 1
    day = min(start.day, calendar.monthrange(year, month)[1])
    return start.replace(year=year, month=month, day=day)


def _period_index(started_at: datetime, at: datetime) -> int:
    """started_at부터 한 달씩 잘랐을 때 at이 몇 번째 달에 있나(0부터)."""
    started_at, at = _aware(started_at), _aware(at)
    months = max((at.year - started_at.year) * 12 + (at.month - started_at.month), 0)
    while months > 0 and add_months(started_at, months) > at:
        months -= 1
    return months


def current_period(started_at: datetime, now: datetime) -> tuple[datetime, datetime]:
    """started_at부터 한 달씩 잘랐을 때 now가 들어 있는 [시작, 끝)."""
    started_at = _aware(started_at)
    index = _period_index(started_at, now)
    return add_months(started_at, index), add_months(started_at, index + 1)


def _add(balance: int, amount: int, cap: int) -> int:
    """상한을 넘지 않게 더한다. 이미 상한 이상이면(플랜을 내린 뒤) 그대로."""
    if amount <= 0 or balance >= cap:
        return balance
    return min(cap, balance + amount)


@dataclass(frozen=True)
class _Wallet:
    balance: int
    plan: str
    started_at: datetime
    period_start: datetime
    used: int
    input_tokens: int
    output_tokens: int


def _fresh(plan: Plan, now: datetime) -> _Wallet:
    first = WELCOME_GIFT if plan == "free" else PLAN_TICKETS[plan].monthly
    return _Wallet(first, plan, now, now, 0, 0, 0)


def _of(row: AiUsageModel) -> _Wallet:
    return _Wallet(
        balance=row.balance,
        plan=row.plan or "free",
        started_at=_aware(row.started_at),
        period_start=_aware(row.period_start),
        used=row.used,
        input_tokens=row.input_tokens,
        output_tokens=row.output_tokens,
    )


def _settle(wallet: _Wallet, plan: Plan, now: datetime) -> tuple[_Wallet, datetime]:
    """플랜이 바뀌었거나 달이 넘어갔으면 반영한다. (맞춘 지갑, 다음 달이 시작하는 때)"""
    rule = PLAN_TICKETS[plan]
    if RANK[plan] > RANK.get(wallet.plan, 0):
        wallet = replace(
            wallet,
            balance=_add(wallet.balance, rule.monthly, rule.cap),
            started_at=now,
            period_start=now,
            used=0,
            input_tokens=0,
            output_tokens=0,
        )
    wallet = replace(wallet, plan=plan)

    start, end = current_period(wallet.started_at, now)
    if wallet.period_start < start:
        months = _period_index(wallet.started_at, start) - _period_index(
            wallet.started_at, wallet.period_start
        )
        wallet = replace(
            wallet,
            balance=_add(wallet.balance, rule.monthly * max(months, 1), rule.cap),
            period_start=start,
            used=0,
            input_tokens=0,
            output_tokens=0,
        )
    return wallet, end


def _tickets(wallet: _Wallet, end: datetime) -> Tickets:
    rule = PLAN_TICKETS[wallet.plan]
    return Tickets(
        plan=wallet.plan,  # type: ignore[arg-type]
        left=max(wallet.balance, 0),
        limit=rule.cap,
        monthly=rule.monthly,
        resets_at=end if rule.monthly else None,
    )


def peek(session: Session, user_id: str, now: datetime) -> Tickets:
    """지금 남은 티켓. 아무것도 쓰지 않는다."""
    row = session.get(AiUsageModel, user_id)
    plan = plan_of(user_id)
    wallet = _of(row) if row is not None else _fresh(plan, now)
    wallet, end = _settle(wallet, plan, now)
    return _tickets(wallet, end)


def _open(session: Session, user_id: str, now: datetime) -> tuple[AiUsageModel, _Wallet, datetime]:
    """쓰기 전에 지갑을 잠그고 맞춘다. 없으면 만든다. 커밋은 부른 쪽이 한다.

    잔액은 읽고 더해 쓰므로 같은 사람의 요청 두 개(출석과 AI 답)가 겹치면 한쪽이
    사라질 수 있다 — 그래서 행을 잠근다(Postgres FOR UPDATE. SQLite는 그냥 넘어간다).
    """
    plan = plan_of(user_id)
    row = session.get(AiUsageModel, user_id, with_for_update=True)
    if row is None:
        fresh = _fresh(plan, now)
        try:
            with session.begin_nested():
                row = AiUsageModel(
                    user_id=user_id,
                    balance=fresh.balance,
                    plan=fresh.plan,
                    started_at=now,
                    period_start=now,
                    used=0,
                    input_tokens=0,
                    output_tokens=0,
                    updated_at=now,
                )
                session.add(row)
        except IntegrityError:
            # 같은 순간 다른 요청이 먼저 만들었다 — 그 행을 잠가서 쓴다.
            row = session.get(AiUsageModel, user_id, with_for_update=True)
            assert row is not None
    wallet, end = _settle(_of(row), plan, now)
    return row, wallet, end


def _save(row: AiUsageModel, wallet: _Wallet, now: datetime) -> None:
    row.balance = wallet.balance
    row.plan = wallet.plan
    row.started_at = wallet.started_at
    row.period_start = wallet.period_start
    row.used = wallet.used
    row.input_tokens = wallet.input_tokens
    row.output_tokens = wallet.output_tokens
    row.updated_at = now


def grant(
    session: Session,
    user_id: str,
    kind: Literal["attendance", "quests"],
    now: datetime,
) -> tuple[int, Tickets]:
    """출석 · 오늘 할 일 보상을 넣는다. (실제로 넣은 장수, 넣은 뒤 지갑). 커밋은 부른 쪽이."""
    row, wallet, end = _open(session, user_id, now)
    rule = PLAN_TICKETS[wallet.plan]
    after = _add(wallet.balance, getattr(rule, kind), rule.cap)
    granted = after - wallet.balance
    wallet = replace(wallet, balance=after)
    _save(row, wallet, now)
    session.flush()
    return granted, _tickets(wallet, end)


def record(
    session: Session,
    user_id: str,
    now: datetime,
    *,
    counted: bool,
    input_tokens: int,
    output_tokens: int,
) -> Tickets:
    """답 하나를 남긴다. counted면 티켓 한 장을 쓴다. 커밋까지 한다."""
    row, wallet, end = _open(session, user_id, now)
    if counted and wallet.balance > 0:
        wallet = replace(wallet, balance=wallet.balance - 1, used=wallet.used + 1)
    wallet = replace(
        wallet,
        input_tokens=wallet.input_tokens + input_tokens,
        output_tokens=wallet.output_tokens + output_tokens,
    )
    _save(row, wallet, now)
    session.commit()
    return _tickets(wallet, end)
