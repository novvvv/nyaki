"""카드 사진을 붙인 시각

Revision ID: 0032_word_photo_attached_at
Revises: 0031_desktop_reads
Create Date: 2026-12-24

사진을 무료(100장)에도 열면서, 하루에 붙이는 장수를 세려고 붙인 시각을 남긴다
(app/core/photos.py의 DAILY_PHOTO_LIMIT). 예전에 붙인 사진은 비어 있다.
"""

from alembic import op
import sqlalchemy as sa


revision = "0032_word_photo_attached_at"
down_revision = "0031_desktop_reads"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("words", sa.Column("photo_attached_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("words", "photo_attached_at")
