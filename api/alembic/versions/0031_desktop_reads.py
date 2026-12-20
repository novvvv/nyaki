"""맥 냐키 앱 채팅 기록

Revision ID: 0031_desktop_reads
Revises: 0030_desktop_login_codes
Create Date: 2026-12-20

로그인한 사람이 맥 앱에서 화면을 읽을 때마다 한 줄 — 읽은 글자 · 번역과 고른 화면
사진의 R2 키. 사람마다 최근 몇 줄 · 사진 몇 장만 남긴다(app/desktop/reads.py).
"""

from alembic import op
import sqlalchemy as sa


revision = "0031_desktop_reads"
down_revision = "0030_desktop_login_codes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "desktop_reads",
        sa.Column("id", sa.String(length=80), nullable=False),
        sa.Column("user_id", sa.String(length=128), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("translation", sa.Text(), nullable=True),
        sa.Column("source_lang", sa.String(length=16), nullable=True),
        sa.Column("photo_key", sa.String(length=300), nullable=True),
        sa.Column("photo_removed", sa.Boolean(), server_default="false", nullable=False),
        sa.PrimaryKeyConstraint("id", "user_id"),
    )
    op.create_index("ix_desktop_reads_user_created", "desktop_reads", ["user_id", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_desktop_reads_user_created", table_name="desktop_reads")
    op.drop_table("desktop_reads")
