from datetime import datetime

from sqlalchemy import Boolean, DateTime, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from ..core.database import Base

# ==================== 📃 Note ======================= #
# 맥 냐키 앱 채팅 기록 — 로그인한 사람이 맥에서 화면을 읽을 때마다 한 줄.
# 고른 화면 사진(R2 키)과 읽은 글자 · 번역을 둔다. 로그인 안 했으면 맥에만 저장된다.
#
# - id는 앱이 정한다(같은 id로 다시 보내면 덮어쓴다 — 응답이 끊겨 재시도해도 한 줄).
# - 사람마다 최근 MAX_READS줄만 두고, 사진은 무료 최근 10장 · 프리미엄 최근 100장만
#   남긴다(app/desktop/reads.py). 사진을 뺀 줄은 photo_removed로 표시해, 앱이
#   "사진은 최근 10장만 남아요"를 보여 준다.
# 회원 탈퇴 시 지워지도록 account/services.py USER_TABLES에 들어 있다. 사진 파일은
# 탈퇴 때 u/{uid}/ 아래를 통째로 지우면서 같이 지워진다.
# ==================================================== #


class DesktopReadModel(Base):
    __tablename__ = "desktop_reads"
    __table_args__ = (Index("ix_desktop_reads_user_created", "user_id", "created_at"),)

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    text: Mapped[str] = mapped_column(Text)
    translation: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_lang: Mapped[str | None] = mapped_column(String(16), nullable=True)
    photo_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    photo_removed: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
