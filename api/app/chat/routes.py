"""냐키 채팅 기록 API — /v1/chat/entries (entries.py). 맥 냐키와 휴대폰(nyaki.kr/app)이 같이 쓴다.

2026-12-28에 맥 화면 읽기 기록(/v1/desktop/reads)을 넓혀 AI 문답 · 단어 추가 알림까지 담게 했다.
예전 주소는 쓰는 앱이 없어서 없앴다.
"""

from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..core.auth import get_current_user_id
from ..core.database import get_session
from ..core.photos import MAX_PHOTO_BYTES, get_photo_store, photo_url
from ..models import ChatEntryModel
from . import entries

router = APIRouter(prefix="/v1/chat/entries", tags=["chat"])

ENTRY_ID = r"^[A-Za-z0-9_-]{8,80}$"
MAX_TEXT = 20_000
NO_PHOTO = "올린 사진을 찾을 수 없어요."


class AddedWord(BaseModel):
    """그 줄에서 단어장에 넣은 단어 하나 — 채팅의 "넣었다" 카드가 그린다."""

    book_id: str = Field(min_length=1, max_length=128)
    book_title: str = Field(default="", max_length=200)
    word_id: str = Field(min_length=1, max_length=128)
    term: str = Field(default="", max_length=500)
    meaning: str = Field(default="", max_length=2000)
    # 카드 사진도 같이 붙었나
    photo: bool = False
    at: datetime


class EntryResponse(BaseModel):
    id: str
    kind: Literal["read", "ask", "word"]
    created_at: str
    # read: 읽은 글자 · ask: 답 · word: 빈 글
    text: str
    translation: str | None
    source_lang: str | None
    photo_url: str | None
    # 무료 · 유료 장수를 넘어 사진만 지운 줄 — 앱이 "사진은 최근 N장만 남아요"를 보여 준다.
    photo_removed: bool
    # ask: 입력한 질문 · 붙인 읽은 글(짧게) · AI에 보낸 질문 전체(앞 대화로 다시 보낸다)
    question: str | None
    quote: str | None
    prompt: str | None
    added: list[AddedWord]


class EntryListResponse(BaseModel):
    items: list[EntryResponse]
    # 이 계정이 남길 수 있는 사진 수(무료 10 · 유료 100). 0이면 사진 저장소가 꺼진 서버다.
    photo_limit: int


class UploadRequest(BaseModel):
    content_type: Literal["image/jpeg", "image/png", "image/webp"]
    size: int = Field(gt=0, le=MAX_PHOTO_BYTES)


class UploadResponse(BaseModel):
    """이 주소로 PUT한다. Content-Type 헤더는 요청한 값과 같아야 한다(서명에 들어 있다)."""

    upload_url: str
    key: str
    content_type: str


class EntryPayload(BaseModel):
    """보낸 칸만 덮어쓴다. 처음 만들 때는 종류마다 꼭 있어야 하는 칸이 있다(entries._check)."""

    # 처음 만들 때 정한다(없으면 read). 있는 줄과 다르면 409.
    kind: Literal["read", "ask", "word"] | None = None
    # 처음 만들 때만 쓴다 — 맥 기록을 옮길 때 제 시간에 놓이게.
    created_at: datetime | None = None
    text: str | None = Field(default=None, max_length=MAX_TEXT)
    translation: str | None = Field(default=None, max_length=MAX_TEXT)
    source_lang: str | None = Field(default=None, max_length=16)
    # upload-url로 받아 다 올린 키(read만). 사진 없이 저장하면 비워 둔다.
    photo_key: str | None = Field(default=None, min_length=1, max_length=300)
    question: str | None = Field(default=None, max_length=4000)
    quote: str | None = Field(default=None, max_length=2000)
    prompt: str | None = Field(default=None, max_length=MAX_TEXT)
    added: list[AddedWord] | None = Field(default=None, max_length=entries.ADDED_LIMIT)


def _response(entity: ChatEntryModel) -> EntryResponse:
    return EntryResponse(
        id=entity.id,
        kind=entity.kind,
        created_at=entity.created_at.isoformat(),
        text=entity.text,
        translation=entity.translation,
        source_lang=entity.source_lang,
        photo_url=photo_url(entity.photo_key),
        photo_removed=entity.photo_removed,
        question=entity.question,
        quote=entity.quote,
        prompt=entity.prompt,
        added=[AddedWord.model_validate(item) for item in entity.added or []],
    )


@router.get("", response_model=EntryListResponse)
def get_entries(
    limit: int = Query(default=100, ge=1, le=entries.MAX_ENTRIES),
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> EntryListResponse:
    """최근 것부터 limit줄."""
    items = [_response(entity) for entity in entries.list_entries(session, user_id, limit)]
    has_store = get_photo_store() is not None
    return EntryListResponse(items=items, photo_limit=entries.photo_limit(user_id) if has_store else 0)


@router.post("/upload-url", response_model=UploadResponse)
def post_upload_url(
    payload: UploadRequest,
    user_id: str = Depends(get_current_user_id),
) -> UploadResponse:
    store = get_photo_store()
    if store is None:
        # 사진 저장소가 꺼진 서버 — 앱은 글자만 저장하고 사진은 맥에 둔다.
        raise HTTPException(status_code=503, detail="지금은 사진을 저장할 수 없어요.")
    key = entries.new_upload_key(user_id, payload.content_type)
    return UploadResponse(
        upload_url=store.presign_put(key, payload.content_type),
        key=key,
        content_type=payload.content_type,
    )


@router.put("/{entry_id}", response_model=EntryResponse)
def put_entry(
    payload: EntryPayload,
    entry_id: str = Path(pattern=ENTRY_ID),
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> EntryResponse:
    """한 줄 저장 — 같은 id면 같은 줄, 보낸 칸만 덮어쓴다(번역이 늦게 오면 번역만 다시)."""
    fields: dict[str, Any] = payload.model_dump(exclude_unset=True)
    if payload.added is not None:
        fields["added"] = [item.model_dump(mode="json") for item in payload.added]
    try:
        entity = entries.save_entry(session, user_id, entry_id, fields)
    except entries.InvalidPhoto:
        session.rollback()
        raise HTTPException(status_code=400, detail=NO_PHOTO) from None
    except entries.PhotoTooLarge:
        session.rollback()
        raise HTTPException(status_code=413, detail="사진이 너무 커요.") from None
    except entries.KindMismatch:
        session.rollback()
        raise HTTPException(status_code=409, detail="종류가 다른 기록이에요.") from None
    except entries.MissingFields as error:
        session.rollback()
        raise HTTPException(status_code=422, detail=str(error)) from None
    session.commit()
    return _response(entity)


@router.post("/{entry_id}/added", response_model=EntryResponse)
def post_added_word(
    payload: AddedWord,
    entry_id: str = Path(pattern=ENTRY_ID),
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> EntryResponse:
    """그 줄에서 단어장에 넣은 단어를 하나 더 적는다(맥 · 휴대폰이 같은 줄에 넣어도 서로 안 덮는다)."""
    try:
        entity = entries.add_word(session, user_id, entry_id, payload.model_dump(mode="json"))
    except entries.EntryNotFound:
        raise HTTPException(status_code=404, detail="기록을 찾을 수 없어요.") from None
    session.commit()
    return _response(entity)


@router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_entry(
    entry_id: str = Path(pattern=ENTRY_ID),
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> Response:
    entries.delete_entry(session, user_id, entry_id)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def remove_all_entries(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> Response:
    entries.delete_all_entries(session, user_id)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
