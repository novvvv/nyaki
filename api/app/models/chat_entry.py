from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, Index, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from ..core.database import Base

# ==================== 📃 Note ======================= #
# 냐키 채팅 기록 — 맥 냐키와 휴대폰(nyaki.kr/app)이 같이 본다. 로그인한 사람만 남는다
# (맥에서 로그인하지 않았으면 그 맥에만 남는다).
#
# 한 줄의 종류(kind)
# - read : 화면 · 사진에서 읽은 글. text(읽은 글자) · translation · source_lang ·
#          photo_key(R2 키). 처음엔 맥 화면 읽기 기록(desktop_reads)이었다.
# - ask  : 냐키 AI 문답. question(입력한 질문) · quote(붙인 읽은 글, 짧게) ·
#          prompt(AI에 보낸 질문 전체 — 다음 질문에 앞 대화로 같이 보낸다) · text(답).
# - word : 캡처 없이 직접 넣은 단어 알림. added에 넣은 단어 하나.
# added — 그 줄에서 단어장에 넣은 단어들(read · word). [{book_id, book_title, word_id,
#         term, meaning, photo, at}] 최근 20개.
#
# - id는 앱이 정한다(같은 id로 다시 보내면 덮어쓴다 — 응답이 끊겨 재시도해도 한 줄).
# - created_at은 처음 만들 때 앱이 보낸 시각(맥 기록을 옮길 때 제자리에 놓이게), 없으면 지금.
# - 사람마다 최근 MAX_ENTRIES줄만 두고, 사진은 무료 최근 10장 · 유료 최근 100장만
#   남긴다(app/chat/entries.py). 사진을 뺀 줄은 photo_removed로 표시한다.
# 회원 탈퇴 시 지워지도록 account/services.py USER_TABLES에 들어 있다. 사진 파일은
# 탈퇴 때 u/{uid}/ 아래를 통째로 지우면서 같이 지워진다.
# ==================================================== #

# words.tags와 같은 방식 — 운영(Postgres)은 JSONB, 테스트(SQLite)는 JSON.
_JSON_LIST = JSON().with_variant(JSONB, "postgresql")


class ChatEntryModel(Base):
    __tablename__ = "chat_entries"
    __table_args__ = (Index("ix_chat_entries_user_created", "user_id", "created_at"),)

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    kind: Mapped[str] = mapped_column(String(8), default="read", server_default="read")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    text: Mapped[str] = mapped_column(Text)
    translation: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_lang: Mapped[str | None] = mapped_column(String(16), nullable=True)
    photo_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    photo_removed: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    question: Mapped[str | None] = mapped_column(Text, nullable=True)
    quote: Mapped[str | None] = mapped_column(Text, nullable=True)
    prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    added: Mapped[list | None] = mapped_column(_JSON_LIST, nullable=True)
