"""휴대폰 복습 알림 — 알림 받을 기기(웹 푸시 구독)

Revision ID: 0036_push_subscriptions
Revises: 0035_chat_entries
Create Date: 2026-12-28

- 기기(브라우저) 하나가 한 줄. id는 푸시 주소의 sha256이다(app/models/push_subscription.py).
- 서버가 1분마다 next_at이 지난 줄을 찾아 복습할 카드가 있으면 알린다(app/push/reminders.py).
- 되돌리면 표를 지운다 — 켜 둔 기기는 휴대폰에서 다시 켜야 한다.
"""

from alembic import op
import sqlalchemy as sa


revision = "0036_push_subscriptions"
down_revision = "0035_chat_entries"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "push_subscriptions",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("user_id", sa.String(length=128), nullable=False),
        sa.Column("endpoint", sa.Text(), nullable=False),
        sa.Column("p256dh", sa.String(length=200), nullable=False),
        sa.Column("auth", sa.String(length=100), nullable=False),
        sa.Column("every_minutes", sa.Integer(), server_default="180", nullable=False),
        sa.Column("quiet", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("tz_offset", sa.Integer(), server_default="540", nullable=False),
        sa.Column("next_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("failures", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_push_subscriptions_user_id", "push_subscriptions", ["user_id"])
    op.create_index("ix_push_subscriptions_next_at", "push_subscriptions", ["next_at"])


def downgrade() -> None:
    op.drop_index("ix_push_subscriptions_next_at", table_name="push_subscriptions")
    op.drop_index("ix_push_subscriptions_user_id", table_name="push_subscriptions")
    op.drop_table("push_subscriptions")
