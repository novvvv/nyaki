from datetime import datetime

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from ..core.database import Base

# ==================== 📃 Note ======================= #
# AI 티켓 지갑 — 사람마다 한 줄. 남은 장수와 이번 달 쓴 장수 · 토큰 수만 남긴다.
# 대화 내용은 서버에 저장하지 않는다(브라우저 · 맥에만 남는다). 규칙은 app/ai/tickets.py.
#
# - balance: 지금 남은 티켓. 출석 · 오늘 할 일로 늘고, AI 답 하나에 한 장 준다.
# - plan: 지갑을 마지막으로 맞춘 때의 요금제(free · pro · max). 올라간 걸 알아채면
#   바로 그 플랜의 매달 장수를 넣어 준다.
# - started_at: 매달 채우는 기준일. 처음 지갑을 만든 때, 플랜을 올리면 그때로 바뀐다
#   (31일이면 짧은 달은 그달 마지막 날). 결제를 붙이면 결제일로 바꾼다.
# - period_start: 지금 세고 있는 한 달의 시작. 달이 넘어가면 유료는 매달 장수를 넣고,
#   쓴 장수 · 토큰을 0으로.
# - used: 이번 달 쓴 티켓. 끝까지 받은 답만 센다(거절 · 오류는 안 센다).
# - input_tokens / output_tokens: 이번 달 토큰 — 비용을 보려고 둔다(거절 · 오류 포함).
# 회원 탈퇴 시 지워지도록 account/services.py USER_TABLES에 들어 있다.
# ==================================================== #


class AiUsageModel(Base):
    __tablename__ = "ai_usage"

    user_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    balance: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    plan: Mapped[str] = mapped_column(String(16), default="free", server_default="free")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    input_tokens: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    output_tokens: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
