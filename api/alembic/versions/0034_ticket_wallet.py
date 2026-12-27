"""AI 티켓 지갑 — 남은 장수 · 요금제, 츄르 · 열빙어 삭제

Revision ID: 0034_ticket_wallet
Revises: 0033_ai_usage
Create Date: 2026-12-27

- ai_usage에 balance(남은 티켓) · plan(지갑을 맞춘 때의 요금제)을 더한다(app/ai/tickets.py).
  지금까지 AI는 Pro만 썼으므로 있는 줄은 모두 pro이고, 남은 장수는 예전 규칙대로
  300 - 이번 달 쓴 장수로 채운다.
- 재화는 티켓 하나로 간다. user_progress의 churu_balance · capelin_balance를 지운다.
  되돌리면 두 칸은 0으로 다시 생긴다(잔액은 돌아오지 않는다).
"""

from alembic import op
import sqlalchemy as sa


revision = "0034_ticket_wallet"
down_revision = "0033_ai_usage"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "ai_usage",
        sa.Column("balance", sa.Integer(), server_default="0", nullable=False),
    )
    op.add_column(
        "ai_usage",
        sa.Column("plan", sa.String(length=16), server_default="free", nullable=False),
    )
    op.execute(
        "UPDATE ai_usage SET plan = 'pro', "
        "balance = CASE WHEN used < 300 THEN 300 - used ELSE 0 END"
    )
    op.drop_column("user_progress", "churu_balance")
    op.drop_column("user_progress", "capelin_balance")


def downgrade() -> None:
    op.add_column(
        "user_progress",
        sa.Column("capelin_balance", sa.Integer(), server_default="0", nullable=False),
    )
    op.add_column(
        "user_progress",
        sa.Column("churu_balance", sa.Integer(), server_default="0", nullable=False),
    )
    op.drop_column("ai_usage", "plan")
    op.drop_column("ai_usage", "balance")
