from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..core.auth import get_current_user_id
from ..core.database import get_session
from .schemas import (
    CheckInResponse,
    PetResponse,
    ProgressResponse,
    ProgressSettingsRequest,
    RewardSeenResponse,
)
from .services import (
    attendance_status,
    check_in,
    claim_reward_effect,
    complete_quest,
    get_progress,
    mark_reward_seen,
    quests_info,
    tickets_info,
    update_settings,
)

# router definition
# - 모든 라우터 경로 앞에 /v1/prgoresss 
router = APIRouter(prefix="/v1/progress", tags=["progress"])

# [API] 현재 상태 조회 API
#   - method : GET /v1/progress 
#   - parameter
#       1. session : DB Session 
#       2. user_id : login token user id 
@router.get("", response_model=ProgressResponse)
def get_progress_route(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> ProgressResponse:
    return get_progress(session, user_id)


# [API] 하루 한도 변경 API
#   - method : PUT /v1/progress/settings
#   - 안키의 "새 카드/일", "최대 복습량/일"에 해당한다. 보낸 항목만 바꾼다.
@router.put("/settings", response_model=ProgressResponse)
def put_progress_settings(
    payload: ProgressSettingsRequest,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> ProgressResponse:
    result = update_settings(session, user_id, payload)
    session.commit()
    return result


# [API] 냐키 쓰다듬기 — 오늘 할 일 하나
#   - method : POST /v1/progress/pet
#   - 누르기만 하면 된다. 이걸로 세 가지가 다 끝나면 티켓을 바로 넣는다. 다시 불러도 안전하다.
@router.post("/pet", response_model=PetResponse)
def post_pet(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> PetResponse:
    granted = complete_quest(session, user_id, "pet_cat")
    if granted > 0:
        # 누른 기기가 그 자리에서 효과를 보여 준다 — 다른 기기에서 다시 나오지 않게.
        mark_reward_seen(session, user_id)
    session.commit()
    return PetResponse(
        granted=granted,
        quests=quests_info(session, user_id),
        tickets=tickets_info(session, user_id),
    )


# [API] 오늘 할 일 보상 효과 — 계정에 한 번만
#   - method : POST /v1/progress/reward-seen
#   - 채점 · 단어 저장으로 조용히 들어간 보상을 화면이 보여 주기 전에 부른다.
#     처음 부른 기기 한 곳만 show=True를 받는다. 다시 불러도 안전하다.
@router.post("/reward-seen", response_model=RewardSeenResponse)
def post_reward_seen(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> RewardSeenResponse:
    amount = claim_reward_effect(session, user_id)
    session.commit()
    return RewardSeenResponse(
        show=amount > 0, amount=amount, tickets=tickets_info(session, user_id)
    )


# [API] 출석
#   - method : POST /v1/attendance
#   - 하루 한 번 AI 티켓을 준다. 다시 불러도 안전하다(같은 날이면 granted 0).
#   - 본문을 받지 않는다 — 날짜 · 보상을 클라이언트가 정할 여지를 없앤다.
attendance_router = APIRouter(prefix="/v1/attendance", tags=["progress"])


@attendance_router.post("", response_model=CheckInResponse)
def post_check_in(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> CheckInResponse:
    result = check_in(session, user_id)
    session.commit()
    status = attendance_status(session, user_id)
    return CheckInResponse(
        checked_in=True,
        first=result.first,
        granted=result.granted,
        date=result.date,
        streak=status.streak,
        next_reset_at=status.next_reset_at,
        week=list(status.week),
        tickets=result.tickets,
    )
