from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field


class AttendanceInfo(BaseModel):
    """출석 상태. 진행도 응답에 함께 실려 화면이 따로 묻지 않아도 된다."""

    checked_in_today: bool
    # 오늘까지 연속 출석 일수. 오늘 출석 전이면 어제까지로 센다.
    streak: int
    # 다음 오전 5시(KST)를 UTC로. 화면은 "N시에 다시 받을 수 있어요"로 보여 주고, 지나면 다시 묻는다.
    next_reset_at: datetime
    # 출석하면 받는 티켓(무료 1 · Pro 5 · Max 10)
    reward: int = 0
    # 이번 주(월요일 ~ 오늘, 냐키의 하루) 출석한 날. 기록 화면이 점 일곱 개로 그린다.
    week: list[date] = []


class QuestInfo(BaseModel):
    """오늘 할 일 하나.

    status — done: 했다 / open: 아직 / empty: 지금은 할 수 없다(복습할 카드가 0장).
    left — 복습하기: 지금 낼 카드 수(화면은 안 쓰지만 예전 맥 앱이 읽어서 남겨 둔다).
    """

    status: Literal["done", "open", "empty"]
    left: int = 0


class QuestsInfo(BaseModel):
    """오늘 할 일 세 가지. 다 하면 서버가 바로 reward장을 넣는다."""

    pet: QuestInfo
    add_word: QuestInfo
    review: QuestInfo
    reward: int
    # 오늘 보상을 이미 받았나
    rewarded: bool
    # 오늘 실제로 넣은 장수(가득 차 있었으면 0) — 효과에는 이 숫자를 쓴다
    reward_amount: int = 0
    # 받았는데 아직 어느 기기도 효과를 보여 주지 않았다. 보여 주기 전에
    # POST /v1/progress/reward-seen으로 먼저 잡는다 — 잡은 한 기기만 보여 준다.
    reward_unseen: bool = False


class TicketsInfo(BaseModel):
    """AI 티켓 지갑(app/ai/tickets.py)."""

    plan: str
    left: int
    # 보유 상한 — 받는 건 여기까지만 쌓인다
    limit: int
    # 매달 채우는 장수(무료 0)
    monthly: int
    # 다음에 매달 장수가 들어오는 때(무료 None)
    resets_at: datetime | None = None
    # 출석 · 오늘 할 일 보상 장수
    attendance: int
    quests: int


class ProgressResponse(BaseModel):
    # 하루 한도 — 안키의 "새 카드/일", "최대 복습량/일". 실제로 적용되는 값을
    # 내려준다(저장값이 null이면 기본값이 채워져 나간다).
    daily_new_limit: int
    daily_review_limit: int
    # 복습 흐름 — 분 단위 단계 목록. 빈 배열이면 단계를 쓰지 않는다(일 단위로 바로 간다).
    learning_steps: list[int]
    relearning_steps: list[int]
    graduating_interval_days: int
    attendance: AttendanceInfo
    quests: QuestsInfo
    tickets: TicketsInfo


class ProgressSettingsRequest(BaseModel):
    """하루 한도 변경. 보낸 항목만 바꾼다."""

    daily_new_limit: int | None = Field(default=None, ge=0, le=9999)
    daily_review_limit: int | None = Field(default=None, ge=0, le=9999)
    # "1,10" 또는 "1 10". 빈 문자열이면 단계를 끈다.
    learning_steps: str | None = Field(default=None, max_length=120)
    relearning_steps: str | None = Field(default=None, max_length=120)
    graduating_interval_days: int | None = Field(default=None, ge=1, le=365)


class CheckInResponse(BaseModel):
    """출석 결과. 다시 불러도 같은 날이면 granted만 0이 된다."""

    checked_in: bool
    # 이번 요청으로 처음 출석했나. 처음인데 granted가 0이면 티켓이 가득 찬 것이다.
    first: bool
    # 이번 요청으로 준 티켓. 이미 출석했거나 가득 찼으면 0.
    granted: int
    # 서버가 정한 출석 날짜(냐키의 하루)
    date: date
    streak: int
    next_reset_at: datetime
    # 이번 주 출석한 날(진행도의 attendance.week와 같다)
    week: list[date] = []
    tickets: TicketsInfo


class RewardSeenResponse(BaseModel):
    """오늘 할 일 보상 효과를 이 기기가 보여 줘도 되나."""

    # True면 이 기기가 보여 준다. 다른 기기가 먼저 잡았거나 보여 줄 게 없으면 False
    show: bool
    # 보여 줄 장수(실제로 넣은 장수)
    amount: int = 0
    # 지금 지갑 — 효과가 끝나면 남은 장수를 이 숫자로 맞춘다
    tickets: "TicketsInfo"


class PetResponse(BaseModel):
    """냐키 쓰다듬기 결과. granted는 이걸로 오늘 할 일을 다 해서 받은 티켓(대부분 0)."""

    granted: int
    quests: QuestsInfo
    tickets: TicketsInfo
