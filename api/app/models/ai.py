from datetime import datetime

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from ..core.database import Base

# ==================== 📃 Note ======================= #
# 냐키 AI 채팅 티켓 — 사람마다 한 줄. 이번 달 쓴 장수와 토큰 수만 남긴다.
# 대화 내용은 서버에 저장하지 않는다(브라우저 · 맥에만 남는다).
#
# - started_at: 처음 AI 채팅을 쓴 때. 매달 이 날짜에 티켓이 다시 찬다
#   (31일에 시작했으면 짧은 달은 그달 마지막 날). 결제를 붙이면 결제일로 바꾼다.
# - period_start: 지금 세고 있는 한 달의 시작. 달이 넘어가면 쓴 장수 · 토큰을 0으로.
# - used: 이번 달 쓴 티켓. 끝까지 받은 답만 센다(거절 · 오류는 안 센다).
# - input_tokens / output_tokens: 이번 달 토큰 — 비용을 보려고 둔다(거절 · 오류 포함).
# 회원 탈퇴 시 지워지도록 account/services.py USER_TABLES에 들어 있다.
# ==================================================== #


class AiUsageModel(Base):
    __tablename__ = "ai_usage"

    user_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    input_tokens: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    output_tokens: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
