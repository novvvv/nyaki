"""오늘 할 일 보상 — 실제로 넣은 티켓 수를 남긴다

Revision ID: 0037_quest_reward_amount
Revises: 0036_push_subscriptions
Create Date: 2026-12-28

- quest_states에 amount(정수, 비어도 됨)를 더한다. daily_reward 줄에만 쓴다 —
  그날 실제로 넣은 장수(가득 차 있었으면 0).
- 받는 효과를 계정에 한 번만 보여 주려고 쓴다(POST /v1/progress/reward-seen).
  올리기 전에 받은 보상은 amount가 비어 있어 효과를 다시 띄우지 않는다.
- 되돌리면 칸을 지운다. 그날 효과가 한 번 더 나올 수 있는 것 말고는 잃는 것이 없다.
"""

from alembic import op
import sqlalchemy as sa


revision = "0037_quest_reward_amount"
down_revision = "0036_push_subscriptions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("quest_states", sa.Column("amount", sa.Integer(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("quest_states") as batch:
        batch.drop_column("amount")
