"""맥 냐키 앱 로그인 — 일회용 코드

Revision ID: 0030_desktop_login_codes
Revises: 0029_word_photo
Create Date: 2026-12-20

웹에서 로그인한 사람이 맥 앱으로 로그인을 넘길 때 쓰는 일회용 코드. 코드는 SHA-256만
저장하고, 2분 안에 한 번 쓰면 행을 지운다. 앱이 만든 verifier의 SHA-256(challenge)을
같이 둬서, 바꿀 때 verifier가 맞아야 한다.
"""

from alembic import op
import sqlalchemy as sa


revision = "0030_desktop_login_codes"
down_revision = "0029_word_photo"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "desktop_login_codes",
        sa.Column("code_hash", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.String(length=128), nullable=False),
        sa.Column("challenge", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("code_hash"),
    )
    op.create_index("ix_desktop_login_codes_user_id", "desktop_login_codes", ["user_id"])
    op.create_index("ix_desktop_login_codes_expires_at", "desktop_login_codes", ["expires_at"])


def downgrade() -> None:
    op.drop_index("ix_desktop_login_codes_expires_at", table_name="desktop_login_codes")
    op.drop_index("ix_desktop_login_codes_user_id", table_name="desktop_login_codes")
    op.drop_table("desktop_login_codes")
