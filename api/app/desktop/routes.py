"""맥 냐키 앱 채팅 기록 API — /v1/desktop/reads (reads.py)."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..core.auth import get_current_user_id
from ..core.database import get_session
from ..core.photos import MAX_PHOTO_BYTES, get_photo_store, photo_url
from ..models import DesktopReadModel
from . import reads

router = APIRouter(prefix="/v1/desktop/reads", tags=["desktop"])

READ_ID = r"^[A-Za-z0-9_-]{8,80}$"
MAX_TEXT = 20_000
NO_PHOTO = "올린 사진을 찾을 수 없어요."


class ReadResponse(BaseModel):
    id: str
    created_at: str
    text: str
    translation: str | None
    source_lang: str | None
    photo_url: str | None
    # 무료 · 프리미엄 장수를 넘어 사진만 지운 줄 — 앱이 "사진은 최근 N장만 남아요"를 보여 준다.
    photo_removed: bool


class ReadListResponse(BaseModel):
    items: list[ReadResponse]
    # 이 계정이 남길 수 있는 사진 수(무료 10 · 프리미엄 100). 0이면 사진 저장소가 꺼진 서버다.
    photo_limit: int


class ReadUploadRequest(BaseModel):
    content_type: Literal["image/jpeg", "image/png", "image/webp"]
    size: int = Field(gt=0, le=MAX_PHOTO_BYTES)


class ReadUploadResponse(BaseModel):
    """이 주소로 PUT한다. Content-Type 헤더는 요청한 값과 같아야 한다(서명에 들어 있다)."""

    upload_url: str
    key: str
    content_type: str


class ReadPayload(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TEXT)
    translation: str | None = Field(default=None, max_length=MAX_TEXT)
    source_lang: str | None = Field(default=None, max_length=16)
    # upload-url로 받아 다 올린 키. 사진 없이 저장하면 비워 둔다.
    photo_key: str | None = Field(default=None, min_length=1, max_length=300)


def _response(entity: DesktopReadModel) -> ReadResponse:
    return ReadResponse(
        id=entity.id,
        created_at=entity.created_at.isoformat(),
        text=entity.text,
        translation=entity.translation,
        source_lang=entity.source_lang,
        photo_url=photo_url(entity.photo_key),
        photo_removed=entity.photo_removed,
    )


@router.get("", response_model=ReadListResponse)
def get_reads(
    limit: int = Query(default=100, ge=1, le=reads.MAX_READS),
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> ReadListResponse:
    items = [_response(entity) for entity in reads.list_reads(session, user_id, limit)]
    has_store = get_photo_store() is not None
    return ReadListResponse(items=items, photo_limit=reads.photo_limit(user_id) if has_store else 0)


@router.post("/upload-url", response_model=ReadUploadResponse)
def post_upload_url(
    payload: ReadUploadRequest,
    user_id: str = Depends(get_current_user_id),
) -> ReadUploadResponse:
    store = get_photo_store()
    if store is None:
        # 사진 저장소가 꺼진 서버 — 앱은 글자만 저장하고 사진은 맥에 둔다.
        raise HTTPException(status_code=503, detail="지금은 사진을 저장할 수 없어요.")
    key = reads.new_upload_key(user_id, payload.content_type)
    return ReadUploadResponse(
        upload_url=store.presign_put(key, payload.content_type),
        key=key,
        content_type=payload.content_type,
    )


@router.put("/{read_id}", response_model=ReadResponse)
def put_read(
    payload: ReadPayload,
    read_id: str = Path(pattern=READ_ID),
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> ReadResponse:
    """한 줄 저장 — 같은 id면 덮어쓴다(번역이 늦게 오면 같은 id로 다시 보낸다)."""
    try:
        entity = reads.save_read(
            session,
            user_id,
            read_id,
            text=payload.text,
            translation=payload.translation,
            source_lang=payload.source_lang,
            photo_key=payload.photo_key,
        )
    except reads.InvalidPhoto:
        session.rollback()
        raise HTTPException(status_code=400, detail=NO_PHOTO) from None
    except reads.PhotoTooLarge:
        session.rollback()
        raise HTTPException(status_code=413, detail="사진이 너무 커요.") from None
    session.commit()
    return _response(entity)


@router.delete("/{read_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_read(
    read_id: str = Path(pattern=READ_ID),
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> Response:
    reads.delete_read(session, user_id, read_id)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def remove_all_reads(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> Response:
    reads.delete_all_reads(session, user_id)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
