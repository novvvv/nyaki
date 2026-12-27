"""POST /v1/ai/chat — 물으면 냐키(Claude Haiku)가 답을 흘려보낸다. 누구나, 티켓이 있으면.

응답은 text/event-stream이다. 한 줄에 `data: {json}` 하나:
  {"type": "text", "text": "..."}            글자 조각(여러 번)
  {"type": "done", "tickets": {...}}          끝 — 티켓 한 장을 썼다
  {"type": "refusal", "message": "..."}      답할 수 없는 질문 — 티켓은 그대로
  {"type": "error", "message": "..."}        모델을 못 불렀다 — 티켓은 그대로
refusal · error가 오면 앞서 온 글자 조각은 버린다.

막는 건 여기다 — 화면이 입력 칸을 숨기는 것만으로는 주소를 직접 부르는 걸 못 막는다.

POST /v1/ai/fill — 단어장에 추가 폼의 'AI로 채우기'. 단어(와 예문)를 받아 읽는 법 · 뜻 ·
설명 · 다듬은 예문 · 예문 뜻을 JSON 한 번으로 돌려준다. 채운 칸이 있을 때만 티켓 한 장.
어느 칸을 실제로 바꿀지는 화면이 정한다(빈 칸만, 예문은 다듬은 것으로).
채팅과 같은 문(gate)을 쓴다 — 한 사람이 한 번에 하나, 1분에 PER_MINUTE번까지.
"""

from __future__ import annotations

import json
import logging
import threading
import time
from collections import deque
from collections.abc import Iterator
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from ..core.auth import get_current_user_id
from ..core.database import SessionLocal, get_session
from .model import ChatModel, ModelError, ReplyEnd, get_chat_model
from .prompt import FILL_PROMPT, SYSTEM_PROMPT
from .tickets import Tickets, now_utc, peek, record

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/v1/ai", tags=["ai"])

MAX_QUESTION_CHARS = 1000
MAX_MESSAGE_CHARS = 4000
# 모델에 같이 보내는 최근 말 수(질문 포함). 길수록 비용이 는다.
HISTORY_MESSAGES = 10
PER_MINUTE = 8
# 답 하나가 이보다 오래 걸릴 일은 없다 — 끊긴 요청이 사람을 계속 막지 않게 푼다.
BUSY_TIMEOUT_SECONDS = 120.0
KST = timezone(timedelta(hours=9))
COMPLETE = {"end_turn", "max_tokens", "stop_sequence"}

AI_OFF = "지금은 냐키가 대답할 수 없어요. 잠시 뒤에 다시 물어봐 주세요."
NO_TICKETS_FREE = "티켓을 다 썼어요. 출석하고 오늘 할 일을 하면 다시 받을 수 있어요."
NO_TICKETS = "티켓을 다 썼어요. {date}에 {monthly:,}장이 채워지고, 출석 · 오늘 할 일로도 받을 수 있어요."
BUSY = "냐키가 아직 앞 질문에 답하고 있어요."
TOO_FAST = "질문이 너무 빨라요. 잠깐 쉬었다가 물어봐 주세요."
MODEL_FAILED = "냐키가 지금 대답을 못 했다냥. 티켓은 그대로니 조금 뒤에 다시 물어봐 달라냥."
REFUSED = "그 질문에는 대답할 수 없다냥. 티켓은 그대로다냥."
EMPTY = "냐키가 할 말을 못 찾았다냥. 티켓은 그대로니 다시 물어봐 달라냥."
FILL_FAILED = "지금은 채우지 못했어요. 티켓은 그대로예요. 잠시 뒤에 다시 눌러 주세요."
FILL_REFUSED = "이 단어는 채울 수 없어요. 티켓은 그대로예요."
FILL_EMPTY = "이 단어는 채울 내용을 찾지 못했어요. 티켓은 그대로예요."


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_MESSAGE_CHARS)


class ChatRequest(BaseModel):
    # 앞 대화는 화면이 들고 있다가 같이 보낸다 — 서버는 대화를 저장하지 않는다.
    messages: list[ChatMessage] = Field(min_length=1, max_length=50)

    @field_validator("messages")
    @classmethod
    def _last_is_question(cls, messages: list[ChatMessage]) -> list[ChatMessage]:
        last = messages[-1]
        if last.role != "user" or not last.content.strip():
            raise ValueError("마지막 말은 질문이어야 해요.")
        if len(last.content) > MAX_QUESTION_CHARS:
            raise ValueError(f"질문은 {MAX_QUESTION_CHARS:,}자까지 보낼 수 있어요.")
        return messages


class TicketsResponse(BaseModel):
    plan: str = "free"
    # 보유 상한
    limit: int
    left: int
    # 매달 채우는 장수(무료는 0)
    monthly: int = 0
    # 다음에 매달 장수가 들어오는 때. 무료는 None.
    resets_at: datetime | None = None


def tickets_response(tickets: Tickets) -> TicketsResponse:
    return TicketsResponse(
        plan=tickets.plan,
        limit=tickets.limit,
        left=tickets.left,
        monthly=tickets.monthly,
        resets_at=tickets.resets_at,
    )


class _Gate:
    """한 사람이 한 번에 하나만, 1분에 PER_MINUTE번까지. 서버 프로세스 하나 기준."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._busy: dict[str, float] = {}
        self._recent: dict[str, deque[float]] = {}

    def enter(self, user_id: str, now: float) -> str | None:
        """들어갈 수 있으면 None, 아니면 막는 이유."""
        with self._lock:
            started = self._busy.get(user_id)
            if started is not None and now - started < BUSY_TIMEOUT_SECONDS:
                return BUSY
            recent = self._recent.setdefault(user_id, deque())
            while recent and now - recent[0] >= 60:
                recent.popleft()
            if len(recent) >= PER_MINUTE:
                return TOO_FAST
            recent.append(now)
            self._busy[user_id] = now
            return None

    def leave(self, user_id: str) -> None:
        with self._lock:
            self._busy.pop(user_id, None)

    def reset(self) -> None:
        with self._lock:
            self._busy.clear()
            self._recent.clear()


gate = _Gate()


def _history(messages: list[ChatMessage]) -> list[dict[str, str]]:
    """최근 HISTORY_MESSAGES개만, 질문으로 시작하게."""
    recent = messages[-HISTORY_MESSAGES:]
    while recent and recent[0].role != "user":
        recent = recent[1:]
    return [{"role": m.role, "content": m.content.strip()} for m in recent]


def _event(payload: dict) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _reset_date(when: datetime) -> str:
    local = when.astimezone(KST)
    return f"{local.month}월 {local.day}일"


def no_tickets(tickets: Tickets) -> str:
    if tickets.monthly and tickets.resets_at is not None:
        return NO_TICKETS.format(date=_reset_date(tickets.resets_at), monthly=tickets.monthly)
    return NO_TICKETS_FREE


def _answer(model: ChatModel, user_id: str, messages: list[dict[str, str]]) -> Iterator[str]:
    try:
        parts: list[str] = []
        end: ReplyEnd | None = None
        try:
            for item in model.stream(SYSTEM_PROMPT, messages):
                if isinstance(item, ReplyEnd):
                    end = item
                    break
                parts.append(item)
                yield _event({"type": "text", "text": item})
        except ModelError:
            yield _event({"type": "error", "message": MODEL_FAILED})
            return

        refused = end is not None and end.stop_reason == "refusal"
        counted = (
            end is not None and end.stop_reason in COMPLETE and bool("".join(parts).strip())
        )
        tickets: Tickets | None = None
        if end is not None:
            try:
                with SessionLocal() as session:
                    tickets = record(
                        session,
                        user_id,
                        now_utc(),
                        counted=counted,
                        input_tokens=end.input_tokens,
                        output_tokens=end.output_tokens,
                    )
            except Exception:  # 답은 이미 나갔다 — 세지 못한 걸 남기고 끝까지 보낸다
                logger.exception("AI chat: could not record tickets")

        if refused:
            yield _event({"type": "refusal", "message": REFUSED})
        elif not counted:
            yield _event({"type": "error", "message": EMPTY})
        else:
            done: dict = {"type": "done"}
            if tickets is not None:
                done["tickets"] = tickets_response(tickets).model_dump(mode="json")
            yield _event(done)
    finally:
        gate.leave(user_id)


@router.post("/chat")
def post_chat(
    payload: ChatRequest,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> StreamingResponse:
    model = get_chat_model()
    if model is None:
        raise HTTPException(status_code=503, detail=AI_OFF)
    tickets = peek(session, user_id, now_utc())
    if tickets.left <= 0:
        raise HTTPException(status_code=429, detail=no_tickets(tickets))
    blocked = gate.enter(user_id, time.monotonic())
    if blocked is not None:
        raise HTTPException(status_code=429, detail=blocked)
    return StreamingResponse(
        _answer(model, user_id, _history(payload.messages)),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )



class FillRequest(BaseModel):
    word: str = Field(min_length=1, max_length=100)
    meaning: str = Field(default="", max_length=200)
    example: str = Field(default="", max_length=500)
    example_meaning: str = Field(default="", max_length=500)

    @field_validator("word")
    @classmethod
    def _word_is_not_blank(cls, word: str) -> str:
        if not word.strip():
            raise ValueError("단어를 적어 주세요.")
        return word


class FillResponse(BaseModel):
    reading: str
    meaning: str
    explanation: str
    example: str
    example_meaning: str
    # 예문 속에서 단어가 쓰인 부분(예문 글자 그대로, 없으면 빈 문자열) — 앱이 예문에서 강조할 자리
    example_term: str
    tickets: TicketsResponse


def _fill_text(payload: FillRequest) -> str:
    """모델에 보내는 글. 빈 칸은 빼고, 줄마다 이름표를 붙인다."""
    lines = [f"단어: {payload.word.strip()}"]
    if payload.meaning.strip():
        lines.append(f"사용자가 적은 뜻: {payload.meaning.strip()}")
    if payload.example.strip():
        lines.append(f"예문: {payload.example.strip()}")
    if payload.example_meaning.strip():
        lines.append(f"예문 뜻: {payload.example_meaning.strip()}")
    return "\n".join(lines)


@router.post("/fill", response_model=FillResponse)
def post_fill(
    payload: FillRequest,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> FillResponse:
    model = get_chat_model()
    if model is None:
        raise HTTPException(status_code=503, detail=AI_OFF)
    tickets = peek(session, user_id, now_utc())
    if tickets.left <= 0:
        raise HTTPException(status_code=429, detail=no_tickets(tickets))
    blocked = gate.enter(user_id, time.monotonic())
    if blocked is not None:
        raise HTTPException(status_code=429, detail=blocked)
    try:
        reply = model.fill(FILL_PROMPT, _fill_text(payload))
    except ModelError:
        raise HTTPException(status_code=502, detail=FILL_FAILED) from None
    finally:
        gate.leave(user_id)

    fields = reply.fields
    counted = fields is not None and any(fields[key] for key in ("reading", "meaning", "example"))
    tickets = record(
        session,
        user_id,
        now_utc(),
        counted=counted,
        input_tokens=reply.input_tokens,
        output_tokens=reply.output_tokens,
    )
    if reply.stop_reason == "refusal":
        raise HTTPException(status_code=400, detail=FILL_REFUSED)
    if not counted or fields is None:
        raise HTTPException(status_code=502, detail=FILL_EMPTY)
    return FillResponse(**fields, tickets=tickets_response(tickets))
