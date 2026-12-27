from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from dataclasses import asdict

from sqlalchemy.orm import Session

from ..core.auth import get_current_user_id
from ..core.database import get_session
from ..gamification.services import complete_quest_quietly
from ..models import (
    ClozeNoteModel,
    FolderModel,
    WordBookModel,
    WordModel,
)
from .schemas import (
    DailyAddedResponse,
    DailyReviewedResponse,
    MasteryHistoryResponse,
    MasteryPointResponse,
    FolderPayload,
    FolderResponse,
    ClozeFaceResponse,
    ClozeNoteBookmarkPayload,
    ClozeNotePayload,
    ClozeNoteResponse,
    ClozeSegmentResponse,
    DueCardResponse,
    GradePreviewResponse,
    PackImportRequest,
    PackImportResponse,
    ReviewDueCountResponse,
    ReviewDueResponse,
    ReviewGradesRequest,
    ReviewGradesResponse,
    WordBookPayload,
    WordBookResponse,
    WordBookSummaryResponse,
    WordPayload,
    WordResponse,
)
from .srs import Sm2State, preview
from .services import (
    WordBookAlreadyExistsError,
    WordBookNotFoundError,
    apply_review_grades,
    import_pack,
    list_pack_imports,
    daily_added_counts,
    daily_reviewed_counts,
    mastery_history,
    delete_folder,
    list_folders,
    upsert_folder,
    delete_word,
    delete_word_book,
    book_summaries,
    count_due_cards,
    delete_cloze_note,
    list_cloze_notes,
    set_cloze_note_bookmark,
    cloze_segments,
    render_cloze,
    load_step_config,
    select_due_cards,
    upsert_cloze_note,
    utc_now,
    list_word_books,
    list_words,
    upsert_word,
    upsert_word_book,
)

router = APIRouter(prefix="/v1", tags=["v1"])


def _get_word_book(session: Session, user_id: str, word_book_id: str) -> WordBookModel:
    entity = session.get(WordBookModel, {"id": word_book_id, "user_id": user_id})
    if entity is None or entity.is_deleted:
        raise HTTPException(status_code=404, detail="단어장을 찾을 수 없습니다.")
    return entity


def _get_word(session: Session, user_id: str, word_id: str) -> WordModel:
    entity = session.get(WordModel, {"id": word_id, "user_id": user_id})
    if entity is None or entity.is_deleted:
        raise HTTPException(status_code=404, detail="단어를 찾을 수 없습니다.")
    return entity


@router.get("/folders", response_model=list[FolderResponse])
def get_folders(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> list[FolderModel]:
    return list_folders(session, user_id)


@router.put("/folders/{folder_id}", response_model=FolderResponse)
def put_folder(
    folder_id: str,
    payload: FolderPayload,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> FolderModel:
    if folder_id != payload.id:
        raise HTTPException(status_code=400, detail="URL과 payload ID가 일치하지 않습니다.")
    entity, _ = upsert_folder(session, user_id, payload)
    session.commit()
    return entity


@router.delete("/folders/{folder_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_folder(
    folder_id: str,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> Response:
    """폴더와 **그 안의 단어장까지** 지운다. 화면이 미리 알려준다."""
    entity, _, _ = delete_folder(session, user_id, folder_id)
    if entity is None:
        raise HTTPException(status_code=404, detail="폴더를 찾을 수 없습니다.")
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/word-books", response_model=list[WordBookResponse])
def get_word_books(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> list[WordBookModel]:
    return list_word_books(session, user_id)


@router.put("/word-books/{word_book_id}", response_model=WordBookResponse)
def put_word_book(
    word_book_id: str,
    payload: WordBookPayload,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> WordBookModel:
    if word_book_id != payload.id:
        raise HTTPException(status_code=400, detail="URL과 payload ID가 일치하지 않습니다.")
    entity, _ = upsert_word_book(session, user_id, payload)
    session.commit()
    return entity


# ====================================== #
# [web] ✨ word-book delete routing✨ #
# param 
#   - user_id : Firebase Login Token 
#   - Depends가 뜻하는게 뭐지. Depends(get_current_user_id?)
# Success -> Return HTTP_204_NO_CONTENT # 
# ====================================== #

@router.delete("/word-books/{word_book_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_word_book(
    word_book_id: str,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> Response:
    # entity : 단어장 DB Raw 
    entity, _ = delete_word_book(session, user_id, word_book_id)
    # [Exception] 
    if entity is None:
        raise HTTPException(status_code=404, detail="단어장을 찾을 수 없습니다.")
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/word-books/{word_book_id}/words", response_model=list[WordResponse])
def get_words(
    word_book_id: str,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> list[WordModel]:
    _get_word_book(session, user_id, word_book_id)
    return list_words(session, user_id, word_book_id)


@router.put("/word-books/{word_book_id}/words/{word_id}", response_model=WordResponse)
def put_word(
    word_book_id: str,
    word_id: str,
    payload: WordPayload,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> WordModel:
    if word_id != payload.id or word_book_id != payload.word_book_id:
        raise HTTPException(status_code=400, detail="URL과 payload ID가 일치하지 않습니다.")
    _get_word_book(session, user_id, word_book_id)
    # 새 단어면 오늘 할 일 '단어 추가하기'를 했다고 남긴다(고치기는 아니다).
    is_new = not payload.is_deleted and session.get(
        WordModel, {"id": word_id, "user_id": user_id}
    ) is None
    entity, _ = upsert_word(session, user_id, payload)
    session.commit()
    if is_new:
        complete_quest_quietly(session, user_id, "add_word")
        session.refresh(entity)
    return entity


@router.delete(
    "/word-books/{word_book_id}/words/{word_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_word(
    word_book_id: str,
    word_id: str,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> Response:
    entity = _get_word(session, user_id, word_id)
    if entity.word_book_id != word_book_id:
        raise HTTPException(status_code=404, detail="단어를 찾을 수 없습니다.")
    delete_word(session, user_id, word_id)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/word-books/summaries", response_model=list[WordBookSummaryResponse])
def get_word_book_summaries(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> list[WordBookSummaryResponse]:
    """단어장별 항목 수·카드 수·암기율.

    클라이언트가 각자 세면 숫자가 갈린다 — 웹은 단어만 세어 빈칸 노트가 빠졌고,
    암기율은 단어의 srs_*를 읽어 빈칸 카드를 무시했다.
    """
    return [
        WordBookSummaryResponse(word_book_id=book_id, **summary)
        for book_id, summary in book_summaries(session, user_id).items()
    ]


@router.get("/stats/daily-added", response_model=list[DailyAddedResponse])
def get_daily_added(
    days: int | None = Query(default=None, ge=1, le=3650),
    tz_offset: int = Query(default=0, ge=-720, le=840),
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> list[DailyAddedResponse]:
    """날짜별 추가 개수. 단어와 빈칸 노트를 함께 센다.

    클라이언트가 항목을 전부 받아와서 세면 빈칸 노트의 문장까지 실어 나르게 된다 —
    차트에 필요한 것은 날짜와 개수뿐이다.

    tz_offset은 UTC 기준 분 단위 시차(KST면 540)다. 저장은 UTC지만 "며칠에
    추가했나"는 로컬 날짜라, 이 값이 없으면 자정 무렵 항목이 하루씩 어긋난다.
    """
    return [
        DailyAddedResponse(date=date, count=count)
        for date, count in daily_added_counts(session, user_id, days, tz_offset)
    ]


@router.get("/stats/daily-reviewed", response_model=list[DailyReviewedResponse])
def get_daily_reviewed(
    days: int = Query(default=30, ge=1, le=366),
    tz_offset: int = Query(default=0, ge=-720, le=840),
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> list[DailyReviewedResponse]:
    """날짜별 복습 수 — 카드 수(count)와 넘긴 횟수(reviews).

    카드 수는 같은 카드를 하루에 여러 번 채점해도 1개다. daily-added와 달리
    기간이 필수다(최대 1년) — 복습 기록은 쌓이기만 해서 전체를 읽게 두면 오래
    쓴 사용자일수록 느려진다.
    """
    return [
        DailyReviewedResponse(date=date, count=count, reviews=reviews)
        for date, count, reviews in daily_reviewed_counts(
            session, user_id, days, tz_offset
        )
    ]


@router.get("/stats/mastery-history", response_model=list[MasteryHistoryResponse])
def get_mastery_history(
    days: int = Query(default=30, ge=1, le=366),
    tz_offset: int = Query(default=0, ge=-720, le=840),
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> list[MasteryHistoryResponse]:
    """단어장별 날짜별 암기 카드 수 · 전체 카드 수 · 장기 기억 카드 수(기준별 포함).
    통계 화면의 암기율 곡선과 메인의 기억 곡선이 쓴다.

    지난날 값은 지금 카드 상태에서 거꾸로 되짚고, 닿지 않는 날은 채점 기록을
    다시 돌려 채운다(mastery_history 참고). 마지막
    날(오늘)은 지금 카드 상태라 /word-books/summaries의 암기율과 같다.
    """
    return [
        MasteryHistoryResponse(
            word_book_id=book_id,
            points=[
                MasteryPointResponse(
                    date=date, ok=ok, cards=cards, long=long, spans=spans
                )
                for date, ok, cards, long, spans in points
            ],
        )
        for book_id, points in mastery_history(session, user_id, days, tz_offset).items()
    ]


@router.get(
    "/word-books/{word_book_id}/cloze-notes",
    response_model=list[ClozeNoteResponse],
)
def get_cloze_notes(
    word_book_id: str,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> list[ClozeNoteResponse]:
    _get_word_book(session, user_id, word_book_id)
    return [
        ClozeNoteResponse.model_validate(note)
        for note in list_cloze_notes(session, user_id, word_book_id)
    ]


@router.put(
    "/word-books/{word_book_id}/cloze-notes/{note_id}",
    response_model=ClozeNoteResponse,
)
def put_cloze_note(
    word_book_id: str,
    note_id: str,
    payload: ClozeNotePayload,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> ClozeNoteResponse:
    if payload.id != note_id or payload.word_book_id != word_book_id:
        raise HTTPException(status_code=400, detail="URL과 payload의 ID가 다릅니다.")
    _get_word_book(session, user_id, word_book_id)
    is_new = not payload.is_deleted and session.get(
        ClozeNoteModel, {"id": note_id, "user_id": user_id}
    ) is None
    entity, _ = upsert_cloze_note(session, user_id, payload)
    session.commit()
    if is_new:
        complete_quest_quietly(session, user_id, "add_word")
    session.refresh(entity)
    return ClozeNoteResponse.model_validate(entity)


@router.put(
    "/word-books/{word_book_id}/cloze-notes/{note_id}/bookmark",
    response_model=ClozeNoteResponse,
)
def put_cloze_note_bookmark(
    word_book_id: str,
    note_id: str,
    payload: ClozeNoteBookmarkPayload,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> ClozeNoteResponse:
    """노트 저장(즐겨찾기)만 켜고 끈다 — 테스트 화면의 저장 버튼."""
    _get_word_book(session, user_id, word_book_id)
    entity, _ = set_cloze_note_bookmark(
        session, user_id, word_book_id, note_id, payload.is_bookmarked
    )
    if entity is None:
        raise HTTPException(status_code=404, detail="빈칸 노트를 찾을 수 없습니다.")
    session.commit()
    session.refresh(entity)
    return ClozeNoteResponse.model_validate(entity)


@router.delete(
    "/word-books/{word_book_id}/cloze-notes/{note_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_cloze_note(
    word_book_id: str,
    note_id: str,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> Response:
    _get_word_book(session, user_id, word_book_id)
    entity, _ = delete_cloze_note(session, user_id, note_id)
    if entity is None:
        raise HTTPException(status_code=404, detail="빈칸 노트를 찾을 수 없습니다.")
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/pack-imports", response_model=PackImportResponse)
def post_pack_import(
    payload: PackImportRequest,
    response: Response,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> PackImportResponse:
    """단어 묶음을 단어장에 담는다. 단어장 생성 · 단어 추가 · 기록이 한 번에.

    새로 담았으면 201, 같은 id의 재전송이면 아무것도 하지 않고 200.
    """
    if payload.word_book is not None and payload.word_book.id != payload.word_book_id:
        raise HTTPException(status_code=400, detail="word_book.id와 word_book_id가 다릅니다.")
    if any(word.word_book_id != payload.word_book_id for word in payload.words):
        raise HTTPException(status_code=400, detail="단어의 word_book_id가 담을 단어장과 다릅니다.")

    try:
        record, created = import_pack(session, user_id, payload)
    except WordBookNotFoundError as error:
        raise HTTPException(status_code=404, detail="단어장을 찾을 수 없습니다.") from error
    except WordBookAlreadyExistsError as error:
        raise HTTPException(status_code=409, detail="같은 ID의 단어장이 이미 있습니다.") from error
    session.commit()
    if created and payload.words:
        complete_quest_quietly(session, user_id, "add_word")
        session.refresh(record)
    response.status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
    return PackImportResponse.model_validate(record)


@router.get("/pack-imports", response_model=list[PackImportResponse])
def get_pack_imports(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> list[PackImportResponse]:
    """내가 담은 묶음. 담은 단어장이 지워진 것은 빠진다."""
    return [
        PackImportResponse.model_validate(record)
        for record in list_pack_imports(session, user_id)
    ]


@router.get("/review/due", response_model=ReviewDueResponse)
def get_review_due(
    limit: int = Query(default=50, ge=1, le=9999),
    # 고른 단어장만(?book_id=a&book_id=b). 없으면 모든 단어장 — 맥 · 휴대폰 복습의 단어장 고르기
    book_id: list[str] | None = Query(default=None, max_length=500),
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> ReviewDueResponse:
    """오늘 낼 카드. 하루 한도가 이미 적용된 목록이다."""
    cards = select_due_cards(session, user_id, limit, book_ids=book_id or None)
    config = load_step_config(session, user_id)
    now = utc_now()

    words = {
        word.id: word
        for word in session.scalars(
            select(WordModel).where(
                WordModel.user_id == user_id,
                WordModel.id.in_(
                    [card.word_id for card in cards if card.word_id is not None]
                ),
            )
        )
    }
    notes = {
        note.id: note
        for note in session.scalars(
            select(ClozeNoteModel).where(
                ClozeNoteModel.user_id == user_id,
                ClozeNoteModel.id.in_(
                    [card.note_id for card in cards if card.note_id is not None]
                ),
            )
        )
    }

    due_cards: list[DueCardResponse] = []
    previews: dict[str, GradePreviewResponse] = {}
    for card in cards:
        word = words.get(card.word_id) if card.word_id else None
        note = notes.get(card.note_id) if card.note_id else None
        if word is None and note is None:
            continue

        preview_value = GradePreviewResponse(
            **asdict(
                preview(
                    Sm2State(
                        ease_factor=card.srs_ease_factor,
                        interval_days=card.srs_interval_days,
                        repetitions=card.srs_repetitions,
                        lapses=card.srs_lapses,
                        due_at=card.srs_due_at,
                        last_reviewed_at=card.srs_last_reviewed_at,
                        learning_step=card.srs_learning_step,
                    ),
                    now,
                    config,
                )
            )
        )
        if note is not None:
            # 가리는 일은 서버가 한다 — 웹·앱이 각자 파싱하면 렌더가 갈린다.
            front, back = render_cloze(note.text)
            due_cards.append(
                DueCardResponse(
                    id=card.id,
                    kind=card.kind,
                    source_type="cloze",
                    word_book_id=note.word_book_id,
                    cloze=ClozeFaceResponse(
                        note_id=note.id,
                        front=front,
                        back=back,
                        segments=[
                            ClozeSegmentResponse(text=chunk, blank=is_blank, hint=hint)
                            for chunk, is_blank, hint in cloze_segments(note.text)
                        ],
                        is_bookmarked=note.is_bookmarked,
                    ),
                    preview=preview_value,
                )
            )
            continue

        word_payload = WordResponse.model_validate(word)
        due_cards.append(
            DueCardResponse(
                id=card.id,
                kind=card.kind,
                source_type="word",
                word_book_id=word.word_book_id,
                word=word_payload,
                preview=preview_value,
            )
        )
        previews[word.id] = preview_value

    return ReviewDueResponse(
        cards=due_cards,
        # 호환 필드 — 카드 도입 전 클라이언트가 words/previews를 읽는다.
        words=[card.word for card in due_cards if card.word is not None],
        previews=previews,
    )


@router.get("/review/due/count", response_model=ReviewDueCountResponse)
def get_review_due_count(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> ReviewDueCountResponse:
    """복습 대상 개수만 센다.

    /review/due는 한 번에 최대 200개라 개수를 세는 용도로 쓰면 201개부터 틀린다.
    이쪽은 COUNT라 상한이 필요 없다.
    """
    by_book = count_due_cards(session, user_id)
    return ReviewDueCountResponse(total=sum(by_book.values()), by_book=by_book)


@router.post("/review/grades", response_model=ReviewGradesResponse)
def post_review_grades(
    payload: ReviewGradesRequest,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> ReviewGradesResponse:
    """세션 하나의 채점 결과를 한 번에 받는다.

    재전송해도 안전하다 — 이미 본 id는 skipped로 세고 넘어간다.
    """
    applied, skipped, missing = apply_review_grades(session, user_id, payload.grades)
    session.commit()
    # 한 장이라도 새로 채점했으면 오늘 할 일 '복습하기'를 했다고 남긴다.
    if applied:
        complete_quest_quietly(session, user_id, "review_done")
    return ReviewGradesResponse(applied=applied, skipped=skipped, missing=missing)
