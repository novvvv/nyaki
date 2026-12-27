"""요금제 — 무료 · Pro · Max.

결제를 붙이기 전까지는 서버 .env의 uid 목록으로 정한다(PREMIUM_UIDS = Pro,
MAX_UIDS = Max). 두 목록에 다 있으면 Max다. 결제를 붙이면 plan_of만 바꾼다.
"""

from typing import Literal

from .config import get_settings

Plan = Literal["free", "pro", "max"]

# 높을수록 위 플랜. 업그레이드인지 다운그레이드인지 가를 때 쓴다.
RANK: dict[str, int] = {"free": 0, "pro": 1, "max": 2}


def plan_of(user_id: str) -> Plan:
    settings = get_settings()
    if user_id in settings.max_uid_list:
        return "max"
    if user_id in settings.premium_uid_list:
        return "pro"
    return "free"


def is_paid(user_id: str) -> bool:
    """Pro 이상인가 — 카드 사진 무제한 같은 유료 기능을 연다."""
    return plan_of(user_id) != "free"
