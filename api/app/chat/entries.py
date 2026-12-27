"""냐키 채팅 기록 — 맥 냐키와 휴대폰(nyaki.kr/app)이 같이 본다(models/chat_entry.py).

한 줄의 종류: read(읽은 글 · 사진) · ask(AI 문답) · word(직접 넣은 단어 알림).

사진은 카드 사진과 같은 R2 저장소를 쓴다. 흐름도 같다 — 앱이 upload-url로 받은 5분짜리
주소로 tmp/에 올리고, 기록을 저장할 때 키를 같이 보내면 서버가 크기를 재고 정식 자리로
옮긴다.

- 키: 정식 `u/{uid}/r/{무작위 32자}.{확장자}`, 올리기 `tmp/` + 같은 모양. 탈퇴 때
  `u/{uid}/`를 통째로 지우는 데 같이 들어간다.
- 남기는 양: 사람마다 최근 MAX_ENTRIES줄. 사진은 무료 FREE_PHOTOS장 · 유료
  PREMIUM_PHOTOS장 — 넘친 오래된 사진은 지우고 그 줄에 photo_removed를 표시한다.
  글자는 남는다. 저장할 때마다 정리한다(목록 보기는 아무것도 바꾸지 않는다).
- 저장은 보낸 칸만 덮어쓴다(번역이 늦게 오면 번역만 다시 보낸다). 처음 만들 때는 종류마다
  꼭 있어야 하는 칸이 있다(_check).
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..core.photos import MAX_PHOTO_BYTES, PHOTO_TYPES, TMP_PREFIX, get_photo_store, schedule_delete
from ..core.plans import is_paid
from ..models import ChatEntryModel

MAX_ENTRIES = 200
FREE_PHOTOS = 10
PREMIUM_PHOTOS = 100
# 한 줄에 적어 두는 "단어장에 넣음" 수(맥 history.js ADDED_LIMIT와 같다)
ADDED_LIMIT = 20
KINDS = ("read", "ask", "word")
# 앱 시계가 조금 빨라도 받아 준다. 그보다 먼 미래는 지금으로 친다.
CLOCK_SKEW = timedelta(minutes=5)


class InvalidPhoto(Exception):
    """올린 사진을 찾을 수 없거나 모양이 다르다."""


class PhotoTooLarge(Exception):
    pass


class KindMismatch(Exception):
    """같은 id로 다른 종류의 줄을 저장하려 했다."""


class MissingFields(Exception):
    """그 종류에 꼭 있어야 하는 칸이 비었다. 메시지는 화면에 그대로 보인다."""


class EntryNotFound(Exception):
    pass


def photo_limit(user_id: str) -> int:
    return PREMIUM_PHOTOS if is_paid(user_id) else FREE_PHOTOS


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


def list_entries(session: Session, user_id: str, limit: int) -> list[ChatEntryModel]:
    """최근 것부터."""
    return list(
        session.scalars(
            select(ChatEntryModel)
            .where(ChatEntryModel.user_id == user_id)
            .order_by(ChatEntryModel.created_at.desc(), ChatEntryModel.id.desc())
            .limit(limit)
        )
    )


def _attach_photo(entity: ChatEntryModel, user_id: str, upload_key: str) -> None:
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


def _created_at(value: datetime | None) -> datetime:
    now = datetime.now(timezone.utc)
    if value is None:
        return now
    value = value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)
    return now if value > now + CLOCK_SKEW else value


def _check(entity: ChatEntryModel) -> None:
    """종류마다 꼭 있어야 하는 칸."""
    if entity.kind == "read" and not entity.text.strip():
        raise MissingFields("읽은 글자가 비어 있어요.")
    if entity.kind == "ask" and not (
        (entity.question or "").strip() and entity.text.strip() and (entity.prompt or "").strip()
    ):
        raise MissingFields("질문과 답이 있어야 해요.")
    if entity.kind == "word" and not entity.added:
        raise MissingFields("넣은 단어가 없어요.")


# 저장할 때 그대로 덮어쓰는 칸(사진 · 종류 · 만든 때는 따로 다룬다)
_TEXT_FIELDS = ("text", "translation", "source_lang", "question", "quote", "prompt", "added")


def save_entry(session: Session, user_id: str, entry_id: str, fields: dict[str, Any]) -> ChatEntryModel:
    """한 줄을 저장한다 — fields에 든 칸만 덮어쓴다(같은 id면 같은 줄).

    fields는 화면이 보낸 칸만(보내지 않은 칸은 그대로 둔다). 사진(photo_key)은 아직 없는
    줄에만 한 번 붙는다. 커밋은 부르는 쪽이 한다.
    """
    kind = fields.get("kind")
    entity = session.get(ChatEntryModel, {"id": entry_id, "user_id": user_id})
    if entity is None:
        entity = ChatEntryModel(
            id=entry_id,
            user_id=user_id,
            kind=kind or "read",
            created_at=_created_at(fields.get("created_at")),
            text="",
            photo_removed=False,
        )
        session.add(entity)
    elif kind is not None and kind != entity.kind:
        raise KindMismatch
    for name in _TEXT_FIELDS:
        if name in fields:
            value = fields[name]
            if name == "text":
                value = value or ""
            elif name == "added" and value is not None:
                value = value[-ADDED_LIMIT:]
            setattr(entity, name, value)
    _check(entity)
    photo_key = fields.get("photo_key")
    # 사진은 한 번만 붙는다 — 이미 붙었으면(재시도 포함) 그대로, 정리로 뺀 줄엔 다시 안 붙인다.
    if photo_key and entity.kind == "read" and entity.photo_key is None and not entity.photo_removed:
        _attach_photo(entity, user_id, photo_key)
    session.flush()
    trim(session, user_id)
    return entity


def add_word(session: Session, user_id: str, entry_id: str, record: dict[str, Any]) -> ChatEntryModel:
    """그 줄에서 단어장에 넣은 단어를 하나 더 적는다(같은 word_id면 새 것으로 바꾼다).

    맥과 휴대폰이 같은 줄에 따로 넣어도 서로 덮지 않게 줄 전체가 아니라 하나씩 더한다.
    """
    entity = session.get(ChatEntryModel, {"id": entry_id, "user_id": user_id})
    if entity is None:
        raise EntryNotFound
    kept = [item for item in (entity.added or []) if item.get("word_id") != record.get("word_id")]
    entity.added = [*kept, record][-ADDED_LIMIT:]
    session.flush()
    return entity


def trim(session: Session, user_id: str) -> None:
    """최근 MAX_ENTRIES줄 · 사진 photo_limit장만 남긴다."""
    rows = list(
        session.scalars(
            select(ChatEntryModel)
            .where(ChatEntryModel.user_id == user_id)
            .order_by(ChatEntryModel.created_at.desc(), ChatEntryModel.id.desc())
        )
    )
    keep_photos = photo_limit(user_id)
    photos = 0
    for index, row in enumerate(rows):
        if index >= MAX_ENTRIES:
            schedule_delete(session, row.photo_key)
            session.delete(row)
            continue
        if row.photo_key:
            photos += 1
            if photos > keep_photos:
                schedule_delete(session, row.photo_key)
                row.photo_key = None
                row.photo_removed = True


def delete_entry(session: Session, user_id: str, entry_id: str) -> None:
    entity = session.get(ChatEntryModel, {"id": entry_id, "user_id": user_id})
    if entity is not None:
        schedule_delete(session, entity.photo_key)
        session.delete(entity)


def delete_all_entries(session: Session, user_id: str) -> None:
    for key in session.scalars(
        select(ChatEntryModel.photo_key).where(
            ChatEntryModel.user_id == user_id, ChatEntryModel.photo_key.is_not(None)
        )
    ):
        schedule_delete(session, key)
    session.execute(delete(ChatEntryModel).where(ChatEntryModel.user_id == user_id))
