"""카드 사진 — 무료는 100장, 유료는 화면에 무제한(core/photos.py의 한도).

흐름: upload-url로 5분짜리 주소를 받아 브라우저가 R2의 tmp/에 바로 올리고, PUT
photo로 단어에 붙인다. 붙일 때 서버가 크기를 재고 정식 자리로 복사한다. 막는 건
여기다 — 화면이 버튼을 숨기는 것만으로는 주소를 직접 부르는 걸 못 막는다.
"""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..ai.model import get_chat_model
from ..ai.tickets import now_utc, peek
from ..core.plans import plan_of
from ..core.auth import get_current_user_id
from ..core.database import get_session
from ..core import photos as photo_rules
from ..core.photos import (
    MAX_PHOTO_BYTES,
    final_key_for_upload,
    get_photo_store,
    has_card_photos,
    has_paid_photos,
    new_upload_key,
    photo_limit,
    schedule_delete,
)
from ..models import WordModel
from .schemas import (
    FeaturesResponse,
    PhotoAttachRequest,
    PhotoUploadRequest,
    PhotoUploadResponse,
    WordResponse,
)

router = APIRouter(prefix="/v1", tags=["photos"])

PHOTOS_OFF = "지금은 사진을 넣을 수 없어요."
FREE_FULL = "무료로 넣을 수 있는 사진 {limit:,}장을 다 썼어요. Pro에서는 사진을 무제한으로 넣을 수 있어요."
PAID_FULL = "사진은 한 계정에 {limit:,}장까지 넣을 수 있어요."
DAILY_FULL = "사진은 하루에 {limit:,}장까지 넣을 수 있어요. 내일 다시 넣어 주세요."


def _require_photos(user_id: str) -> None:
    if not has_card_photos(user_id):
        raise HTTPException(status_code=403, detail=PHOTOS_OFF)


def _photos_used(session: Session, user_id: str) -> int:
    """지금 사진이 붙어 있는 카드 수 — 지운 단어는 사진도 떼어져 있다."""
    return session.scalar(
        select(func.count()).select_from(WordModel).where(
            WordModel.user_id == user_id,
            WordModel.photo_key.is_not(None),
            WordModel.is_deleted.is_(False),
        )
    ) or 0


def _require_room(session: Session, user_id: str, entity: WordModel) -> None:
    """한 장 더 붙일 자리가 있는가. 이미 사진이 있는 카드는 바꿔 붙여도 장수가 그대로다."""
    since = datetime.now(timezone.utc) - timedelta(days=1)
    today = session.scalar(
        select(func.count()).select_from(WordModel).where(
            WordModel.user_id == user_id,
            WordModel.photo_attached_at >= since,
        )
    ) or 0
    # 한도는 부를 때마다 읽는다(테스트가 작게 바꿔 본다).
    if today >= photo_rules.DAILY_PHOTO_LIMIT:
        raise HTTPException(
            status_code=429, detail=DAILY_FULL.format(limit=photo_rules.DAILY_PHOTO_LIMIT)
        )
    if entity.photo_key:
        return
    limit = photo_limit(user_id)
    if _photos_used(session, user_id) >= limit:
        full = PAID_FULL if has_paid_photos(user_id) else FREE_FULL
        raise HTTPException(status_code=403, detail=full.format(limit=limit))


def _word(session: Session, user_id: str, word_id: str) -> WordModel:
    entity = session.get(WordModel, {"id": word_id, "user_id": user_id})
    if entity is None or entity.is_deleted:
        raise HTTPException(status_code=404, detail="단어를 찾을 수 없습니다.")
    return entity


@router.get("/me/features", response_model=FeaturesResponse)
def get_features(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> FeaturesResponse:
    ai = _ai_features(session, user_id)
    if not has_card_photos(user_id):
        return FeaturesResponse(card_photos=False, photo_limit=0, photos_used=0, **ai)
    return FeaturesResponse(
        card_photos=True,
        # 유료는 화면에 "무제한" — 한도(PAID_PHOTO_LIMIT)는 장난만 막는다.
        photo_limit=None if has_paid_photos(user_id) else photo_limit(user_id),
        photos_used=_photos_used(session, user_id),
        **ai,
    )


def _ai_features(session: Session, user_id: str) -> dict:
    """요금제, 냐키 AI를 쓸 수 있는가와 남은 티켓(app/ai/tickets.py)."""
    if get_chat_model() is None:
        return {"ai_chat": False, "plan": plan_of(user_id)}
    tickets = peek(session, user_id, now_utc())
    return {
        "ai_chat": True,
        "plan": tickets.plan,
        "ai_tickets": tickets.limit,
        "ai_tickets_left": tickets.left,
        "ai_tickets_monthly": tickets.monthly,
        "ai_tickets_reset_at": tickets.resets_at,
    }


@router.post("/words/{word_id}/photo/upload-url", response_model=PhotoUploadResponse)
def post_photo_upload_url(
    word_id: str,
    payload: PhotoUploadRequest,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> PhotoUploadResponse:
    _require_photos(user_id)
    _require_room(session, user_id, _word(session, user_id, word_id))
    store = get_photo_store()
    assert store is not None  # has_card_photos가 확인했다
    key = new_upload_key(user_id, word_id, payload.content_type)
    return PhotoUploadResponse(
        upload_url=store.presign_put(key, payload.content_type),
        key=key,
        content_type=payload.content_type,
    )


@router.put("/words/{word_id}/photo", response_model=WordResponse)
def put_photo(
    word_id: str,
    payload: PhotoAttachRequest,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> WordModel:
    _require_photos(user_id)
    entity = _word(session, user_id, word_id)
    upload_key = payload.key
    # 이 사용자 · 이 단어 앞으로 만든 업로드 키만, 모양 그대로 받는다 — 남의 사진이나
    # `../` 같은 키를 붙여 보는 걸 막는다.
    final_key = final_key_for_upload(user_id, word_id, upload_key)
    if final_key is None:
        raise HTTPException(status_code=400, detail="올린 사진을 찾을 수 없어요.")
    # 이미 붙였다(응답이 끊겨 다시 부른 경우) — 임시 파일은 옮기며 지워서 없다.
    if entity.photo_key == final_key:
        return entity
    # 올리기 주소를 받은 뒤에 다른 카드로 자리를 채웠을 수 있어 붙일 때 한 번 더 본다.
    _require_room(session, user_id, entity)
    store = get_photo_store()
    assert store is not None
    size = store.size(upload_key)
    if size is None:
        raise HTTPException(status_code=400, detail="올린 사진을 찾을 수 없어요.")
    # 서명 주소는 크기를 못 막는다 — 올라온 뒤에 잰다. 큰 파일은 바로 지우고 거절한다.
    # 정식 자리에는 크기를 확인한 것만 들어간다. 안 붙이고 버린 파일은 tmp/ 수명
    # 규칙(하루 뒤 삭제)이 치운다.
    if size > MAX_PHOTO_BYTES:
        store.delete(upload_key)
        raise HTTPException(status_code=413, detail="사진이 너무 커요.")
    store.copy(upload_key, final_key)
    store.delete(upload_key)

    schedule_delete(session, entity.photo_key)
    entity.photo_key = final_key
    entity.photo_attached_at = datetime.now(timezone.utc)
    # updated_at은 건드리지 않는다 — 클라이언트의 단어 수정과 "더 새 것" 비교가
    # 꼬이지 않게. 사진은 단어 내용과 따로 산다.
    session.commit()
    return entity


@router.delete("/words/{word_id}/photo", response_model=WordResponse)
def delete_photo(
    word_id: str,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> WordModel:
    # 유료가 끝난 사람도 자기 사진은 뺄 수 있어야 한다 — 여기는 막지 않는다.
    entity = _word(session, user_id, word_id)
    if entity.photo_key:
        schedule_delete(session, entity.photo_key)
        entity.photo_key = None
        session.commit()
    return entity

