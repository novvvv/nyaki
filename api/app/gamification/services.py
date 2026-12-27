import logging
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import insert, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..ai import tickets as wallet
from ..core.days import KST, next_day_start_utc, study_date
from ..models import AttendanceLogModel, QuestStateModel, UserProgressModel
from ..vocab.services import (
    DEFAULT_LEARNING_STEPS,
    DEFAULT_NEW_LIMIT,
    DEFAULT_RELEARNING_STEPS,
    DEFAULT_REVIEW_LIMIT,
    count_due_cards,
    steps_or_default,
)
from .schemas import (
    AttendanceInfo,
    ProgressResponse,
    ProgressSettingsRequest,
    QuestInfo,
    QuestsInfo,
    TicketsInfo,
)

logger = logging.getLogger(__name__)

# ====================== [util] 냐키의 하루 ====================== #
# - _now_kst() : 지금 시각(KST)
# - _today()   : 오늘(냐키의 하루). KST 오전 5시에 바뀐다 — 새벽 1시에 공부해도
#                어제로 친다(app/core/days.py). 출석 · 오늘 할 일 판정에 쓴다.
#
# 테스트가 _now_kst를 바꿔 끼워 시각을 정한다.
def _now_kst() -> datetime:
    return datetime.now(KST)


def _today() -> date:
    return study_date(_now_kst())
# ===================================================================== #

# ====================== ✨ [method] get_or_create_progress ✨ ====================== #
# - input parameter 
#   -- Session : DB Session, user_id : 유저 ID 
# - return parametrer 
#   -- UserProgressModel 
# - role 
#   -- 유저 설정 조회용 Helper 
#   -- 유저의 설정 row가 있으면 가져오고, 없으면 (처음 설정하는 유저) 새로 반환한다.

def _get_or_create_progress(session: Session, user_id: str) -> UserProgressModel:
    progress = session.get(UserProgressModel, user_id)
    if progress is None:
        progress = UserProgressModel(user_id=user_id)
        session.add(progress)
        session.flush()
    return progress
# ================================================================================== # 

# ====================== [method] _response ====================== #
# - feat : API 응답(ProgressResponse) 조립 메서드
# - logic -> 하루 한도 · 복습 흐름 + 출석 · 오늘 할 일 · 티켓을 담아 반환
# - parameter
#     session  : DB Session — 출석 · 할 일 · 티켓을 조회하는 데 쓴다
#     user_id  : 유저 ID
#     progress : 이 유저의 설정 행. 설정을 한 번도 안 한 신규 유저면 None이고,
#                이 경우 기본값을 채운다
# - 조회(get_progress)와 설정 변경(update_settings)이 같은 응답을 쓰므로 한 곳에서만
#   조립한다 — 필드가 늘어날 때 한쪽만 고치는 실수를 막는다.
def _response(
    session: Session, user_id: str, progress: UserProgressModel | None
) -> ProgressResponse:
    new_limit = progress.daily_new_limit if progress is not None else None
    review_limit = progress.daily_review_limit if progress is not None else None
    return ProgressResponse(
        # 저장값이 없으면 기본값을 채워 내려준다. 화면이 "설정 안 함"을 따로
        # 해석하지 않아도 되고, 기본값 숫자가 서버 한 곳에만 있게 된다.
        daily_new_limit=new_limit if new_limit is not None else DEFAULT_NEW_LIMIT,
        daily_review_limit=review_limit
        if review_limit is not None
        else DEFAULT_REVIEW_LIMIT,
        # 저장은 "1,10" 문자열이지만 내려줄 때는 숫자 배열로 푼다 — 화면마다
        # 문자열 파싱을 각자 다시 구현하지 않도록.
        learning_steps=list(
            steps_or_default(
                progress.learning_steps if progress else None, DEFAULT_LEARNING_STEPS
            )
        ),
        relearning_steps=list(
            steps_or_default(
                progress.relearning_steps if progress else None,
                DEFAULT_RELEARNING_STEPS,
            )
        ),
        graduating_interval_days=(
            progress.graduating_interval_days
            if progress is not None and progress.graduating_interval_days is not None
            else 1
        ),
        attendance=_attendance_info(session, user_id),
        quests=quests_info(session, user_id),
        tickets=tickets_info(session, user_id),
    )


def _attendance_info(session: Session, user_id: str) -> AttendanceInfo:
    status = attendance_status(session, user_id)
    return AttendanceInfo(
        checked_in_today=status.checked_in_today,
        streak=status.streak,
        next_reset_at=status.next_reset_at,
        week=list(status.week),
        reward=wallet.PLAN_TICKETS[wallet.peek(session, user_id, _utc_now()).plan].attendance,
    )


def _utc_now() -> datetime:
    return _now_kst().astimezone(timezone.utc)


def tickets_info(session: Session, user_id: str) -> TicketsInfo:
    tickets = wallet.peek(session, user_id, _utc_now())
    return _tickets_info(tickets)


def _tickets_info(tickets: "wallet.Tickets") -> TicketsInfo:
    rule = wallet.PLAN_TICKETS[tickets.plan]
    return TicketsInfo(
        plan=tickets.plan,
        left=tickets.left,
        limit=tickets.limit,
        monthly=tickets.monthly,
        resets_at=tickets.resets_at,
        attendance=rule.attendance,
        quests=rule.quests,
    )


# [service method] get_progress
#   feat : 현재 유저의 하루 한도 · 출석 · 오늘 할 일 · 티켓을 읽기 전용으로 조회한다.
#   parameter
#       session : db session
#       user_id : user token id  
def get_progress(session: Session, user_id: str) -> ProgressResponse:
    progress = session.get(UserProgressModel, user_id)
    return _response(session, user_id, progress)


# ====================== [method] update_settings ====================== #
# 하루 한도를 바꾼다. 보낸 항목만 반영한다(exclude_unset) — 한쪽만 바꾸려고
# 다른 쪽 현재값을 클라이언트가 다시 실어 보낼 필요가 없다.
def update_settings(
    session: Session, user_id: str, payload: ProgressSettingsRequest
) -> ProgressResponse:
    progress = _get_or_create_progress(session, user_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(progress, field, value)
    session.flush()
    return _response(session, user_id, progress)


# ====================== 출석 ====================== #
#
# 하루 한 번 버튼을 누르면 AI 티켓을 준다(무료 1 · Pro 5 · Max 10, app/ai/tickets.py).
#
# - "오늘"은 서버가 정한다(냐키의 하루 — KST 오전 5시에 바뀐다, 서버 수신 시각).
#   클라이언트는 날짜를 보낼 길이 없다 — 기기 시계를 바꿔도 통하지 않는다.
# - 같은 날 두 번 주지 않는 건 attendance_logs의 (user_id, date) 기본키가 한다.
#   "있나 먼저 읽고 없으면 쓰기"를 하지 않는다 — 동시 요청 두 개가 둘 다 "없음"을
#   읽고 둘 다 지급한다. INSERT를 먼저 하고, 기본키 충돌이면 이미 출석한 것이다.
# - 티켓이 상한까지 차 있으면 0장이지만 출석은 남는다(연속 일수가 이어진다).
# - 출석 기록과 티켓은 같은 트랜잭션에 들어간다. 커밋은 라우트가 한다.

# 연속 출석을 셀 때 거슬러 보는 최대 일수. 이보다 길게 연속이면 이 값에서 멈춘다.
STREAK_LOOKBACK_DAYS = 400


def next_reset_at() -> datetime:
    """다음 오전 5시(KST)를 UTC로. 화면이 "N시에 다시 받을 수 있어요"를 보여 주는 기준이다.

    클라이언트 시계로 계산하면 기기 시계 · 시간대에 따라 어긋난다.
    """
    return next_day_start_utc(_now_kst())


@dataclass(frozen=True)
class AttendanceStatus:
    checked_in_today: bool
    streak: int
    next_reset_at: datetime
    # 이번 주(월요일 ~ 오늘, 냐키의 하루) 출석한 날 — 기록 화면의 '출석' 점 일곱 개
    week: tuple[date, ...] = ()


def attendance_status(session: Session, user_id: str) -> AttendanceStatus:
    """오늘 출석했나, 연속 며칠인가.

    연속은 오늘부터 거꾸로 센다. 오늘 아직 출석 전이면 어제부터 센다 — 5시가
    지났다고 어제까지의 연속이 바로 0으로 보이면 안 된다(오늘 누르면 이어진다).
    """
    today = _today()
    dates = set(
        session.scalars(
            select(AttendanceLogModel.date)
            .where(
                AttendanceLogModel.user_id == user_id,
                AttendanceLogModel.date
                > today - timedelta(days=STREAK_LOOKBACK_DAYS),
            )
            .order_by(AttendanceLogModel.date.desc())
        )
    )
    checked_in_today = today in dates

    streak = 0
    cursor = today if checked_in_today else today - timedelta(days=1)
    while cursor in dates:
        streak += 1
        cursor -= timedelta(days=1)

    monday = today - timedelta(days=today.weekday())
    return AttendanceStatus(
        checked_in_today=checked_in_today,
        streak=streak,
        next_reset_at=next_reset_at(),
        week=tuple(sorted(day for day in dates if monday <= day <= today)),
    )


@dataclass(frozen=True)
class CheckInResult:
    # 이번에 처음 출석했나(같은 날 두 번째면 False)
    first: bool
    # 이번에 준 티켓. 이미 출석했거나 가득 찼으면 0.
    granted: int
    date: date
    tickets: TicketsInfo


def check_in(session: Session, user_id: str) -> CheckInResult:
    """오늘 출석한다. 다시 불러도 안전하다 — 이미 출석했으면 아무것도 주지 않는다."""
    today = _today()
    now = _utc_now()

    # INSERT로 판정한다. 같은 날 두 번째면 기본키 충돌이다. 세이브포인트 안에서
    # 해서 충돌이 나도 바깥 트랜잭션은 살아 있다.
    try:
        with session.begin_nested():
            log = AttendanceLogModel(
                user_id=user_id,
                date=today,
                reward=0,
                created_at=now,
            )
            session.add(log)
    except IntegrityError:
        return CheckInResult(False, 0, today, tickets_info(session, user_id))

    granted, tickets = wallet.grant(session, user_id, "attendance", now)
    log.reward = granted
    session.flush()
    return CheckInResult(True, granted, today, _tickets_info(tickets))


# ====================== 오늘 할 일 ====================== #
#
# 세 가지를 다 하면 티켓을 준다(무료 1 · Pro 5 · Max 10). 오전 5시에 다시 시작한다.
#   - pet_cat     : 냐키 쓰다듬기(누르기만 하면 된다) — POST /v1/progress/pet
#   - add_word    : 단어 · 빈칸 노트 하나 넣기 — 새로 넣을 때만(고치기는 아니다)
#   - review_done : 복습하기 — 카드 한 장이라도 채점하면(외움 · 모름 상관없이)
#                   2026-12-28에 '지금 낼 카드가 0장이 되면'에서 바꿨다 — 매일 하기에 너무 무거웠다.
#
# 한 번 한 일은 그날 되돌리지 않는다(복습을 끝낸 뒤 배우는 중인 카드가 다시 나와도).
# 보상은 세 번째 일을 하는 순간 서버가 바로 넣는다 — 받기 단추가 없다.
# 같은 날 두 번 주지 않는 건 quest_states의 daily_reward 줄이 한다(조건부 UPDATE ·
# INSERT 기본키 — 동시에 끝나도 한 요청만 이긴다).
#
# 받는 효과는 계정에 한 번만 띄운다. 채점 · 단어 저장으로 조용히 들어간 보상은 그 뒤
# 화면을 여는 기기 한 곳이 POST /v1/progress/reward-seen으로 "내가 보여 줄게"를
# 먼저 잡는다 — reward_seen 줄이 같은 방식(조건부 UPDATE · INSERT)으로 한 요청만
# 이기게 한다. 쓰다듬기로 그 자리에서 받은 보상은 그 기기가 바로 보여 주므로 함께 잡는다.

QUESTS = ("pet_cat", "add_word", "review_done")
REWARD = "daily_reward"
REWARD_SEEN = "reward_seen"


def _done_today(session: Session, user_id: str, today: date) -> set[str]:
    return set(
        session.scalars(
            select(QuestStateModel.quest_id).where(
                QuestStateModel.user_id == user_id,
                QuestStateModel.last_completed_date == today,
            )
        )
    )


def _mark(session: Session, user_id: str, quest_id: str, today: date, now: datetime) -> bool:
    """오늘 했다고 남긴다. 이번에 처음 남겼으면 True(이미 했으면 False)."""
    moved = session.execute(
        update(QuestStateModel)
        .where(
            QuestStateModel.user_id == user_id,
            QuestStateModel.quest_id == quest_id,
            QuestStateModel.last_completed_date != today,
        )
        # amount는 그날 것만 뜻이 있다 — 날이 바뀌면 비운다(보상 줄은 넣은 뒤 다시 채운다).
        .values(last_completed_date=today, amount=None, updated_at=now)
        .execution_options(synchronize_session=False)
    )
    if moved.rowcount:
        return True
    try:
        with session.begin_nested():
            session.execute(
                insert(QuestStateModel).values(
                    user_id=user_id,
                    quest_id=quest_id,
                    last_completed_date=today,
                    updated_at=now,
                )
            )
    except IntegrityError:
        return False
    return True


def complete_quest(session: Session, user_id: str, quest_id: str) -> int:
    """할 일 하나를 했다고 남긴다. 이걸로 세 가지가 다 끝났으면 티켓을 넣는다.

    이번에 넣은 티켓 수를 돌려준다(대부분 0). 커밋은 부른 쪽이 한다.
    """
    if quest_id not in QUESTS:
        raise ValueError(quest_id)
    today = _today()
    now = _utc_now()
    if not _mark(session, user_id, quest_id, today, now):
        return 0
    if not set(QUESTS) <= _done_today(session, user_id, today):
        return 0
    if not _mark(session, user_id, REWARD, today, now):
        return 0
    granted, _ = wallet.grant(session, user_id, "quests", now)
    session.execute(
        update(QuestStateModel)
        .where(QuestStateModel.user_id == user_id, QuestStateModel.quest_id == REWARD)
        .values(amount=granted)
        .execution_options(synchronize_session=False)
    )
    session.flush()
    return granted


def _reward_amount(session: Session, user_id: str, today: date) -> int:
    """오늘 할 일 보상으로 오늘 실제로 넣은 장수. 아직 안 받았거나 모르면 0."""
    amount = session.scalar(
        select(QuestStateModel.amount).where(
            QuestStateModel.user_id == user_id,
            QuestStateModel.quest_id == REWARD,
            QuestStateModel.last_completed_date == today,
        )
    )
    return amount or 0


def mark_reward_seen(session: Session, user_id: str) -> None:
    """이 기기가 받는 효과를 이미 보여 줬다 — 쓰다듬기로 그 자리에서 받았을 때."""
    _mark(session, user_id, REWARD_SEEN, _today(), _utc_now())


def claim_reward_effect(session: Session, user_id: str) -> int:
    """오늘 할 일 보상 효과를 이 기기가 보여 줘도 되나. 되면 보여 줄 장수, 아니면 0.

    오늘 보상을 받았고(실제로 1장 이상), 아직 어느 기기도 보여 주지 않았을 때만
    처음 부른 한 요청에 장수를 준다. 다시 불러도 · 다른 기기가 불러도 0이다.
    """
    today = _today()
    if REWARD not in _done_today(session, user_id, today):
        return 0
    amount = _reward_amount(session, user_id, today)
    if amount <= 0:
        return 0
    if not _mark(session, user_id, REWARD_SEEN, today, _utc_now()):
        return 0
    return amount


def complete_quest_quietly(session: Session, user_id: str, quest_id: str) -> None:
    """단어 저장 · 채점이 끝난 뒤 부른다. 실패해도 그 요청은 성공으로 둔다.

    본 작업은 이미 커밋됐다 — 할 일 표시가 안 됐다고 단어 저장을 실패로 돌려보내면 안 된다.
    """
    try:
        complete_quest(session, user_id, quest_id)
        session.commit()
    except Exception:
        session.rollback()
        logger.exception("quest %s: could not mark", quest_id)


def quests_info(session: Session, user_id: str) -> QuestsInfo:
    today = _today()
    done = _done_today(session, user_id, today)
    if "review_done" in done:
        review = QuestInfo(status="done")
    else:
        due = sum(count_due_cards(session, user_id).values())
        review = QuestInfo(status="open", left=due) if due else QuestInfo(status="empty")
    plan = wallet.peek(session, user_id, _utc_now()).plan
    rewarded = REWARD in done
    amount = _reward_amount(session, user_id, today) if rewarded else 0
    return QuestsInfo(
        pet=QuestInfo(status="done" if "pet_cat" in done else "open"),
        add_word=QuestInfo(status="done" if "add_word" in done else "open"),
        review=review,
        reward=wallet.PLAN_TICKETS[plan].quests,
        rewarded=rewarded,
        reward_amount=amount,
        reward_unseen=amount > 0 and REWARD_SEEN not in done,
    )
