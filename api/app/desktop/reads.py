"""맥 냐키 앱 채팅 기록 — 화면을 읽을 때마다 한 줄(글자 · 번역 · 고른 화면 사진).

사진은 카드 사진과 같은 R2 저장소를 쓴다. 흐름도 같다 — 앱이 upload-url로 받은 5분짜리
주소로 tmp/에 올리고, 기록을 저장할 때 키를 같이 보내면 서버가 크기를 재고 정식 자리로
옮긴다.

- 키: 정식 `u/{uid}/r/{무작위 32자}.{확장자}`, 올리기 `tmp/` + 같은 모양. 탈퇴 때
  `u/{uid}/`를 통째로 지우는 데 같이 들어간다.
- 남기는 양: 사람마다 최근 MAX_READS줄. 사진은 무료 FREE_PHOTOS장 · 프리미엄
  PREMIUM_PHOTOS장 — 넘친 오래된 사진은 지우고 그 줄에 photo_removed를 표시한다.
  글자는 남는다. 저장할 때마다 정리한다(목록 보기는 아무것도 바꾸지 않는다).
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..core.config import get_settings
from ..core.photos import MAX_PHOTO_BYTES, PHOTO_TYPES, TMP_PREFIX, get_photo_store, schedule_delete
from ..models import DesktopReadModel

MAX_READS = 200
FREE_PHOTOS = 10
PREMIUM_PHOTOS = 100


class InvalidPhoto(Exception):
    """올린 사진을 찾을 수 없거나 모양이 다르다."""


class PhotoTooLarge(Exception):
    pass


def photo_limit(user_id: str) -> int:
    return PREMIUM_PHOTOS if user_id in get_settings().premium_uid_list else FREE_PHOTOS


def _prefix(user_id: str) -> str:
    return f"u/{user_id}/r/"


def new_upload_key(user_id: str, content_type: str) -> str:
    return f"{TMP_PREFIX}{_prefix(user_id)}{uuid.uuid4().hex}.{PHOTO_TYPES[content_type]}"


def final_key_for_upload(user_id: str, key: str) -> str | None:
    """이 사람 앞으로 만든 업로드 키면 정식 키를, 아니면 None. 모양 전체를 맞춘다."""
    extensions = "|".join(PHOTO_TYPES.values())
    pattern = re.escape(TMP_PREFIX + _prefix(user_id)) + rf"[0-9a-f]{{32}}\.(?:{extensions})"
    if not re.fullmatch(pattern, key):
        return None
    return key[len(TMP_PREFIX):]


def list_reads(session: Session, user_id: str, limit: int) -> list[DesktopReadModel]:
    """최근 것부터."""
    return list(
        session.scalars(
            select(DesktopReadModel)
            .where(DesktopReadModel.user_id == user_id)
            .order_by(DesktopReadModel.created_at.desc(), DesktopReadModel.id.desc())
            .limit(limit)
        )
    )


def _attach_photo(entity: DesktopReadModel, user_id: str, upload_key: str) -> None:
    final_key = final_key_for_upload(user_id, upload_key)
    if final_key is None:
        raise InvalidPhoto
    # 이미 붙였다(응답이 끊겨 다시 보낸 경우) — 임시 파일은 옮기며 지워서 없다.
    if entity.photo_key == final_key:
        return
    store = get_photo_store()
    if store is None:
        raise InvalidPhoto
    size = store.size(upload_key)
    if size is None:
        raise InvalidPhoto
    # 서명 주소는 크기를 못 막는다 — 올라온 뒤에 잰다.
    if size > MAX_PHOTO_BYTES:
        store.delete(upload_key)
        raise PhotoTooLarge
    store.copy(upload_key, final_key)
    store.delete(upload_key)
    entity.photo_key = final_key
    entity.photo_removed = False


def save_read(
    session: Session,
    user_id: str,
    read_id: str,
    *,
    text: str,
    translation: str | None,
    source_lang: str | None,
    photo_key: str | None,
) -> DesktopReadModel:
    """한 줄을 저장한다(같은 id면 덮어쓴다). 번역은 늦게 와서 같은 id로 다시 보낼 수 있다.

    사진은 아직 없는 줄에만 붙인다. 커밋은 부르는 쪽이 한다.
    """
    entity = session.get(DesktopReadModel, {"id": read_id, "user_id": user_id})
    if entity is None:
        entity = DesktopReadModel(
            id=read_id,
            user_id=user_id,
            created_at=datetime.now(timezone.utc),
            text=text,
            photo_removed=False,
        )
        session.add(entity)
    entity.text = text
    entity.translation = translation
    entity.source_lang = source_lang
    # 사진은 한 번만 붙는다 — 이미 붙었으면(재시도 포함) 그대로, 정리로 뺀 줄엔 다시 안 붙인다.
    if photo_key and entity.photo_key is None and not entity.photo_removed:
        _attach_photo(entity, user_id, photo_key)
    session.flush()
    trim(session, user_id)
    return entity


def trim(session: Session, user_id: str) -> None:
    """최근 MAX_READS줄 · 사진 photo_limit장만 남긴다."""
    rows = list(
        session.scalars(
            select(DesktopReadModel)
            .where(DesktopReadModel.user_id == user_id)
            .order_by(DesktopReadModel.created_at.desc(), DesktopReadModel.id.desc())
        )
    )
    keep_photos = photo_limit(user_id)
    photos = 0
    for index, row in enumerate(rows):
        if index >= MAX_READS:
            schedule_delete(session, row.photo_key)
            session.delete(row)
            continue
        if row.photo_key:
            photos += 1
            if photos > keep_photos:
                schedule_delete(session, row.photo_key)
                row.photo_key = None
                row.photo_removed = True


def delete_read(session: Session, user_id: str, read_id: str) -> None:
    entity = session.get(DesktopReadModel, {"id": read_id, "user_id": user_id})
    if entity is not None:
        schedule_delete(session, entity.photo_key)
        session.delete(entity)


def delete_all_reads(session: Session, user_id: str) -> None:
    for key in session.scalars(
        select(DesktopReadModel.photo_key).where(
            DesktopReadModel.user_id == user_id, DesktopReadModel.photo_key.is_not(None)
        )
    ):
        schedule_delete(session, key)
    session.execute(delete(DesktopReadModel).where(DesktopReadModel.user_id == user_id))
