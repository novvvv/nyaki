from datetime import datetime

from sqlalchemy import Boolean, DateTime, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from ..core.database import Base

# ==================== 📃 Note ======================= #
# 휴대폰 복습 알림(웹 푸시) — 기기(브라우저) 하나가 한 줄. id는 푸시 주소(endpoint)의 sha256이라
# 같은 기기에서 다시 켜면 같은 줄을 고친다(다른 계정으로 켜면 그 계정으로 넘어간다).
#
# - mode가 times면 그 기기 시각으로 매일 times("HH:MM"을 쉼표로, 1~4개 — 처음엔 18:00)에, every면
#   every_minutes마다(5~1440분, 맥 냐키와 같다) 복습할 카드가 있으면 알린다. 없으면 조용히 다음 차례.
# - every에서 quiet면 그 기기 시각으로 밤 11시~아침 8시에는 알리지 않고 아침 8시로 미룬다
#   (tz_offset — 분, KST는 540). times는 시각을 직접 고르니 quiet를 보지 않는다.
# - next_at이 지난 줄을 서버가 1분마다 찾아 보낸다(app/push/reminders.py). 푸시 서비스가 "없는 주소"
#   (404 · 410)라고 하면 지우고, 다른 실패가 FAILURE_LIMIT번 이어지면 지운다(failures).
# 회원 탈퇴 시 지워지도록 account/services.py USER_TABLES에 들어 있다.
# ==================================================== #


class PushSubscriptionModel(Base):
    __tablename__ = "push_subscriptions"
    __table_args__ = (Index("ix_push_subscriptions_next_at", "next_at"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(128), index=True)
    endpoint: Mapped[str] = mapped_column(Text)
    p256dh: Mapped[str] = mapped_column(String(200))
    auth: Mapped[str] = mapped_column(String(100))
    mode: Mapped[str] = mapped_column(String(8), default="times", server_default="times")
    times: Mapped[str] = mapped_column(String(40), default="18:00", server_default="18:00")
    every_minutes: Mapped[int] = mapped_column(Integer, default=180, server_default="180")
    quiet: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    tz_offset: Mapped[int] = mapped_column(Integer, default=540, server_default="540")
    next_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    failures: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
