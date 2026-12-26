"""냐키 AI 채팅 티켓

Revision ID: 0033_ai_usage
Revises: 0032_word_photo_attached_at
Create Date: 2026-12-26

Pro가 한 달에 쓴 AI 티켓 장수와 토큰 수 — 사람마다 한 줄(app/models/ai.py).
대화 내용은 저장하지 않는다.
"""

from alembic import op
import sqlalchemy as sa


revision = "0033_ai_usage"
down_revision = "0032_word_photo_attached_at"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ai_usage",
        sa.Column("user_id", sa.String(length=128), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("period_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used", sa.Integer(), server_default="0", nullable=False),
        sa.Column("input_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("output_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("user_id"),
    )


def downgrade() -> None:
    op.drop_table("ai_usage")
