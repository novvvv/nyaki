import re
from bisect import bisect_left, bisect_right
from dataclasses import replace
from datetime import datetime, time, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..core.photos import schedule_delete
from ..models import (
    CardModel,
    ClozeNoteModel,
    FolderModel,
    PackImportModel,
    ReviewLogModel,
    SyncChangeModel,
    UserProgressModel,
    WordBookModel,
    WordModel,
)
from .schemas import (
    CardPayload,
    ClozeNotePayload,
    FolderPayload,
    PackImportRequest,
    ReviewGradeItem,
    WordBookPayload,
    WordPayload,
)
from .srs import (
    DEFAULT_STEPS,
    MAX_INTERVAL_DAYS,
    Sm2State,
    StepConfig,
    grade,
    round_half_up,
)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _new_change(session: Session, user_id: str, entity_type: str, entity_id: str) -> int:
    change = SyncChangeModel(
        user_id=user_id,
        entity_type=entity_type,
        entity_id=entity_id,
    )
    session.add(change)
    session.flush()
    return change.cursor


def _as_utc(value: datetime) -> datetime:
    """시간대 없는 값은 UTC로 본다.

    우리는 UTC로만 저장하지만 SQLite 경로는 naive datetime을 돌려준다.
    그걸 그대로 astimezone에 넘기면 **로컬 시간(KST)으로 해석돼 9시간 어긋난다** —
    충돌 판정이 뒤집혀 오래된 변경이 최신 값을 덮어쓴다.
    """
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _is_newer(incoming: datetime, current: datetime) -> bool:
    return _as_utc(incoming) > _as_utc(current)


# ==================== 폴더 ====================
#
# 단어장의 상위 개념. 한 단계뿐이고, 단어장은 폴더에 안 속해도 된다.


def upsert_folder(
    session: Session, user_id: str, payload: FolderPayload
) -> tuple[FolderModel, int | None]:
    entity = session.get(FolderModel, {"id": payload.id, "user_id": user_id})
    if entity is not None and not _is_newer(payload.updated_at, entity.updated_at):
        return entity, None

    if entity is None:
        values = payload.model_dump()
        if values.get("sort_order") is None:
            values["sort_order"] = _next_folder_sort_order(session, user_id)
        entity = FolderModel(user_id=user_id, **values)
        session.add(entity)
    else:
        # 보낸 필드만 덮어쓴다 (docs/ARCHITECTURE.md §3.2).
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(entity, field, value)

    session.flush()
    return entity, _new_change(session, user_id, "folder", payload.id)


def delete_folder(
    session: Session, user_id: str, folder_id: str
) -> tuple[FolderModel | None, list[str], int | None]:
    """폴더와 **그 안의 단어장까지** 지운다.

    안의 단어장을 폴더 밖으로 꺼내는 쪽이 안전하지만, 그러면 지웠는데 단어장이
    목록에 그대로 남아 "안 지워졌다"로 읽힌다. 화면에서 무엇이 함께 지워지는지
    미리 알려주고 통째로 지운다.

    돌려주는 목록은 함께 지운 단어장 id다 — 호출부가 변경 로그를 남기는 데 쓴다.
    """
    entity = session.get(FolderModel, {"id": folder_id, "user_id": user_id})
    if entity is None:
        return None, [], None
    if entity.is_deleted:
        return entity, [], None

    entity.is_deleted = True
    entity.updated_at = utc_now()

    book_ids = list(
        session.scalars(
            select(WordBookModel.id).where(
                WordBookModel.user_id == user_id,
                WordBookModel.folder_id == folder_id,
                WordBookModel.is_deleted.is_(False),
            )
        )
    )
    for book_id in book_ids:
        delete_word_book(session, user_id, book_id)

    session.flush()
    return entity, book_ids, _new_change(session, user_id, "folder", folder_id)


def list_folders(session: Session, user_id: str) -> list[FolderModel]:
    return list(
        session.scalars(
            select(FolderModel)
            .where(FolderModel.user_id == user_id, FolderModel.is_deleted.is_(False))
            .order_by(
                FolderModel.sort_order.is_(None),
                FolderModel.sort_order,
                FolderModel.created_at,
            )
        )
    )


def _next_folder_sort_order(session: Session, user_id: str) -> float:
    largest = session.scalar(
        select(func.max(FolderModel.sort_order)).where(
            FolderModel.user_id == user_id
        )
    )
    return (largest or 0.0) + 1.0


def _next_sort_order(session: Session, user_id: str) -> float:
    """맨 뒤 자리. 아무것도 없으면 1부터 시작한다."""
    largest = session.scalar(
        select(func.max(WordBookModel.sort_order)).where(
            WordBookModel.user_id == user_id
        )
    )
    return (largest or 0.0) + 1.0


def upsert_word_book(
    session: Session, user_id: str, payload: WordBookPayload
) -> tuple[WordBookModel, int | None]:
    entity = session.get(WordBookModel, {"id": payload.id, "user_id": user_id})
    if entity is not None and not _is_newer(payload.updated_at, entity.updated_at):
        return entity, None

    if entity is None:
        values = payload.model_dump()
        # 순서를 안 보내면 맨 뒤에 붙인다. 새 단어장이 목록 한가운데 끼어들면
        # 방금 만든 것을 찾지 못한다.
        if values.get("sort_order") is None:
            values["sort_order"] = _next_sort_order(session, user_id)
        entity = WordBookModel(user_id=user_id, **values)
        session.add(entity)
    else:
        # 보낸 필드만 덮어쓴다. model_dump()는 안 보낸 필드까지 기본값으로 뱉어서,
        # 일부 필드만 아는 클라이언트가 나머지를 지워버린다 (docs/ARCHITECTURE.md §3.2).
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(entity, field, value)

    session.flush()
    # 카드 종류가 바뀌었으면 그 단어장의 단어들이 가진 카드를 맞춘다.
    sync_cards_for_book(session, user_id, payload.id)
    return entity, _new_change(session, user_id, "word_book", payload.id)


def upsert_word(
    session: Session, user_id: str, payload: WordPayload
) -> tuple[WordModel, int | None]:
    entity = session.get(WordModel, {"id": payload.id, "user_id": user_id})
    if entity is not None and not _is_newer(payload.updated_at, entity.updated_at):
        return entity, None

    if entity is None:
        entity = WordModel(user_id=user_id, **payload.model_dump())
        session.add(entity)
    else:
        # 보낸 필드만 덮어쓴다 (docs/ARCHITECTURE.md §3.2).
        # 웹은 단어를 저장할 때 srs_*를 보내지 않는다 — 전체 덮어쓰기였을 때는
        # 뜻 한 글자만 고쳐도 그 단어의 복습 기록이 통째로 초기화됐다.
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(entity, field, value)
        # 동기화로 지워진 단어 — 사진도 지운다(커밋 뒤).
        if entity.is_deleted and entity.photo_key:
            schedule_delete(session, entity.photo_key)
            entity.photo_key = None

    session.flush()
    # 단어가 생기거나 바뀌면 카드도 맞춘다 — 출제되는 것은 카드다.
    sync_cards_for_word(session, user_id, entity)
    return entity, _new_change(session, user_id, "word", payload.id)


def delete_word(session: Session, user_id: str, word_id: str) -> tuple[WordModel | None, int | None]:
    entity = session.get(WordModel, {"id": word_id, "user_id": user_id})
    if entity is None:
        return None, None
    if entity.is_deleted:
        return entity, None
    entity.is_deleted = True
    entity.updated_at = utc_now()
    schedule_delete(session, entity.photo_key)
    entity.photo_key = None
    session.flush()
    # 단어가 지워지면 그 카드도 출제 대상에서 빠져야 한다.
    sync_cards_for_word(session, user_id, entity)
    return entity, _new_change(session, user_id, "word", word_id)


def delete_word_book(
    session: Session, user_id: str, word_book_id: str
) -> tuple[WordBookModel | None, int | None]:
    entity = session.get(WordBookModel, {"id": word_book_id, "user_id": user_id})
    if entity is None:
        return None, None
    if entity.is_deleted:
        return entity, None
    entity.is_deleted = True
    entity.updated_at = utc_now()
    # 단어 사진은 커밋 뒤에 R2에서 지운다.
    for key in session.scalars(
        select(WordModel.photo_key).where(
            WordModel.user_id == user_id,
            WordModel.word_book_id == word_book_id,
            WordModel.photo_key.is_not(None),
        )
    ):
        schedule_delete(session, key)
    session.execute(
        WordModel.__table__.update()
        .where(
            WordModel.user_id == user_id,
            WordModel.word_book_id == word_book_id,
            WordModel.is_deleted.is_(False),
        )
        .values(is_deleted=True, updated_at=entity.updated_at, photo_key=None)
    )
    # 단어장이 지워지면 그 안의 카드도 전부 지운다. 단어를 한 건씩 훑지 않고
    # word_id 목록으로 한 번에 처리한다 — 단어가 수백 개일 수 있다.
    session.execute(
        CardModel.__table__.update()
        .where(
            CardModel.user_id == user_id,
            CardModel.is_deleted.is_(False),
            CardModel.word_id.in_(
                select(WordModel.id).where(
                    WordModel.user_id == user_id,
                    WordModel.word_book_id == word_book_id,
                )
            ),
        )
        .values(is_deleted=True, updated_at=entity.updated_at)
    )
    # 빈칸 노트와 그 카드도 지운다. 빠져 있어서 지운 단어장의 빈칸 카드가 복습에
    # 계속 나왔다. 노트는 단어보다 훨씬 적어 한 건씩 동기화 기록을 남긴다 —
    # 다른 기기가 sync/pull로 "지워졌다"를 받게.
    note_ids = list(
        session.scalars(
            select(ClozeNoteModel.id).where(
                ClozeNoteModel.user_id == user_id,
                ClozeNoteModel.word_book_id == word_book_id,
                ClozeNoteModel.is_deleted.is_(False),
            )
        )
    )
    if note_ids:
        session.execute(
            ClozeNoteModel.__table__.update()
            .where(
                ClozeNoteModel.user_id == user_id,
                ClozeNoteModel.id.in_(note_ids),
            )
            .values(is_deleted=True, updated_at=entity.updated_at)
        )
        session.execute(
            CardModel.__table__.update()
            .where(
                CardModel.user_id == user_id,
                CardModel.is_deleted.is_(False),
                CardModel.note_id.in_(note_ids),
            )
            .values(is_deleted=True, updated_at=entity.updated_at)
        )
        for note_id in note_ids:
            _new_change(session, user_id, "cloze_note", note_id)
    session.flush()
    return entity, _new_change(session, user_id, "word_book", word_book_id)


def list_word_books(session: Session, user_id: str) -> list[WordBookModel]:
    return list(
        session.scalars(
            select(WordBookModel)
            .where(WordBookModel.user_id == user_id, WordBookModel.is_deleted.is_(False))
            # 사용자가 정한 순서가 먼저다. 값이 없는 행(구버전 클라이언트가 만든
            # 것)은 맨 뒤로 보내고, 그 안에서는 만든 순서를 지킨다.
            .order_by(
                WordBookModel.sort_order.is_(None),
                WordBookModel.sort_order,
                WordBookModel.created_at,
            )
        )
    )


def list_words(session: Session, user_id: str, word_book_id: str) -> list[WordModel]:
    return list(
        session.scalars(
            select(WordModel)
            .where(
                WordModel.user_id == user_id,
                WordModel.word_book_id == word_book_id,
                WordModel.is_deleted.is_(False),
            )
            .order_by(WordModel.created_at)
        )
    )


# ==================== 카드 ====================
#
# 안키의 Note/Card 구분. 단어는 정보를 담고, 출제되는 것은 카드다.
# 같은 단어라도 "単語 → 뜻"과 "뜻 → 単語"는 익는 속도가 다르므로 SRS 상태가
# 카드마다 따로 있어야 한다.
#
# 종류는 고정 enum이다. 안키처럼 사용자가 템플릿을 짜게 하지 않는다 —
# 개인 단어장에 HTML 편집기는 과하고, 종류를 늘리려면 여기에 한 줄 추가하면 된다.

# 단어에서 나오는 카드 종류. 빈칸은 여기 없다 — 단어의 파생물이 아니라
# 별개 노트 타입이라서다(ClozeNoteModel).
CARD_KINDS = ("recognition", "recall")
DEFAULT_CARD_KINDS = ("recognition",)

# !!! Security Patch !!!
# 안키와 같은 문법. `{{c1::답}}` · `{{c2::답::힌트}}`

CLOZE_PATTERN = re.compile(
    r"\{\{c(\d+)::"
    r"((?:(?!::|\{\{|\}\}).)+)"  # 답: '::' · '{{' · '}}'가 나오기 전까지만
    r"(?:::((?:(?!\{\{|\}\}).)+))?"  # 힌트: '{{' · '}}'가 나오기 전까지만
    r"\}\}",
    re.DOTALL,
)


def cloze_count(text: str) -> int:
    """이 텍스트의 빈칸 개수. 카드 수가 아니라 **가려질 자리의 수**다.

    한 노트는 카드 한 장이다. 빈칸이 셋이면 셋을 한 번에 묻는다 —
    "각 빈칸에 알맞은 용어를 쓰시오"가 문제 하나인 것과 같다.

    번호(`c1`, `c2`)는 어디를 가릴지 표시하는 용도로만 남았다. 번호를 다르게
    쓰든 같게 쓰든 결과는 같다.
    """
    return len(CLOZE_PATTERN.findall(text))


def cloze_segments(text: str) -> list[tuple[str, bool, str | None]]:
    """문장을 조각으로 쪼갠다 — (글자, 이 자리가 빈칸인가, 힌트).

    앞뒤를 **문장 두 개**로 내려주면 화면이 "가린 문장"과 "답 문장"을 위아래로
    늘어놓게 된다. 사용자가 보고 싶은 것은 빈칸 자리가 답으로 바뀌는 것이다.
    그래서 자리 정보를 그대로 준다.
    """
    out: list[tuple[str, bool, str | None]] = []
    cursor = 0
    for match in CLOZE_PATTERN.finditer(text):
        if match.start() > cursor:
            out.append((text[cursor : match.start()], False, None))
        out.append((match.group(2), True, match.group(3)))
        cursor = match.end()
    if cursor < len(text):
        out.append((text[cursor:], False, None))
    return out


def render_cloze(text: str) -> tuple[str, str]:
    """(앞면, 뒷면). 앞면은 빈칸을 **전부** 가린다."""

    def to_front(match: re.Match[str]) -> str:
        hint = match.group(3)
        return f"[ {hint} ]" if hint else "[ … ]"

    def to_back(match: re.Match[str]) -> str:
        return match.group(2)

    return CLOZE_PATTERN.sub(to_front, text), CLOZE_PATTERN.sub(to_back, text)


def card_id_for(word_id: str, kind: str) -> str:
    """카드 id는 규칙으로 만든다 — 클라이언트도 같은 값을 계산할 수 있어야 한다."""
    return f"{word_id}:{kind}"


def parse_card_kinds(raw: str | None) -> tuple[str, ...]:
    """단어장의 card_kinds 문자열 → 종류 목록. 모르는 값은 버린다."""
    if raw is None:
        return DEFAULT_CARD_KINDS
    kinds = tuple(
        chunk.strip()
        for chunk in raw.replace(",", " ").split()
        if chunk.strip() in CARD_KINDS
    )
    # 전부 지우면 출제할 게 없어진다 — 최소 한 종류는 남긴다.
    return kinds or DEFAULT_CARD_KINDS


def sync_cards_for_word(session: Session, user_id: str, word: WordModel) -> None:
    """단어의 카드를 단어장 설정에 맞춘다.

    - 없는 종류는 만든다. 새 카드는 단어와 같은 시각에 due로 시작한다.
    - 빠진 종류는 soft delete 한다. 되살릴 때 복습 기록이 남아 있어야 한다.
    - 단어가 지워졌으면 카드도 전부 지운다.
    """
    book = session.get(WordBookModel, {"id": word.word_book_id, "user_id": user_id})
    kinds = () if word.is_deleted else parse_card_kinds(
        book.card_kinds if book is not None else None
    )

    existing = {
        card.kind: card
        for card in session.scalars(
            select(CardModel).where(
                CardModel.user_id == user_id, CardModel.word_id == word.id
            )
        )
    }

    touched: list[str] = []

    for kind in kinds:
        card = existing.get(kind)
        if card is None:
            session.add(
                CardModel(
                    id=card_id_for(word.id, kind),
                    user_id=user_id,
                    source_type="word",
                    word_id=word.id,
                    kind=kind,
                    srs_due_at=word.srs_due_at,
                    created_at=word.created_at,
                    updated_at=word.updated_at,
                )
            )
            touched.append(card_id_for(word.id, kind))
        elif card.is_deleted:
            card.is_deleted = False
            card.updated_at = word.updated_at
            touched.append(card.id)

    for kind, card in existing.items():
        if kind not in kinds and not card.is_deleted:
            card.is_deleted = True
            card.updated_at = word.updated_at
            touched.append(card.id)

    session.flush()

    # 앱이 pull로 받아가야 한다 — 카드가 생겼는데 알려주지 않으면 앱은 계속
    # 단어 단위로만 보게 된다.
    for card_id in touched:
        _new_change(session, user_id, "card", card_id)


# ==================== 단어장 집계 ====================
#
# 개수와 암기율을 서버가 센다. 클라이언트가 각자 세면 "무엇을 한 개로 볼지"가
# 갈린다 — 실제로 웹은 단어만 세어 빈칸 노트가 빠졌고, 암기율은 words.srs_*를
# 읽어 빈칸 카드를 아예 무시했다.

# 암기 단계 — 다음 복습 간격(일)으로 나눈다. 통계 화면의 분포 곡선이 쓴다.
# 앞 둘은 X(미암기), 나머지는 OK다(암기율과 같은 경계).
STAGE_LABELS = ("새 카드", "학습 중", "1일", "3일", "1주", "1달+")


# 장기 기억 — 다음 복습까지 한 달 이상 남은 카드. 암기 단계의 마지막 칸(1달+)이다.
LONG_TERM_DAYS = 30

# 메인의 장기 기억 곡선에서 고를 수 있는 기준 — 다음 복습까지 N일 이상 남은 OK 카드.
# '외움' 간격이 1 → 3 → 8 → 20 → 50일로 늘어서, 보통 3 · 4 · 5번째 연속 외움에서 넘는다.
# 간격 값(8 · 20 · 50)보다 조금 낮게 잡았다 — '모름'을 눌렀던 단어는 간격이 천천히 늘어
# 같은 단계에서 6~7일 · 16일쯤이 되는데, 그런 단어도 같은 칸에 넣기 위해서다.
MEMORY_SPANS = (5, 14, LONG_TERM_DAYS)


def _stage(interval_days: int, last_reviewed_at: datetime | None) -> int:
    if interval_days <= 0:
        return 0 if last_reviewed_at is None else 1
    if interval_days < 3:
        return 2
    if interval_days < 7:
        return 3
    if interval_days < LONG_TERM_DAYS:
        return 4
    return 5


def _is_stale(interval_days: int, due_at: datetime | None, now: datetime) -> bool:
    """외운 카드인데 복습일을 자기 간격만큼 넘겼다 — 암기율에서는 X로 본다."""
    return (
        interval_days >= 1
        and due_at is not None
        and _as_utc(due_at) + timedelta(days=interval_days) <= now
    )


def book_summaries(session: Session, user_id: str) -> dict[str, dict]:
    """단어장별 항목 수와 암기율.

    항목 = 단어 + 빈칸 노트. 사용자에게는 둘 다 "외울 거리 하나"다.

    암기율 = 외운(OK) 카드 ÷ 전체 카드 × 100. 카드는 OK 아니면 X 둘 중 하나다.
    - OK: 학습 단계를 통과해 다음 복습이 1일 이상 뒤로 잡힌 카드
      (srs_interval_days ≥ 1)
    - X: 새 카드, 학습 단계(분 단위) 중인 카드, 틀려서 다시 배우는 카드.
      틀리면 간격이 0으로 돌아가 X가 된다.

    **복습일이 돌아와도 바로 X가 되지는 않는다.** 그걸 X로 치면 아무것도 안
    했는데 아침마다 암기율이 떨어지고, 복습을 마치면 다시 튀어 올라 "아는가"가
    아니라 "오늘 숙제를 했나"를 보여주는 숫자가 된다. 오늘 할 개수는
    /review/due/count가 센다.

    **다만 너무 밀린 카드는 X다** — 복습일을 자기 간격만큼 넘기면(3일 카드를
    복습일 뒤 3일 넘게 방치) 기억한다고 보기 어렵다. 한 번 외웠다고 한 카드가
    영원히 OK로 남아 암기율이 실제보다 높게 나오던 것을 막는다. 분포 곡선에서는
    "학습 중" 칸에 넣어 암기율과 같은 경계를 지킨다.

    전에는 간격을 로그로 점수화해 평균냈는데(1일 = 20점), 다 외워도 한동안 낮게
    나와 숫자가 직관적이지 않았다.
    """
    summaries: dict[str, dict[str, int]] = {}

    def bucket(book_id: str) -> dict[str, int]:
        return summaries.setdefault(
            book_id,
            {
                "item_count": 0,
                "card_count": 0,
                "mastery_rate": 0,
                "stages": [0] * len(STAGE_LABELS),
            },
        )

    word_book_of: dict[str, str] = {}
    for word_id, book_id in session.execute(
        select(WordModel.id, WordModel.word_book_id).where(
            WordModel.user_id == user_id, WordModel.is_deleted.is_(False)
        )
    ):
        word_book_of[word_id] = book_id
        bucket(book_id)["item_count"] += 1

    note_book_of: dict[str, str] = {}
    for note_id, book_id in session.execute(
        select(ClozeNoteModel.id, ClozeNoteModel.word_book_id).where(
            ClozeNoteModel.user_id == user_id, ClozeNoteModel.is_deleted.is_(False)
        )
    ):
        note_book_of[note_id] = book_id
        bucket(book_id)["item_count"] += 1

    now = utc_now()
    ok: dict[str, int] = {}
    for word_id, note_id, interval, reviewed_at, due_at in session.execute(
        select(
            CardModel.word_id,
            CardModel.note_id,
            CardModel.srs_interval_days,
            CardModel.srs_last_reviewed_at,
            CardModel.srs_due_at,
        ).where(CardModel.user_id == user_id, CardModel.is_deleted.is_(False))
    ):
        book_id = word_book_of.get(word_id or "") or note_book_of.get(note_id or "")
        if book_id is None:
            continue
        stale = _is_stale(interval, due_at, now)
        bucket(book_id)["card_count"] += 1
        bucket(book_id)["stages"][1 if stale else _stage(interval, reviewed_at)] += 1
        if interval >= 1 and not stale:
            ok[book_id] = ok.get(book_id, 0) + 1

    for book_id, summary in summaries.items():
        if summary["card_count"] > 0:
            summary["mastery_rate"] = round(
                ok.get(book_id, 0) * 100 / summary["card_count"]
            )

    return summaries


# 카드의 마지막 복습 시각과 채점 기록 시각이 이만큼 안이면 같은 채점으로 본다.
_SAME_REVIEW = timedelta(minutes=1)


def _undo_ease(interval_after: int, ease: float) -> int:
    """간격 × 쉬움 계수(반올림)로 interval_after가 된 앞 간격."""
    guess = max(1, round(interval_after / ease))
    for candidate in (guess, guess - 1, guess + 1):
        if candidate >= 1 and min(
            round_half_up(candidate * ease), MAX_INTERVAL_DAYS
        ) == interval_after:
            return candidate
    return guess


def _undo_good(state: Sm2State, config: StepConfig) -> Sm2State | None:
    """"외움" 한 번 전의 상태. 시각(due_at · last_reviewed_at)은 부르는 쪽이 채운다.

    외움은 쉬움 계수와 틀린 횟수를 바꾸지 않고 간격만 정해진 대로 늘린다
    (1 또는 졸업 간격 → 3 → 간격 × 쉬움 계수, srs.grade_good). 그래서 연속으로
    맞힌 횟수(repetitions)만큼 거꾸로 풀 수 있다. 학습 단계 중이거나 아직 한 번도
    못 맞힌 카드는 None — 그 앞은 알 수 없다.
    """
    if state.learning_step is not None or state.repetitions < 1:
        return None
    repetitions = state.repetitions - 1
    if repetitions == 0:
        interval = 0
    elif repetitions == 1:
        steps = config.relearning_steps if state.lapses > 0 else config.learning_steps
        interval = max(1, config.graduating_interval_days) if steps else 1
    elif repetitions == 2:
        interval = 3
    else:
        interval = _undo_ease(state.interval_days, state.ease_factor)
    return Sm2State(
        ease_factor=state.ease_factor,
        interval_days=interval,
        repetitions=repetitions,
        lapses=state.lapses,
        due_at=state.due_at,
        learning_step=None,
    )


def _states_backward(
    current: Sm2State,
    created_at: datetime,
    history: list[tuple[datetime, str]],
    config: StepConfig,
) -> list[tuple[datetime, Sm2State]]:
    """지금 카드 상태에서 거꾸로 되짚은 상태들 — [(그 상태가 시작된 시각, 상태)], 오래된 것부터.

    카드 상태는 채점할 때만 바뀐다. 그래서 마지막 복습 뒤로는 지금 상태 그대로고,
    그 앞은 연속으로 맞힌 횟수만큼 "외움"을 하나씩 되돌린다. 되돌린 외움의 시각은
    채점 기록에 있으면 그 시각, 없으면(앱이 기록 없이 동기화한 복습) 제때 복습했다고
    보고 앞 간격만큼 앞으로 잡는다. 맨 앞 시각보다 이른 때는 모른다 — 부르는 쪽이
    채점 기록을 처음부터 다시 돌린 값으로 채운다.
    """
    times = [at for at, _ in history]
    start = max(_as_utc(current.last_reviewed_at or created_at), created_at)
    if times and times[-1] > start + _SAME_REVIEW:
        # 지금 상태가 마지막 채점보다 오래됐다 — 기록과 안 맞는다. 마지막 채점 뒤만 믿는다.
        return [(times[-1], current)]

    chain = [(start, current)]
    state, at = current, start
    # history[:i] — 지금 보는 상태를 만든 채점보다 앞선 기록
    i = bisect_left(times, at - _SAME_REVIEW)
    while (before := _undo_good(state, config)) is not None:
        previous = history[i - 1] if i > 0 else None
        if before.repetitions == 0:
            # 이번 연속 성공 전 — 새 카드 · 학습 단계 · 막 틀린 카드라 외운 카드가 아니었다.
            # 언제부터였는지는 바로 앞 기록(없으면 카드가 생긴 때)까지만 안다.
            since = previous[0] if previous is not None else created_at
            chain.append((max(since, created_at), before))
            break
        if previous is not None and previous[1] == "good":
            since, i = previous[0], i - 1
        else:
            since = at - timedelta(days=before.interval_days)
            if previous is not None and since <= previous[0]:
                break  # 그 사이에 "모름"이 기록돼 있다 — 앞뒤가 안 맞으니 여기까지만.
        before = replace(
            before,
            last_reviewed_at=since,
            due_at=since + timedelta(days=before.interval_days),
        )
        if since <= created_at:
            chain.append((created_at, before))
            break
        chain.append((since, before))
        state, at = before, since
    chain.reverse()
    return chain


def mastery_history(
    session: Session,
    user_id: str,
    days: int,
    tz_offset_minutes: int = 0,
) -> dict[str, list[tuple[str, int, int, int, dict[int, int]]]]:
    """단어장별 날짜별 (OK 카드 수, 전체 카드 수, 장기 기억 카드 수, 기준별 카드 수).
    통계 화면의 암기율 곡선과 메인의 기억 곡선이 쓴다.
    기준별 카드 수는 MEMORY_SPANS의 N마다 다음 복습까지 N일 이상 남은 OK 카드 수다
    — 메인의 장기 기억 곡선에서 기준을 바꿔 볼 때 다시 묻지 않게 한 번에 보낸다.

    지난 암기율은 저장해 두지 않았다. 그날 밤 카드 상태를 이렇게 되살린다.
    1. **지금 카드 상태에서 거꾸로**(_states_backward) — 마지막 복습 뒤로는 지금
       상태 그대로, 그 앞은 연속으로 맞힌 횟수만큼 "외움"을 되돌린다. 앱이 채점
       기록 없이 동기화한 카드도 지금 상태는 정확하니 그 앞을 이어서 되짚을 수 있다.
    2. 거꾸로 닿지 않는 더 이른 날("모름" 앞 등)은 review_logs의 채점을 처음부터
       다시 돌린 값(SM-2 재생)으로 채운다.
    처음에는 2만 썼는데, 앱이 기록 없이 올린 복습이 빠져 간격이 짧게 나왔다 —
    장기 기억이 지난날 내내 0 근처였다가 오늘만 튀었다.
    OK 기준은 book_summaries와 같다 — 간격 1일 이상이고 너무 밀리지 않은 카드.
    장기 기억은 그중 간격이 한 달(LONG_TERM_DAYS) 이상인 카드 — 암기 단계의 1달+ 칸.

    - 그날 끝(로컬 자정 직전)의 상태로 센다. **오늘은 지금 카드 상태**를 그대로
      써서 막대 · 단어장 화면의 암기율과 마지막 점이 반드시 같다.
    - 그날 아직 없던 카드(created_at 이후)는 분모에도 넣지 않는다.
    - 되짚기 · 재생에는 지금의 복습 흐름 설정을 쓴다. 설정을 바꾼 적이 있거나,
      기록 없는 복습을 늦게 · 일찍 했으면 지난날 값이 실제와 조금 다를 수 있다.

    지워진 단어 · 노트 · 카드는 뺀다. 카드가 하나도 없던 날은 보내지 않는다.
    """
    offset = timedelta(minutes=tz_offset_minutes)
    now = utc_now()
    today_local = (now + offset).date()
    dates = [today_local - timedelta(days=i) for i in range(days - 1, -1, -1)]
    # 날마다 상태를 볼 시각 — 그날 로컬 자정 직전(UTC). 오늘은 따로 센다.
    checkpoints = [
        datetime.combine(d + timedelta(days=1), time.min, tzinfo=timezone.utc)
        - offset
        - timedelta(microseconds=1)
        for d in dates[:-1]
    ]

    book_of: dict[str, str] = {}
    for word_id, book_id in session.execute(
        select(WordModel.id, WordModel.word_book_id).where(
            WordModel.user_id == user_id, WordModel.is_deleted.is_(False)
        )
    ):
        book_of[f"w:{word_id}"] = book_id
    for note_id, book_id in session.execute(
        select(ClozeNoteModel.id, ClozeNoteModel.word_book_id).where(
            ClozeNoteModel.user_id == user_id, ClozeNoteModel.is_deleted.is_(False)
        )
    ):
        book_of[f"n:{note_id}"] = book_id

    cards: dict[str, tuple[str, datetime, Sm2State, datetime | None]] = {}
    for (
        card_id,
        word_id,
        note_id,
        created_at,
        ease,
        interval,
        repetitions,
        lapses,
        due_at,
        reviewed_at,
        learning_step,
    ) in session.execute(
        select(
            CardModel.id,
            CardModel.word_id,
            CardModel.note_id,
            CardModel.created_at,
            CardModel.srs_ease_factor,
            CardModel.srs_interval_days,
            CardModel.srs_repetitions,
            CardModel.srs_lapses,
            CardModel.srs_due_at,
            CardModel.srs_last_reviewed_at,
            CardModel.srs_learning_step,
        ).where(CardModel.user_id == user_id, CardModel.is_deleted.is_(False))
    ):
        book_id = book_of.get(f"w:{word_id}") or book_of.get(f"n:{note_id}")
        if book_id is None:
            continue
        created = _as_utc(created_at)
        current = Sm2State(
            ease_factor=ease,
            interval_days=interval,
            repetitions=repetitions,
            lapses=lapses,
            due_at=_as_utc(due_at) if due_at is not None else created,
            last_reviewed_at=_as_utc(reviewed_at) if reviewed_at is not None else None,
            learning_step=learning_step,
        )
        cards[card_id] = (book_id, created, current, due_at)

    # 카드별 채점 기록, 받은 순서대로. 카드 도입 전 기록은 recognition 카드다.
    grades: dict[str, list[tuple[datetime, str]]] = {}
    for card_id, word_id, grade_value, created_at in session.execute(
        select(
            ReviewLogModel.card_id,
            ReviewLogModel.word_id,
            ReviewLogModel.grade,
            ReviewLogModel.created_at,
        )
        .where(ReviewLogModel.user_id == user_id)
        .order_by(ReviewLogModel.created_at)
    ):
        key = card_id or card_id_for(word_id, "recognition")
        if key in cards:
            grades.setdefault(key, []).append((_as_utc(created_at), grade_value))

    config = load_step_config(session, user_id)
    ok = [dict[str, int]() for _ in dates]
    total = [dict[str, int]() for _ in dates]
    long_term = [dict[str, int]() for _ in dates]
    spans = [dict[str, dict[int, int]]() for _ in dates]

    def count_spans(i: int, book_id: str, interval: int) -> None:
        bucket = spans[i].setdefault(book_id, {})
        for span in MEMORY_SPANS:
            if interval >= span:
                bucket[span] = bucket.get(span, 0) + 1

    for card_id, (book_id, created_at, current, due_now) in cards.items():
        interval_now = current.interval_days
        state = Sm2State(
            ease_factor=2.5, interval_days=0, repetitions=0, lapses=0, due_at=created_at
        )
        history = grades.get(card_id, [])
        backward = _states_backward(current, created_at, history, config)
        backward_from = [since for since, _ in backward]
        step = 0
        for i, checkpoint in enumerate(checkpoints):
            if created_at > checkpoint:
                continue
            while step < len(history) and history[step][0] <= checkpoint:
                reviewed_at, grade_value = history[step]
                state = grade(state, grade_value, reviewed_at, config).state  # type: ignore[arg-type]
                step += 1
            at_checkpoint = state
            known = bisect_right(backward_from, checkpoint)
            if known > 0:
                at_checkpoint = backward[known - 1][1]
            total[i][book_id] = total[i].get(book_id, 0) + 1
            if at_checkpoint.interval_days >= 1 and not _is_stale(
                at_checkpoint.interval_days, at_checkpoint.due_at, checkpoint
            ):
                ok[i][book_id] = ok[i].get(book_id, 0) + 1
                count_spans(i, book_id, at_checkpoint.interval_days)
                if at_checkpoint.interval_days >= LONG_TERM_DAYS:
                    long_term[i][book_id] = long_term[i].get(book_id, 0) + 1

        # 오늘 — 지금 카드 상태
        last = len(dates) - 1
        total[last][book_id] = total[last].get(book_id, 0) + 1
        if interval_now >= 1 and not _is_stale(interval_now, due_now, now):
            ok[last][book_id] = ok[last].get(book_id, 0) + 1
            count_spans(last, book_id, interval_now)
            if interval_now >= LONG_TERM_DAYS:
                long_term[last][book_id] = long_term[last].get(book_id, 0) + 1

    result: dict[str, list[tuple[str, int, int, int, dict[int, int]]]] = {}
    for i, d in enumerate(dates):
        for book_id, count in total[i].items():
            by_span = spans[i].get(book_id, {})
            result.setdefault(book_id, []).append(
                (
                    d.isoformat(),
                    ok[i].get(book_id, 0),
                    count,
                    long_term[i].get(book_id, 0),
                    {span: by_span.get(span, 0) for span in MEMORY_SPANS},
                )
            )
    return result


def daily_added_counts(
    session: Session,
    user_id: str,
    days: int | None = None,
    tz_offset_minutes: int = 0,
) -> list[tuple[str, int]]:
    """날짜별로 추가한 항목 수. 단어와 빈칸 노트를 함께 센다.

    **날짜 묶기를 SQL에 맡기지 않는다** — 테스트는 SQLite, 운영은 Postgres라
    날짜 함수 문법이 다르고 그 차이는 테스트에서 안 잡힌다(마이그레이션 0012 사고).

    저장은 UTC지만 사용자에게 "며칠에 추가했나"는 **로컬 날짜**다. 그래서 분 단위
    시차를 받아 더한 뒤 자른다. 자정 무렵 추가한 항목이 하루씩 어긋나는 것을 막는다.

    개수가 0인 날은 보내지 않는다 — 빈 날짜 채우기는 "오늘"을 아는 클라이언트 몫이다.
    """
    offset = timedelta(minutes=tz_offset_minutes)

    created: list[datetime] = []
    created.extend(
        session.scalars(
            select(WordModel.created_at).where(
                WordModel.user_id == user_id, WordModel.is_deleted.is_(False)
            )
        )
    )
    created.extend(
        session.scalars(
            select(ClozeNoteModel.created_at).where(
                ClozeNoteModel.user_id == user_id,
                ClozeNoteModel.is_deleted.is_(False),
            )
        )
    )

    floor = None
    if days is not None:
        today_local = (utc_now() + offset).date()
        floor = today_local - timedelta(days=days - 1)

    counts: dict[str, int] = {}
    for value in created:
        local_date = (_as_utc(value) + offset).date()
        if floor is not None and local_date < floor:
            continue
        key = local_date.isoformat()
        counts[key] = counts.get(key, 0) + 1

    return sorted(counts.items())


def daily_reviewed_counts(
    session: Session,
    user_id: str,
    days: int,
    tz_offset_minutes: int = 0,
) -> list[tuple[str, int, int]]:
    """날짜별 (복습한 카드 수, 넘긴 횟수). 통계 화면의 "복습한 단어" 막대가 쓴다.

    카드 수는 **같은 카드를 하루에 여러 번 채점해도 1개다.** 학습 단계에서
    1분 · 10분 뒤 다시 보면 채점이 여러 번 남는데, "몇 개를 봤나"를 보여준다.
    넘긴 횟수는 채점 기록을 그대로 센다 — "얼마나 했나". 화면이 둘 중 하나를
    고른다. 같은 기록을 한 번 읽어 둘 다 세므로 따로 부를 때보다 가볍다.

    날짜는 daily_added_counts와 같이 로컬 날짜로 묶고, 묶기는 파이썬에서 한다.
    다만 기간 하한은 SQL에 건다 — review_logs는 오래 쓸수록 쌓이기만 해서,
    (user_id, created_at) 인덱스로 최근 것만 읽어야 한다.

    0개인 날은 보내지 않는다.
    """
    offset = timedelta(minutes=tz_offset_minutes)
    today_local = (utc_now() + offset).date()
    floor = today_local - timedelta(days=days - 1)
    # 로컬 자정을 UTC로 바꾼 시각부터 읽는다.
    since = datetime.combine(floor, time.min, tzinfo=timezone.utc) - offset

    seen: set[tuple[str, str]] = set()
    cards: dict[str, int] = {}
    reviews: dict[str, int] = {}
    for created_at, card_id, word_id in session.execute(
        select(
            ReviewLogModel.created_at, ReviewLogModel.card_id, ReviewLogModel.word_id
        ).where(
            ReviewLogModel.user_id == user_id, ReviewLogModel.created_at >= since
        )
    ):
        key = (_as_utc(created_at) + offset).date().isoformat()
        reviews[key] = reviews.get(key, 0) + 1
        # 카드 도입 전 기록은 card_id가 없어 단어로 센다.
        card = card_id or word_id
        if (key, card) in seen:
            continue
        seen.add((key, card))
        cards[key] = cards.get(key, 0) + 1

    return [(key, cards[key], reviews[key]) for key in sorted(cards)]


def upsert_card(
    session: Session, user_id: str, payload: "CardPayload"
) -> tuple[CardModel, int | None]:
    """앱이 동기화로 올린 카드를 반영한다. 충돌 규칙은 단어와 같다(updated_at 최신 우선).

    recognition 카드는 결과를 단어 행에도 복사한다. 웹의 암기율이 아직
    words.srs_interval_days를 읽기 때문이다 — 그쪽을 카드로 옮기면 지운다.
    """
    entity = session.get(CardModel, {"id": payload.id, "user_id": user_id})
    if entity is not None and not _is_newer(payload.updated_at, entity.updated_at):
        return entity, None

    if entity is None:
        entity = CardModel(user_id=user_id, **payload.model_dump())
        session.add(entity)
    else:
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(entity, field, value)

    session.flush()

    if entity.kind == "recognition":
        word = session.get(WordModel, {"id": entity.word_id, "user_id": user_id})
        if word is not None:
            word.srs_ease_factor = entity.srs_ease_factor
            word.srs_interval_days = entity.srs_interval_days
            word.srs_repetitions = entity.srs_repetitions
            word.srs_lapses = entity.srs_lapses
            word.srs_due_at = entity.srs_due_at
            word.srs_last_reviewed_at = entity.srs_last_reviewed_at
            word.srs_learning_step = entity.srs_learning_step

    return entity, _new_change(session, user_id, "card", payload.id)


def delete_card(
    session: Session, user_id: str, card_id: str
) -> tuple[CardModel | None, int | None]:
    entity = session.get(CardModel, {"id": card_id, "user_id": user_id})
    if entity is None:
        return None, None
    if entity.is_deleted:
        return entity, None
    entity.is_deleted = True
    entity.updated_at = utc_now()
    session.flush()
    return entity, _new_change(session, user_id, "card", card_id)


def sync_cards_for_note(session: Session, user_id: str, note: ClozeNoteModel) -> None:
    """빈칸 노트의 카드를 텍스트에 맞춘다.

    **노트 하나가 카드 한 장이다.** 빈칸이 셋이어도 한 번에 묻는다 — 한 문장의
    빈칸들은 대개 같이 떠올려야 하는 것이고, 앞 빈칸의 답이 뒤 빈칸의 문맥이 된다.
    (예전에는 번호마다 카드를 따로 만들었다. 안키의 cloze와 같은 방식이었는데,
    "각 빈칸에 알맞은 용어를 쓰시오" 같은 한 문제가 카드 여러 장으로 쪼개졌다.)

    빈칸이 하나도 없으면 물을 게 없으므로 카드도 없다.
    """
    wanted = not note.is_deleted and cloze_count(note.text) > 0
    kind = "cloze"

    existing = list(
        session.scalars(
            select(CardModel).where(
                CardModel.user_id == user_id, CardModel.note_id == note.id
            )
        )
    )
    card = next((value for value in existing if value.kind == kind), None)

    touched: list[str] = []

    if wanted:
        if card is None:
            session.add(
                CardModel(
                    id=card_id_for(note.id, kind),
                    user_id=user_id,
                    source_type="cloze",
                    note_id=note.id,
                    kind=kind,
                    srs_due_at=note.created_at,
                    created_at=note.created_at,
                    updated_at=note.updated_at,
                )
            )
            touched.append(card_id_for(note.id, kind))
        elif card.is_deleted:
            card.is_deleted = False
            card.updated_at = note.updated_at
            touched.append(card.id)

    # 번호별 카드를 쓰던 시절에 만들어진 c1·c2 …도 여기서 정리된다.
    for value in existing:
        stale = value.kind != kind or not wanted
        if stale and not value.is_deleted:
            value.is_deleted = True
            value.updated_at = note.updated_at
            touched.append(value.id)

    session.flush()
    for card_id in touched:
        _new_change(session, user_id, "card", card_id)


def upsert_cloze_note(
    session: Session, user_id: str, payload: "ClozeNotePayload"
) -> tuple[ClozeNoteModel, int | None]:
    entity = session.get(ClozeNoteModel, {"id": payload.id, "user_id": user_id})
    if entity is not None and not _is_newer(payload.updated_at, entity.updated_at):
        return entity, None

    if entity is None:
        entity = ClozeNoteModel(user_id=user_id, **payload.model_dump())
        session.add(entity)
    else:
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(entity, field, value)

    session.flush()
    sync_cards_for_note(session, user_id, entity)
    return entity, _new_change(session, user_id, "cloze_note", payload.id)


def set_cloze_note_bookmark(
    session: Session, user_id: str, word_book_id: str, note_id: str, value: bool
) -> tuple[ClozeNoteModel | None, int | None]:
    """노트 저장(즐겨찾기)만 바꾼다. 테스트 화면의 저장 버튼이 쓴다.

    updated_at을 올리고 변경 기록을 남긴다 — 다른 기기가 동기화로 받아 가게.
    값이 같으면 아무것도 쓰지 않는다. 없거나 지웠거나 다른 단어장의 노트면 None.
    """
    entity = session.get(ClozeNoteModel, {"id": note_id, "user_id": user_id})
    if entity is None or entity.is_deleted or entity.word_book_id != word_book_id:
        return None, None
    if entity.is_bookmarked == value:
        return entity, None
    entity.is_bookmarked = value
    entity.updated_at = utc_now()
    session.flush()
    return entity, _new_change(session, user_id, "cloze_note", note_id)


def delete_cloze_note(
    session: Session, user_id: str, note_id: str
) -> tuple[ClozeNoteModel | None, int | None]:
    entity = session.get(ClozeNoteModel, {"id": note_id, "user_id": user_id})
    if entity is None:
        return None, None
    if entity.is_deleted:
        return entity, None
    entity.is_deleted = True
    entity.updated_at = utc_now()
    session.flush()
    sync_cards_for_note(session, user_id, entity)
    return entity, _new_change(session, user_id, "cloze_note", note_id)


def list_cloze_notes(
    session: Session, user_id: str, word_book_id: str
) -> list[ClozeNoteModel]:
    return list(
        session.scalars(
            select(ClozeNoteModel)
            .where(
                ClozeNoteModel.user_id == user_id,
                ClozeNoteModel.word_book_id == word_book_id,
                ClozeNoteModel.is_deleted.is_(False),
            )
            .order_by(ClozeNoteModel.created_at)
        )
    )


def sync_cards_for_book(session: Session, user_id: str, word_book_id: str) -> None:
    """단어장의 카드 종류가 바뀌었을 때 그 안의 단어를 전부 맞춘다."""
    words = session.scalars(
        select(WordModel).where(
            WordModel.user_id == user_id,
            WordModel.word_book_id == word_book_id,
            WordModel.is_deleted.is_(False),
        )
    )
    for word in words:
        sync_cards_for_word(session, user_id, word)


# ==================== 하루 한도 ====================
#
# 단어를 만들면 srs_due_at = created_at이라 그 순간 전부 복습 대상이 된다.
# 팩으로 300개를 받으면 300개가 오늘 due로 잡히고, 사용자는 "300개 밀렸다"는
# 압박만 받는다. 안키는 이걸 신규 카드 한도로 막는다 — 하루 20개씩 꺼내 쓴다.
#
# 신규/복습을 가르는 기준은 srs_last_reviewed_at이다. null이면 한 번도 채점하지
# 않은 "새 카드"다. 컬럼을 새로 만들 필요가 없다.

KST = timezone(timedelta(hours=9))

# 기본은 **한도 없음**이다.
#
# 원래 목적은 복습 폭발을 막는 것이다 — 하루에 새 단어 100개를 배우면 며칠 뒤
# 복습이 수백 개로 불어난다. 하지만 기본으로 걸어두니 "방금 추가한 단어를 바로
# 못 푸는" 일이 생겼다. 조절이 필요한 사람이 켜는 기능으로 둔다.
DEFAULT_NEW_LIMIT = 9999
DEFAULT_REVIEW_LIMIT = 9999


def _today_start_utc() -> datetime:
    """오늘(KST) 자정을 UTC 절대시각으로. 퀘스트와 같은 날짜 경계를 쓴다."""
    now_kst = datetime.now(KST)
    return datetime.combine(now_kst.date(), time.min, tzinfo=KST).astimezone(timezone.utc)


def _daily_limits(session: Session, user_id: str) -> tuple[int, int]:
    progress = session.get(UserProgressModel, user_id)
    if progress is None:
        return DEFAULT_NEW_LIMIT, DEFAULT_REVIEW_LIMIT
    return (
        progress.daily_new_limit
        if progress.daily_new_limit is not None
        else DEFAULT_NEW_LIMIT,
        progress.daily_review_limit
        if progress.daily_review_limit is not None
        else DEFAULT_REVIEW_LIMIT,
    )


def _consumed_today(session: Session, user_id: str) -> tuple[int, int]:
    """오늘 쓴 몫 (신규, 복습).

    신규는 "오늘 처음 채점된 단어 수"다 — review_logs에서 단어별 첫 기록이
    오늘인 것을 센다. 복습은 오늘 전체 채점 수에서 그만큼을 뺀 값이다.
    """
    start = _today_start_utc()

    first_seen = (
        select(
            ReviewLogModel.word_id,
            func.min(ReviewLogModel.created_at).label("first_at"),
        )
        .where(ReviewLogModel.user_id == user_id)
        .group_by(ReviewLogModel.word_id)
        .subquery()
    )
    new_used = session.scalar(
        select(func.count())
        .select_from(first_seen)
        .where(first_seen.c.first_at >= start)
    ) or 0

    total_today = session.scalar(
        select(func.count()).where(
            ReviewLogModel.user_id == user_id,
            ReviewLogModel.created_at >= start,
        )
    ) or 0

    return new_used, max(0, total_today - new_used)


def _parse_steps(raw: str | None) -> tuple[int, ...]:
    """"0,10" → (0, 10). 공백·쉼표 아무거나 허용하고 잘못된 값은 버린다.

    설정 화면에서 손으로 치는 값이라 관대하게 읽는다. 음수만 버리고 **0은 남긴다** —
    0은 "즉시"라는 뜻이고, 모름을 누른 카드를 기다리지 않고 다음 세션에 바로
    내보내는 데 쓴다.
    """
    if not raw:
        return ()
    out: list[int] = []
    for chunk in raw.replace(",", " ").split():
        try:
            minutes = int(chunk)
        except ValueError:
            continue
        if minutes >= 0:
            out.append(minutes)
    return tuple(out)


# 컬럼이 null이면(= 한 번도 설정한 적 없으면) 이 값을 쓴다.
#
# 안키 기본값은 `1m 10m`인데 첫 단계를 0으로 바꿨다. 안키는 모름을 누른 카드를
# 같은 세션의 큐 뒤로 돌려보내서 1분이 "순서"로 쓰이지만, 우리는 채점한 카드를
# 세션에서 빼기 때문에 1분이 그대로 "대기 시간"이 된다. 틀린 걸 바로 다시 보려고
# 테스트를 다시 시작해도 1분 동안 안 나왔다.
#
# 0은 모름에만 걸린다 — 알고있음은 언제나 **다음** 단계를 쓰므로 새 카드를 맞히면
# 10분, 그다음은 졸업이다.
DEFAULT_LEARNING_STEPS = (0, 10)
DEFAULT_RELEARNING_STEPS = (0,)


def steps_or_default(raw: str | None, default: tuple[int, ...]) -> tuple[int, ...]:
    """null과 빈 문자열을 구분한다.

    - null  = 설정한 적 없음 → 기본값
    - ""    = 사용자가 일부러 비움 → 단계 없이 바로 일 단위로
    """
    if raw is None:
        return default
    return _parse_steps(raw)


def load_step_config(session: Session, user_id: str) -> StepConfig:
    """저장된 복습 흐름 설정. 설정한 적 없으면 안키 기본값."""
    progress = session.get(UserProgressModel, user_id)
    if progress is None:
        return StepConfig(
            learning_steps=DEFAULT_LEARNING_STEPS,
            relearning_steps=DEFAULT_RELEARNING_STEPS,
            graduating_interval_days=1,
        )
    return StepConfig(
        learning_steps=steps_or_default(progress.learning_steps, DEFAULT_LEARNING_STEPS),
        relearning_steps=steps_or_default(
            progress.relearning_steps, DEFAULT_RELEARNING_STEPS
        ),
        graduating_interval_days=progress.graduating_interval_days or 1,
    )


def _book_of_sources(session: Session, user_id: str) -> dict[str, str]:
    """카드의 출처 id → 단어장 id. 단어와 빈칸 노트를 한 표로 합친다.

    **지운 단어장의 것은 뺀다.** 여기 없는 카드는 출제되지 않는다. 단어장을
    지울 때 안의 항목도 지우지만, 앱이 오프라인에서 만든 항목이 단어장 삭제
    뒤에 늦게 올라오면 살아 있는 채로 남는다.
    """
    live_books = select(WordBookModel.id).where(
        WordBookModel.user_id == user_id, WordBookModel.is_deleted.is_(False)
    )
    mapping = {
        row[0]: row[1]
        for row in session.execute(
            select(WordModel.id, WordModel.word_book_id).where(
                WordModel.user_id == user_id,
                WordModel.is_deleted.is_(False),
                WordModel.word_book_id.in_(live_books),
            )
        )
    }
    mapping.update(
        {
            row[0]: row[1]
            for row in session.execute(
                select(ClozeNoteModel.id, ClozeNoteModel.word_book_id).where(
                    ClozeNoteModel.user_id == user_id,
                    ClozeNoteModel.is_deleted.is_(False),
                    ClozeNoteModel.word_book_id.in_(live_books),
                )
            )
        }
    )
    return mapping


def _consumed_today_by_book(
    session: Session, user_id: str, book_of: dict[str, str]
) -> dict[str, tuple[int, int]]:
    """오늘 쓴 몫을 단어장별로. (신규, 복습)

    한도를 단어장별로 적용하므로 소비량도 단어장별로 세야 한다 —
    안키의 덱별 한도와 같은 구조다.
    """
    start = _today_start_utc()

    first_seen = (
        select(
            ReviewLogModel.card_id,
            func.min(ReviewLogModel.created_at).label("first_at"),
        )
        .where(ReviewLogModel.user_id == user_id)
        .group_by(ReviewLogModel.card_id)
        .subquery()
    )
    new_card_ids = {
        row[0]
        for row in session.execute(
            select(first_seen.c.card_id).where(first_seen.c.first_at >= start)
        )
        if row[0]
    }

    used: dict[str, list[int]] = {}
    rows = session.execute(
        select(ReviewLogModel.card_id, CardModel.word_id, CardModel.note_id)
        .join(
            CardModel,
            (CardModel.id == ReviewLogModel.card_id)
            & (CardModel.user_id == ReviewLogModel.user_id),
        )
        .where(
            ReviewLogModel.user_id == user_id,
            ReviewLogModel.created_at >= start,
        )
    )
    for card_id, word_id, note_id in rows:
        book_id = book_of.get(word_id or "") or book_of.get(note_id or "")
        if book_id is None:
            continue
        bucket = used.setdefault(book_id, [0, 0])
        if card_id in new_card_ids:
            bucket[0] += 1
        else:
            bucket[1] += 1

    return {book_id: (value[0], value[1]) for book_id, value in used.items()}


def _due_base(user_id: str):
    """출제 대상 카드의 공통 조건. 단어가 지워졌으면 카드도 지워지므로 카드만 본다."""
    return (
        CardModel.user_id == user_id,
        CardModel.is_deleted.is_(False),
        CardModel.srs_due_at <= utc_now(),
    )


def select_due_cards(
    session: Session,
    user_id: str,
    limit: int | None = None,
    book_ids: list[str] | None = None,
) -> list[CardModel]:
    """오늘 낼 수 있는 카드.

    **하루 한도는 단어장별로 적용한다** — 안키의 덱별 한도와 같다. 전역으로 걸면
    먼저 만든 단어장이 몫을 다 가져가고, 방금 단어를 넣은 단어장은 0개가 된다.

    복습 카드를 먼저(오래 밀린 순), 남은 자리에 새 카드를 채운다.
    """
    new_limit, review_limit = _daily_limits(session, user_id)
    book_of = _book_of_sources(session, user_id)
    used = _consumed_today_by_book(session, user_id, book_of)

    wanted = set(book_ids) if book_ids else None

    due_cards = list(
        session.scalars(
            select(CardModel)
            .where(*_due_base(user_id))
            .order_by(CardModel.srs_due_at.asc(), CardModel.created_at.asc())
        )
    )

    per_book: dict[str, list[CardModel]] = {}
    for card in due_cards:
        book_id = book_of.get(card.word_id or "") or book_of.get(card.note_id or "")
        if book_id is None:
            continue
        if wanted is not None and book_id not in wanted:
            continue
        per_book.setdefault(book_id, []).append(card)

    picked: list[CardModel] = []
    for book_id, cards in per_book.items():
        new_used, review_used = used.get(book_id, (0, 0))
        review_quota = max(0, review_limit - review_used)
        new_quota = max(0, new_limit - new_used)

        reviews = [c for c in cards if c.srs_last_reviewed_at is not None]
        news = [c for c in cards if c.srs_last_reviewed_at is None]

        picked.extend(reviews[:review_quota])
        picked.extend(news[:new_quota])

    picked.sort(key=lambda card: (card.srs_due_at, card.created_at))

    return picked[:limit] if limit is not None else picked


def count_due_cards(
    session: Session, user_id: str, book_ids: list[str] | None = None
) -> dict[str, int]:
    """오늘 낼 수 있는 카드 수를 단어장별로 센다.

    select_due_cards와 같은 규칙이어야 한다 — 화면의 숫자와 실제 출제량이
    다르면 사용자는 어느 쪽도 믿지 않는다. 한도가 단어장별이므로 이 숫자도
    "그 단어장만 고르면 몇 개를 할 수 있나"와 같은 뜻이다.
    """
    cards = select_due_cards(session, user_id, book_ids=book_ids)
    if not cards:
        return {}

    book_of = _book_of_sources(session, user_id)
    counts: dict[str, int] = {}
    for card in cards:
        book_id = book_of.get(card.word_id or "") or book_of.get(card.note_id or "")
        if book_id is None:
            continue
        counts[book_id] = counts.get(book_id, 0) + 1
    return counts


def apply_review_grades(
    session: Session, user_id: str, items: list[ReviewGradeItem]
) -> tuple[int, int, int]:
    """채점 묶음을 반영한다. (applied, skipped, missing)

    웹 테스트는 카드를 한 장씩 보내지 않고 세션이 끝날 때 모아서 보낸다
    (docs/ARCHITECTURE.md §4.5). 그래서 여기가 여러 건을 한 트랜잭션으로 받는다.

    **같은 요청을 두 번 받아도 결과가 같아야 한다.** 응답이 끊겨 클라이언트가
    재전송하는 일이 실제로 생기는데, good이 두 번 반영되면 repetitions가 2 올라가고
    복습 간격이 실제보다 훨씬 길어진다. 사용자는 단어가 한참 안 나오는 이유를 모른다.
    이미 기록된 id를 먼저 걸러내는 게 그래서 첫 단계다.

    SM-2 계산에는 클라이언트가 보낸 reviewed_at이 아니라 **서버 수신 시각**을 쓴다.
    기기 시계를 미래로 돌려 간격을 늘리는 걸 막는다. 간격이 일 단위라 세션이 몇 분
    걸려도 결과는 같다.
    """
    if not items:
        return 0, 0, 0

    now = utc_now()
    config = load_step_config(session, user_id)

    # 1. 이미 처리한 id 걸러내기
    seen = set(
        session.scalars(
            select(ReviewLogModel.id).where(
                ReviewLogModel.user_id == user_id,
                ReviewLogModel.id.in_([item.id for item in items]),
            )
        )
    )

    applied = 0
    skipped = 0
    missing = 0

    for item in items:
        if item.id in seen:
            skipped += 1
            continue
        # 한 요청 안에 같은 id가 두 번 들어온 경우도 막는다.
        seen.add(item.id)

        # 카드를 찾는다. card_id를 안 보낸 클라이언트(앱)는 아직 단어 단위로
        # 채점하므로 recognition 카드로 본다 — 동기화 전환 전까지의 다리다.
        card_id = item.card_id or card_id_for(item.word_id, "recognition")
        card = session.get(CardModel, (card_id, user_id))
        if card is None or card.is_deleted:
            missing += 1
            continue

        # 빈칸 카드에는 단어가 없다. 단어 카드일 때만 단어를 확인한다.
        word = (
            session.get(WordModel, (card.word_id, user_id))
            if card.word_id is not None
            else None
        )
        if card.word_id is not None and (word is None or word.is_deleted):
            missing += 1
            continue

        # 2. 카드의 srs_* 컬럼을 Sm2State로 묶어 계산한다
        result = grade(
            Sm2State(
                ease_factor=card.srs_ease_factor,
                interval_days=card.srs_interval_days,
                repetitions=card.srs_repetitions,
                lapses=card.srs_lapses,
                due_at=card.srs_due_at,
                last_reviewed_at=card.srs_last_reviewed_at,
                learning_step=card.srs_learning_step,
            ),
            item.grade,
            now,
            config,
        )

        # 3. 결과를 카드에 되쓴다
        card.srs_ease_factor = result.state.ease_factor
        card.srs_interval_days = result.state.interval_days
        card.srs_repetitions = result.state.repetitions
        card.srs_lapses = result.state.lapses
        card.srs_due_at = result.state.due_at
        card.srs_last_reviewed_at = result.state.last_reviewed_at
        card.srs_learning_step = result.state.learning_step
        card.updated_at = now

        # 앱은 아직 단어 단위로 동기화한다. recognition 카드의 결과를 단어에도
        # 복사해 두 경로가 같은 값을 보게 한다. 앱이 카드로 넘어오면 지운다.
        if card.kind == "recognition" and word is not None:
            word.srs_ease_factor = result.state.ease_factor
            word.srs_interval_days = result.state.interval_days
            word.srs_repetitions = result.state.repetitions
            word.srs_lapses = result.state.lapses
            word.srs_due_at = result.state.due_at
            word.srs_last_reviewed_at = result.state.last_reviewed_at
            word.srs_learning_step = result.state.learning_step
            word.memorization_status = result.memorization_status
            word.updated_at = now
            _new_change(session, user_id, "word", word.id)

        session.add(
            ReviewLogModel(
                id=item.id,
                user_id=user_id,
                # 빈칸 카드는 단어가 없다 — 기록에는 출처 id를 남긴다.
                word_id=card.word_id or card.note_id or card.id,
                card_id=card.id,
                grade=item.grade,
                reviewed_at=item.reviewed_at,
                created_at=now,
            )
        )
        applied += 1

    return applied, skipped, missing


# ==================== 단어 묶음 담기 ====================
#
# 단어 다운로드의 "내 단어장에 담기". 단어장 생성 · 단어 추가 · 담은 기록을
# 한 트랜잭션으로 한다. 커밋은 라우트가 하고, 중간에 예외가 나면 세션이
# 닫히면서 전부 되돌아간다 — 반쪽짜리 단어장이 남지 않는다.


class WordBookNotFoundError(Exception):
    """기존 단어장에 담으려는데 그 단어장이 없다 (삭제됐거나 남의 것)."""


class WordBookAlreadyExistsError(Exception):
    """새 단어장으로 담으려는데 같은 ID의 단어장이 이미 있다."""


def import_pack(
    session: Session, user_id: str, payload: PackImportRequest
) -> tuple[PackImportModel, bool]:
    """묶음을 단어장에 담는다. (기록, 이번에 새로 담았는지)

    **같은 id로 다시 오면 아무것도 하지 않고 처음 기록을 돌려준다.** 응답이
    끊겨 클라이언트가 재전송해도 단어가 두 번 들어가지 않는다. 사용자가 같은
    묶음을 일부러 다시 담으면 새 id라 그대로 추가된다 — 막지 않고 화면이
    경고만 한다.

    단어장 · 단어는 기존 upsert를 그대로 쓴다. 카드 생성과 동기화 기록(앱이
    sync/pull로 받는 것)이 거기서 같이 처리된다.
    """
    existing = session.get(PackImportModel, {"id": payload.id, "user_id": user_id})
    if existing is not None:
        return existing, False

    if payload.word_book is not None:
        # 새 단어장. 이미 있는 단어장을 "새 단어장"으로 덮어쓰지 않게 막는다 —
        # upsert는 updated_at만 새로우면 제목·폴더를 바꿔버린다.
        if session.get(WordBookModel, {"id": payload.word_book_id, "user_id": user_id}):
            raise WordBookAlreadyExistsError
        upsert_word_book(session, user_id, payload.word_book)
    else:
        book = session.get(WordBookModel, {"id": payload.word_book_id, "user_id": user_id})
        if book is None or book.is_deleted:
            raise WordBookNotFoundError

    for word in payload.words:
        upsert_word(session, user_id, word)

    record = PackImportModel(
        id=payload.id,
        user_id=user_id,
        pack_id=payload.pack_id,
        word_book_id=payload.word_book_id,
        word_count=len(payload.words),
        imported_at=utc_now(),
    )
    session.add(record)
    session.flush()
    return record, True


def list_pack_imports(session: Session, user_id: str) -> list[PackImportModel]:
    """담은 기록. 최근 순.

    **담은 단어장이 지워졌으면 뺀다.** 단어장을 지운 뒤에도 "이미 담았어요"가
    뜨면 사용자는 어디에 담았는지 찾을 수 없다.
    """
    return list(
        session.scalars(
            select(PackImportModel)
            .join(
                WordBookModel,
                (WordBookModel.id == PackImportModel.word_book_id)
                & (WordBookModel.user_id == PackImportModel.user_id),
            )
            .where(
                PackImportModel.user_id == user_id,
                WordBookModel.is_deleted.is_(False),
            )
            .order_by(PackImportModel.imported_at.desc())
        )
    )
