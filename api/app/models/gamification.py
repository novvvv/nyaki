from datetime import date, datetime

from sqlalchemy import Date, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from ..core.database import Base


# ==================== ✨ UserProgressModel ✨ ==================== #
# 유저별 현재 상태를 보여주는 모델 
# 유저 1명당 하나의 상태(row)를 가진다. 
#   - user_id (PK) : 유저 식별자 
#   - streak_count : 연속 학습일 수 
#   - last_active_date : 마지막 활동일 
#   - daily_review_goal : 하루 복습 목표 개수 
#   - morning_review_count : 아침 복습 횟수
#   - evening_review_count : 저녁 복습 횟수
# ================================================================= #

class UserProgressModel(Base):
    
    __tablename__ = "user_progress"

    user_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    streak_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    last_active_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    daily_review_goal: Mapped[int | None] = mapped_column(Integer, nullable=True)
    
    # 하루 한도 — 안키의 "새 카드/일", "최대 복습량/일"에 해당한다.
    # null이면 기본값(신규 10 / 복습 무제한)을 쓴다. daily_review_goal은 퀘스트
    # 목표치라 뜻이 다르므로 재사용하지 않는다.
    daily_new_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    daily_review_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # 복습 흐름 — 안키의 Learning steps / Relearning steps / Graduating interval.
    # 단계는 분 단위를 쉼표로 이은 문자열("1,10"). 비어 있으면 단계를 쓰지 않는다.
    learning_steps: Mapped[str | None] = mapped_column(String(120), nullable=True)
    relearning_steps: Mapped[str | None] = mapped_column(String(120), nullable=True)
    graduating_interval_days: Mapped[int | None] = mapped_column(Integer, nullable=True)

    morning_review_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    evening_review_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0")

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


# ==================== ✨ QuestStateModel ✨ ==================== #
# 오늘 할 일별 "현재 상태" — 유저 1명 × 할 일 1개당 딱 1 row만 존재(UPSERT).
# 이 유저가 그 일을 마지막으로 언제 했는지 기억하는 모델이다. 규칙은 gamification/services.py.
#   - user_id (PK) : 유저 식별자
#   - quest_id (PK) : pet_cat · add_word · review_done, 보상을 준 날은 daily_reward
#   - last_completed_date : 마지막으로 한 날(냐키의 하루, 오전 5시 기준) — "오늘 이미 했나" 판정 기준
#   - amount : daily_reward 줄에만 — 그날 실제로 넣은 티켓 수(가득 차 있었으면 0).
#              받는 효과를 계정에 한 번만 띄울 때 쓴다(reward_seen 줄이 "보여 줬음")
#   - updated_at : 마지막 갱신 시각
# (user_id, quest_id) 복합 PK 자체가 "이 조합은 하나만 존재" 규칙을 강제하므로
# 별도 unique 제약이 필요 없다 — 완료 시 INSERT가 아니라 UPSERT로 처리.
# ================================================================= #

class QuestStateModel(Base):
    __tablename__ = "quest_states"

    user_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    quest_id: Mapped[str] = mapped_column(String(50), primary_key=True)
    last_completed_date: Mapped[date] = mapped_column(Date, nullable=False)
    amount: Mapped[int | None] = mapped_column(Integer, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


# ==================== ✨ AttendanceLogModel ✨ ==================== #
# 출석 기록 — 하루 한 줄. 출석하면 AI 티켓을 준다.
#   - user_id (PK) : 유저 식별자
#   - date (PK)    : 출석한 날(냐키의 하루 — KST 오전 5시에 바뀐다). 서버가 받은 시각으로 정한다 — 클라이언트는
#                    날짜를 보낼 수 없다
#   - reward       : 그날 준 티켓(가득 차서 못 줬으면 0). 예전 기록은 츄르 수다
#   - created_at   : 서버가 받은 시각(UTC)
# (user_id, date) 기본키가 같은 날 두 번째 출석을 DB에서 막는다. 그래서 출석은
# "읽고 판단하기" 없이 INSERT 한 번으로 판정한다. 연속 출석은 이 기록으로 센다.
# ================================================================= #

class AttendanceLogModel(Base):
    __tablename__ = "attendance_logs"

    user_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    date: Mapped[date] = mapped_column(Date, primary_key=True)
    reward: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
