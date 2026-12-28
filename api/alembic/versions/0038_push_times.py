"""휴대폰 복습 알림 — 정한 시각에 알리기

Revision ID: 0038_push_times
Revises: 0037_quest_reward_amount
Create Date: 2026-12-28

- push_subscriptions에 mode("times" | "every", 처음 값 times)와 times("HH:MM"을 쉼표로, 처음 값
  "18:00")를 더한다. 정한 시각이면 그 기기 시각으로 매일 그 시각들에, 간격이면 지금처럼 every_minutes마다.
- 이미 켜 둔 기기도 정한 시각(오후 6시)으로 바뀐다 — 다음 차례를 그 기기 시각의 다음 오후 6시로 맞춘다.
  간격으로 돌아가려면 설정에서 '간격마다'를 고르면 된다(적어 둔 every_minutes는 그대로 남는다).
- 되돌리면 두 칸을 지운다. 정한 시각 대신 간격으로 알리는 것 말고는 잃는 것이 없다.
"""

from datetime import datetime, timedelta, timezone

from alembic import op
import sqlalchemy as sa


revision = "0038_push_times"
down_revision = "0037_quest_reward_amount"
branch_labels = None
depends_on = None


def _next_six_pm(now: datetime, tz_offset: int) -> datetime:
    offset = timedelta(minutes=tz_offset)
    local = now + offset
    at = local.replace(hour=18, minute=0, second=0, microsecond=0)
    if at <= local:
        at += timedelta(days=1)
    return at - offset


def upgrade() -> None:
    op.add_column(
        "push_subscriptions",
        sa.Column("mode", sa.String(length=8), nullable=False, server_default="times"),
    )
    op.add_column(
        "push_subscriptions",
        sa.Column("times", sa.String(length=40), nullable=False, server_default="18:00"),
    )
    conn = op.get_bind()
    now = datetime.now(timezone.utc)
    rows = conn.execute(sa.text("SELECT id, tz_offset FROM push_subscriptions")).fetchall()
    for row_id, tz_offset in rows:
        conn.execute(
            sa.text("UPDATE push_subscriptions SET next_at = :next_at WHERE id = :id"),
            {"next_at": _next_six_pm(now, tz_offset), "id": row_id},
        )


def downgrade() -> None:
    with op.batch_alter_table("push_subscriptions") as batch:
        batch.drop_column("times")
        batch.drop_column("mode")
