from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field, model_validator

from ..core.photos import MAX_PHOTO_BYTES, photo_url


class FolderPayload(BaseModel):
    """단어장을 담는 폴더. 한 단계뿐이다 — 폴더 안에 폴더는 없다."""

    id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=200)
    sort_order: float | None = None
    created_at: datetime
    updated_at: datetime
    is_deleted: bool = False


class FolderResponse(FolderPayload):
    model_config = ConfigDict(from_attributes=True)


class WordBookPayload(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=200)
    # 이 단어장이 만드는 카드 종류. "recognition" 또는 "recognition,recall".
    # 없으면 recognition 하나(= 카드 도입 전과 같은 동작).
    card_kinds: str | None = Field(default=None, max_length=120)
    description: str | None = None
    # 담긴 폴더. null이면 폴더 밖이다 — 어디에도 안 속한 단어장을 허용한다.
    folder_id: str | None = Field(default=None, max_length=80)
    # 사용자가 끌어서 정한 순서. 작을수록 위다. 안 보내면 서버가 맨 뒤로 넣는다.
    sort_order: float | None = None
    created_at: datetime
    updated_at: datetime
    is_deleted: bool = False


# 단어 칸 길이 한도. 웹 입력칸(web/src/lib/word-limits.ts)과 같은 값이다.
# 발음은 DB가 VARCHAR(500)이라 여기서 막지 않으면 DB에서 터져 500이 나갔다.
TERM_MAX = 500
PRONUNCIATION_MAX = 500
MEANING_MAX = 2000
EXAMPLE_MAX = 2000
DESCRIPTION_MAX = 5000
TAGS_MAX = 20
TAG_MAX = 50


class WordPayload(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    word_book_id: str = Field(min_length=1, max_length=80)
    term: str = Field(min_length=1, max_length=TERM_MAX)
    meaning: str = Field(min_length=1, max_length=MEANING_MAX)
    pronunciation: str | None = Field(default=None, max_length=PRONUNCIATION_MAX)
    description: str | None = Field(default=None, max_length=DESCRIPTION_MAX)
    example: str | None = Field(default=None, max_length=EXAMPLE_MAX)
    example_meaning: str | None = Field(default=None, max_length=EXAMPLE_MAX)
    image_path: str | None = None
    memorization_status: Literal["unmemorized", "memorized"] = "unmemorized"
    is_bookmarked: bool = False
    tags: list[Annotated[str, Field(max_length=TAG_MAX)]] = Field(
        default_factory=list, max_length=TAGS_MAX
    )
    srs_ease_factor: float = 2.5
    srs_interval_days: int = 0
    srs_repetitions: int = 0
    srs_lapses: int = 0
    srs_due_at: datetime | None = None
    srs_last_reviewed_at: datetime | None = None
    srs_learning_step: int | None = None
    created_at: datetime
    updated_at: datetime
    is_deleted: bool = False

    @model_validator(mode="after")
    def _default_srs_due_at(self) -> "WordPayload":
        # 구버전 클라이언트가 srs_due_at 없이 보내면 즉시 due로 취급 (SRS-PLAN.md 마이그레이션 규칙과 동일)
        if self.srs_due_at is None:
            self.srs_due_at = self.created_at
            # 여기서 채운 값은 "클라이언트가 보낸 값"이 아니다. 대입만으로 set 취급되면
            # upsert의 exclude_unset이 이 값을 덮어써서, 단어를 수정할 때마다
            # 다음 복습일이 오늘로 당겨진다. 새로 만들 때는 model_dump() 전체를 쓰므로
            # 이 기본값이 그대로 들어간다.
            self.__pydantic_fields_set__.discard("srs_due_at")
        return self


class WordBookResponse(WordBookPayload):
    model_config = ConfigDict(from_attributes=True)


class WordResponse(WordPayload):
    model_config = ConfigDict(from_attributes=True)

    # 사진 키는 내보내지 않는다 — 대신 하루짜리 서명 주소(photo_url)를 준다.
    photo_key: str | None = Field(default=None, exclude=True)

    @computed_field  # type: ignore[prop-decorator]
    @property
    def photo_url(self) -> str | None:
        return photo_url(self.photo_key)


class PhotoUploadRequest(BaseModel):
    """사진 올리기 전에 — 어떤 파일을 올릴지 알린다."""

    content_type: Literal["image/jpeg", "image/png", "image/webp"]
    size: int = Field(gt=0, le=MAX_PHOTO_BYTES)


class PhotoUploadResponse(BaseModel):
    """이 주소로 PUT하면 된다. Content-Type 헤더는 요청한 값과 같아야 한다(서명에 들어 있다)."""

    upload_url: str
    key: str
    content_type: str


class PhotoAttachRequest(BaseModel):
    """다 올린 사진을 단어에 붙인다."""

    key: str = Field(min_length=1, max_length=300)


class FeaturesResponse(BaseModel):
    """이 계정이 쓸 수 있는 기능. 화면은 이 값으로만 연다 — 막는 건 서버다."""

    # 카드 사진 — 저장소가 설정된 서버면 누구나. false면 사진 칸을 숨긴다.
    card_photos: bool
    # 사진을 붙일 수 있는 카드 수. None이면 무제한으로 보여 준다(유료).
    photo_limit: int | None = None
    # 지금 사진이 붙어 있는 카드 수
    photos_used: int = 0
    # 냐키 AI 채팅 — Pro이고 AI가 켜진 서버면 true. false면 입력 칸을 잠근다.
    ai_chat: bool = False
    # 이번 달 AI 티켓: 받은 장수 · 남은 장수 · 다시 차는 때(아직 안 썼으면 None — 첫 질문부터 한 달)
    ai_tickets: int = 0
    ai_tickets_left: int = 0
    ai_tickets_reset_at: datetime | None = None


class WordBookSummaryResponse(BaseModel):
    """단어장 한 개의 집계. 화면에 뜨는 숫자는 서버가 센다.

    항목(item)은 단어와 빈칸 노트를 합친 수다 — 사용자에게는 둘 다 "외울 거리
    하나"이고, 어디에 저장되는지는 알 바가 아니다.
    """

    word_book_id: str
    item_count: int
    card_count: int
    mastery_rate: int
    # 암기 단계별 카드 수 — 새 카드 · 학습 중 · 1일 · 3일 · 1주 · 1달+ 순.
    # 다음 복습 간격으로 나눈다(services.STAGE_LABELS). 앞 둘이 X, 나머지가 OK다.
    stages: list[int] = []


class DailyAddedResponse(BaseModel):
    """하루치 추가 개수. 단어와 빈칸 노트를 합친 수다.

    개수가 0인 날은 아예 오지 않는다 — 빈 날짜를 메우는 일은 "오늘"이 며칠인지
    아는 클라이언트가 한다.
    """

    date: str  # YYYY-MM-DD, 요청한 시차 기준
    count: int


class DailyReviewedResponse(BaseModel):
    """하루치 복습 수. count는 카드 수(같은 카드를 여러 번 채점해도 1개),
    reviews는 넘긴 횟수(채점 기록 그대로)다.

    0개인 날은 오지 않는다 — 빈 날짜 채우기는 클라이언트 몫이다.
    """

    date: str  # YYYY-MM-DD, 요청한 시차 기준
    count: int
    reviews: int


class MasteryPointResponse(BaseModel):
    """그날 끝의 암기 카드 수(ok)와 전체 카드 수(cards), 장기 기억 카드 수(long).
    암기율은 클라이언트가 나눈다 — 그룹은 단어장 여러 개를 더한 뒤 나눠야 맞아서다.
    long은 ok 가운데 다음 복습까지 한 달 이상 남은 카드(암기 단계의 1달+)다.
    spans는 기준별 장기 기억 — 키 N(5 · 14 · 30)마다 ok 가운데 다음 복습까지 N일 이상
    남은 카드 수. 메인의 장기 기억 곡선이 기준을 바꿔 볼 때 쓴다. spans[30] == long."""

    date: str  # YYYY-MM-DD, 요청한 시차 기준
    ok: int
    cards: int
    long: int = 0
    spans: dict[int, int] = Field(default_factory=dict)


class MasteryHistoryResponse(BaseModel):
    """단어장 하나의 날짜별 암기 추이. 카드가 없던 날은 빠진다."""

    word_book_id: str
    points: list[MasteryPointResponse]


class ClozeNotePayload(BaseModel):
    """빈칸 노트. 텍스트 한 덩이에 `{{cN::답}}`으로 빈칸을 찍는다."""

    id: str = Field(min_length=1, max_length=80)
    word_book_id: str = Field(min_length=1, max_length=80)
    # 길이 제한은 ReDoS 패치(security_review.md 2-2)의 두 번째 벽이다.
    # 정규식을 고쳤어도 입력이 한없이 길면 처리 · 저장 비용이 따라 커진다.
    text: str = Field(min_length=1, max_length=5000)
    # 보내지 않으면 지금 값을 그대로 둔다(upsert가 exclude_unset으로 덮는다) —
    # 이 칸을 모르는 예전 클라이언트가 노트를 고쳐도 저장한 표시가 안 지워진다.
    is_bookmarked: bool = False
    created_at: datetime
    updated_at: datetime
    is_deleted: bool = False


class ClozeNoteResponse(ClozeNotePayload):
    model_config = ConfigDict(from_attributes=True)


class CardPayload(BaseModel):
    """앱이 동기화로 올리는 카드. SRS 상태가 여기에 있다."""

    id: str = Field(min_length=1, max_length=120)
    source_type: Literal["word", "cloze"] = "word"
    word_id: str | None = Field(default=None, max_length=80)
    note_id: str | None = Field(default=None, max_length=80)
    # 단어 카드는 recognition·recall, 빈칸 노트 카드는 cloze 하나
    kind: str = Field(min_length=1, max_length=32)
    srs_ease_factor: float = 2.5
    srs_interval_days: int = 0
    srs_repetitions: int = 0
    srs_lapses: int = 0
    srs_due_at: datetime
    srs_last_reviewed_at: datetime | None = None
    srs_learning_step: int | None = None
    created_at: datetime
    updated_at: datetime
    is_deleted: bool = False


class CardResponse(CardPayload):
    model_config = ConfigDict(from_attributes=True)


class SyncMutation(BaseModel):
    entity_type: Literal["folder", "word_book", "word", "card", "cloze_note"]
    action: Literal["upsert", "delete"]
    folder: FolderPayload | None = None
    word_book: WordBookPayload | None = None
    word: WordPayload | None = None
    card: CardPayload | None = None
    cloze_note: ClozeNotePayload | None = None


class SyncPushRequest(BaseModel):
    changes: list[SyncMutation] = Field(max_length=100)


class SyncPushResponse(BaseModel):
    cursor: int
    accepted: int


class SyncChange(BaseModel):
    cursor: int
    entity_type: Literal["folder", "word_book", "word", "card", "cloze_note"]
    folder: FolderResponse | None = None
    word_book: WordBookResponse | None = None
    word: WordResponse | None = None
    card: CardResponse | None = None
    cloze_note: ClozeNoteResponse | None = None


class SyncPullResponse(BaseModel):
    cursor: int
    changes: list[SyncChange]


class GradePreviewResponse(BaseModel):
    """이 카드를 지금 채점하면 다음 복습까지 몇 초 남는지."""

    again_seconds: int
    good_seconds: int


class DueCardResponse(BaseModel):
    """출제할 카드 한 장. 화면에 필요한 단어 내용을 함께 싣는다.

    카드만 주면 클라이언트가 단어를 따로 조회해야 한다 — 세션 시작에 요청이
    두 번 들어가고, 그 사이 단어가 바뀌면 화면이 어긋난다.
    """

    id: str
    kind: str
    source_type: str = "word"
    # 이 카드가 속한 단어장. 빈칸 카드는 단어가 없어 클라이언트가 알아낼 방법이
    # 없다 — 단어장으로 거르려면 서버가 알려줘야 한다.
    word_book_id: str = ""
    # 단어 카드면 word가, 빈칸 카드면 cloze가 채워진다.
    word: WordResponse | None = None
    cloze: "ClozeFaceResponse | None" = None
    preview: GradePreviewResponse


class ClozeSegmentResponse(BaseModel):
    """문장 조각 하나. blank면 그 자리가 지금 묻는 빈칸이다."""

    text: str
    blank: bool = False
    hint: str | None = None


class ClozeFaceResponse(BaseModel):
    """빈칸 카드의 문장. 서버가 조각으로 쪼개 내려준다 —
    파싱을 웹·앱이 각자 구현하면 렌더가 갈린다.

    화면은 빈칸 자리를 가렸다가 **그 자리에서** 답으로 바꾼다. 그래서 문장을
    두 벌(front/back)로 주는 것만으로는 부족하고 자리 정보가 필요하다.
    """

    note_id: str
    front: str
    back: str
    segments: list[ClozeSegmentResponse] = []
    # 테스트 화면의 저장 버튼이 처음부터 저장됨으로 보이게. 단어 카드는 word에 있다.
    is_bookmarked: bool = False


class ClozeNoteBookmarkPayload(BaseModel):
    """테스트 중 저장 버튼. 노트 전체를 다시 보내지 않고 이 칸만 바꾼다 —
    테스트 화면은 노트 원문을 갖고 있지 않다(서버가 조각으로 잘라 보낸다)."""

    is_bookmarked: bool


class ReviewDueResponse(BaseModel):
    cards: list[DueCardResponse] = []
    # 아래 둘은 카드 도입 전 클라이언트를 위한 호환 필드다. 앱이 카드로 넘어오면 뺀다.
    words: list[WordResponse]
    previews: dict[str, GradePreviewResponse] = {}


class ReviewDueCountResponse(BaseModel):
    """복습 대상 개수. 단어를 실어 나르지 않으므로 상한이 없다.

    by_book에는 due가 1개 이상인 단어장만 들어간다. 화면에서 "0개"로 보여줄
    단어장은 클라이언트가 가진 단어장 목록과 맞춰 채운다.
    """

    total: int
    by_book: dict[str, int]


class ReviewGradeItem(BaseModel):
    # card_id는 선택이다 — 앱은 아직 단어 단위로 채점한다(recognition으로 본다).
    # 클라이언트가 만든 고유 id. 재전송을 걸러내는 열쇠라 필수다.
    id: str = Field(min_length=1, max_length=80)
    word_id: str = Field(min_length=1, max_length=80)
    card_id: str | None = Field(default=None, max_length=120)
    grade: Literal["again", "good"]
    # 채점했다고 클라이언트가 주장하는 시각. 기록만 하고 계산에는 쓰지 않는다 —
    # 기기 시계를 미래로 돌려 복습 간격을 늘리는 걸 막기 위해 서버 수신 시각을 쓴다.
    reviewed_at: datetime


class ReviewGradesRequest(BaseModel):
    # sync/push와 같은 상한. 한 세션이 이보다 길 일은 없다.
    grades: list[ReviewGradeItem] = Field(max_length=100)


class ReviewGradesResponse(BaseModel):
    applied: int
    # 이미 처리한 id라서 건너뛴 개수. 재전송이 정상 동작했다는 신호다.
    skipped: int
    # 단어를 못 찾아 버린 개수 (삭제됐거나 남의 단어).
    missing: int


class PackImportRequest(BaseModel):
    """단어 묶음 담기. 단어장 생성 · 단어 추가 · 담은 기록을 한 트랜잭션으로 한다.

    word_book은 **새 단어장일 때만** 보낸다. 기존 단어장에 담을 때는 빼고
    word_book_id만 준다. ID가 서로 맞는지는 라우트가 400으로 걸러낸다 — 다른
    API의 "URL과 payload ID 불일치"와 같은 자리에서 같은 코드로 막는다.
    """

    # 담기 기록 ID. 클라이언트가 만든다 — 재전송을 알아보는 열쇠다.
    id: str = Field(min_length=1, max_length=80)
    # 묶음 ID. 묶음 데이터는 웹에 있고 서버는 모른다.
    pack_id: str = Field(min_length=1, max_length=120)
    word_book_id: str = Field(min_length=1, max_length=80)
    word_book: WordBookPayload | None = None
    words: list[WordPayload] = Field(min_length=1, max_length=500)


class PackImportResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    pack_id: str
    word_book_id: str
    word_count: int
    imported_at: datetime
