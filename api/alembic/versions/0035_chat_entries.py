"""채팅 기록 — 맥 읽기 기록(desktop_reads)을 맥 · 휴대폰이 같이 보는 채팅 기록으로

Revision ID: 0035_chat_entries
Revises: 0034_ticket_wallet
Create Date: 2026-12-28

- 표 이름을 chat_entries로 바꾼다(색인 · 기본 키 이름도 같이). 있던 줄은 그대로 read 종류가 된다.
- 한 줄의 종류(kind: read · ask · word)와 AI 문답 칸(question · quote · prompt), 그 줄에서
  단어장에 넣은 단어(added)를 더한다(app/chat/entries.py).
- 되돌리면 AI 문답 · 단어 알림 줄은 지우고(예전 표에 담을 곳이 없다) 더한 칸을 뺀 뒤 이름을 되돌린다.
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0035_chat_entries"
down_revision = "0034_ticket_wallet"
branch_labels = None
depends_on = None

JSON_LIST = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")


def _rename_primary_key(table: str, old: str, new: str) -> None:
    # Postgres는 기본 키 이름(표이름_pkey)을 표 이름과 같이 바꾸지 않는다. SQLite는 이름이 없다.
    if op.get_bind().dialect.name == "postgresql":
        op.execute(f"ALTER TABLE {table} RENAME CONSTRAINT {old} TO {new}")


def upgrade() -> None:
    op.drop_index("ix_desktop_reads_user_created", table_name="desktop_reads")
    op.rename_table("desktop_reads", "chat_entries")
    _rename_primary_key("chat_entries", "desktop_reads_pkey", "chat_entries_pkey")
    op.create_index("ix_chat_entries_user_created", "chat_entries", ["user_id", "created_at"])
    op.add_column(
        "chat_entries",
        sa.Column("kind", sa.String(length=8), server_default="read", nullable=False),
    )
    op.add_column("chat_entries", sa.Column("question", sa.Text(), nullable=True))
    op.add_column("chat_entries", sa.Column("quote", sa.Text(), nullable=True))
    op.add_column("chat_entries", sa.Column("prompt", sa.Text(), nullable=True))
    op.add_column("chat_entries", sa.Column("added", JSON_LIST, nullable=True))


def downgrade() -> None:
    op.execute("DELETE FROM chat_entries WHERE kind <> 'read'")
    op.drop_column("chat_entries", "added")
    op.drop_column("chat_entries", "prompt")
    op.drop_column("chat_entries", "quote")
    op.drop_column("chat_entries", "question")
    op.drop_column("chat_entries", "kind")
    op.drop_index("ix_chat_entries_user_created", table_name="chat_entries")
    _rename_primary_key("chat_entries", "chat_entries_pkey", "desktop_reads_pkey")
    op.rename_table("chat_entries", "desktop_reads")
    op.create_index("ix_desktop_reads_user_created", "desktop_reads", ["user_id", "created_at"])
