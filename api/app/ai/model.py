"""Anthropic(Claude Haiku)을 부르는 곳.

라우트는 ChatModel만 안다 — 테스트는 set_chat_model로 가짜를 끼워 실제 API를 부르지
않는다. 키가 없는 서버면 get_chat_model()이 None이고, AI 기능이 꺼진 것으로 본다.
"""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Iterator
from dataclasses import dataclass
from functools import lru_cache
from typing import Protocol

import anthropic

from ..core.config import get_settings

logger = logging.getLogger(__name__)

MODEL_ID = "claude-haiku-5-5"
# 답 길이 상한. 한국어 답이면 대략 700~1,000자.
MAX_OUTPUT_TOKENS = 1000
# 단어 카드 채우기(JSON 다섯 칸) 상한. 보통 150~250 토큰이면 된다.
FILL_MAX_TOKENS = 600

# 단어 카드 채우기가 돌려주는 칸. 모델은 이 모양의 JSON만 낼 수 있다(structured outputs).
FILL_KEYS = ("reading", "meaning", "explanation", "example", "example_meaning", "example_term")
FILL_SCHEMA = {
    "type": "object",
    "properties": {key: {"type": "string"} for key in FILL_KEYS},
    "required": list(FILL_KEYS),
    "additionalProperties": False,
}

# 단어장 사진 읽기(실험). 단어 하나가 60~90 토큰 — SCAN_MAX_WORDS개면 5,000 안팎.
SCAN_MAX_TOKENS = 6000
SCAN_MAX_WORDS = 60
SCAN_KEYS = ("word", "reading", "meaning", "example", "example_meaning", "example_term")
SCAN_SCHEMA = {
    "type": "object",
    "properties": {
        "words": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {key: {"type": "string"} for key in SCAN_KEYS},
                "required": list(SCAN_KEYS),
                "additionalProperties": False,
            },
        }
    },
    "required": ["words"],
    "additionalProperties": False,
}
# 칸마다 글자 수 상한 — 단어 저장 API(vocab/schemas.py)보다 짧게 잘라 저장이 막히지 않게.
SCAN_FIELD_MAX = {
    "word": 200,
    "reading": 200,
    "meaning": 500,
    "example": 500,
    "example_meaning": 500,
    "example_term": 200,
}
# 일본어 칸은 줄바꿈을 붙이고, 한국어 칸은 띄어 쓴다(책에서 줄이 넘어간 자리).
_JAPANESE_KEYS = {"word", "reading", "example", "example_term"}
_LINE_BREAK = re.compile(r"\s*\n\s*")


@dataclass(frozen=True)
class ReplyEnd:
    """답이 끝났을 때 한 번 온다 — 왜 멈췄는지와 토큰 수."""

    stop_reason: str | None
    input_tokens: int
    output_tokens: int


@dataclass(frozen=True)
class FillReply:
    """단어 카드 채우기 결과. fields는 다섯 칸 — 거절 · 잘림 · 깨진 JSON이면 None."""

    fields: dict[str, str] | None
    stop_reason: str | None
    input_tokens: int
    output_tokens: int


# 일본어 예문 끝에 붙은 냐키 말끝(…なさい냥. · …だ다냥) — 채팅 답에서 끌어온 예문에 묻어 온다.
_NYANG_TAIL = re.compile(r"([\u3040-\u30ff\u3400-\u9fff々ー。！？…」』）])\s*(?:다)?냥[.!?~]*$")


def parse_fill(text: str) -> dict[str, str] | None:
    """모델이 낸 JSON 글을 여섯 칸으로. 모양이 다르면 None.

    example_term은 예문 속에서 단어가 쓰인 부분이라 예문 글자 그대로여야 한다 — 예문에 없으면 비운다.
    예문 끝에 '냥'이 남아 있으면 뗀다(지시문에도 적었지만 한 번 더).
    """
    try:
        data = json.loads(text)
    except ValueError:
        return None
    if not isinstance(data, dict):
        return None
    fields = {key: str(data.get(key) or "").strip() for key in FILL_KEYS}
    fields["example"] = _NYANG_TAIL.sub(r"\1", fields["example"])
    if fields["example_term"] not in fields["example"]:
        fields["example_term"] = ""
    return fields


@dataclass(frozen=True)
class ScanReply:
    """단어장 사진 읽기 결과. words는 읽은 단어들 — 거절 · 잘림 · 깨진 JSON이면 None."""

    words: list[dict[str, str]] | None
    stop_reason: str | None
    input_tokens: int
    output_tokens: int


def parse_scan(text: str) -> list[dict[str, str]] | None:
    """모델이 낸 JSON 글을 단어 목록으로. 모양이 다르면 None.

    단어가 빈 줄은 버리고, 같은 단어 · 읽기는 한 번만, SCAN_MAX_WORDS개까지.
    example_term은 예문 글자 그대로여야 한다 — 예문에 없으면 비운다.
    """
    try:
        data = json.loads(text)
    except ValueError:
        return None
    if not isinstance(data, dict) or not isinstance(data.get("words"), list):
        return None
    words: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for item in data["words"]:
        if not isinstance(item, dict):
            continue
        fields: dict[str, str] = {}
        for key in SCAN_KEYS:
            value = str(item.get(key) or "").strip()
            value = _LINE_BREAK.sub("" if key in _JAPANESE_KEYS else " ", value)
            fields[key] = value[: SCAN_FIELD_MAX[key]].strip()
        if not fields["word"]:
            continue
        if fields["example_term"] not in fields["example"]:
            fields["example_term"] = ""
        if not fields["example"]:
            fields["example_meaning"] = ""
        key = (fields["word"], fields["reading"])
        if key in seen:
            continue
        seen.add(key)
        words.append(fields)
        if len(words) >= SCAN_MAX_WORDS:
            break
    return words


class ModelError(Exception):
    """모델을 부르지 못했다(연결 · 시간 초과 · 키 · 한도 문제). 티켓은 쓰지 않는다."""


class ChatModel(Protocol):
    def stream(self, system: str, messages: list[dict[str, str]]) -> Iterator[str | ReplyEnd]:
        """글자 조각을 차례로 내고, 마지막에 ReplyEnd를 하나 낸다."""
        ...

    def fill(self, system: str, text: str) -> FillReply:
        """단어 카드 칸을 JSON으로 한 번에 받는다(흘려보내지 않는다)."""
        ...

    def scan(self, system: str, image: str, media_type: str) -> ScanReply:
        """단어장 사진(base64) 한 장에서 단어 목록을 JSON으로 한 번에 받는다."""
        ...


class AnthropicChatModel:
    def __init__(self, api_key: str) -> None:
        # 키는 설정(.env)에서 받아 넘긴다 — 셸 환경 변수에 두지 않는다.
        self._client = anthropic.Anthropic(api_key=api_key, timeout=60.0, max_retries=2)

    def stream(self, system: str, messages: list[dict[str, str]]) -> Iterator[str | ReplyEnd]:
        try:
            with self._client.messages.stream(
                model=MODEL_ID,
                max_tokens=MAX_OUTPUT_TOKENS,
                system=system,
                # 채팅은 바로 말을 시작하는 게 중요하다 — 생각은 끄고 노력은 낮게.
                thinking={"type": "disabled"},
                output_config={"effort": "low"},
                messages=messages,
            ) as stream:
                for text in stream.text_stream:
                    yield text
                final = stream.get_final_message()
        except anthropic.APIError as error:
            logger.warning("AI chat failed: %s", type(error).__name__)
            raise ModelError from error
        yield ReplyEnd(
            stop_reason=final.stop_reason,
            input_tokens=final.usage.input_tokens or 0,
            output_tokens=final.usage.output_tokens or 0,
        )

    def fill(self, system: str, text: str) -> FillReply:
        try:
            message = self._client.messages.create(
                model=MODEL_ID,
                max_tokens=FILL_MAX_TOKENS,
                system=system,
                thinking={"type": "disabled"},
                output_config={
                    "effort": "low",
                    "format": {"type": "json_schema", "schema": FILL_SCHEMA},
                },
                messages=[{"role": "user", "content": text}],
            )
        except anthropic.APIError as error:
            logger.warning("AI fill failed: %s", type(error).__name__)
            raise ModelError from error
        fields = None
        # 끝까지 쓴 답만 JSON이 온전하다 — 거절(refusal) · 잘림(max_tokens)은 버린다.
        if message.stop_reason == "end_turn":
            body = next((block.text for block in message.content if block.type == "text"), "")
            fields = parse_fill(body)
        return FillReply(
            fields=fields,
            stop_reason=message.stop_reason,
            input_tokens=message.usage.input_tokens or 0,
            output_tokens=message.usage.output_tokens or 0,
        )

    def scan(self, system: str, image: str, media_type: str) -> ScanReply:
        try:
            message = self._client.messages.create(
                model=MODEL_ID,
                max_tokens=SCAN_MAX_TOKENS,
                system=system,
                thinking={"type": "disabled"},
                output_config={
                    "effort": "low",
                    "format": {"type": "json_schema", "schema": SCAN_SCHEMA},
                },
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "image",
                                "source": {"type": "base64", "media_type": media_type, "data": image},
                            },
                            {"type": "text", "text": "이 사진 속 단어장 페이지의 단어를 읽어 줘."},
                        ],
                    }
                ],
            )
        except anthropic.APIError as error:
            logger.warning("AI scan failed: %s", type(error).__name__)
            raise ModelError from error
        words = None
        # 끝까지 쓴 답만 JSON이 온전하다 — 거절(refusal) · 잘림(max_tokens)은 버린다.
        if message.stop_reason == "end_turn":
            body = next((block.text for block in message.content if block.type == "text"), "")
            words = parse_scan(body)
        return ScanReply(
            words=words,
            stop_reason=message.stop_reason,
            input_tokens=message.usage.input_tokens or 0,
            output_tokens=message.usage.output_tokens or 0,
        )


_override: ChatModel | None = None
_use_override = False


def set_chat_model(model: ChatModel | None) -> None:
    """테스트용 — 실제 API 대신 쓸 모델. None이면 AI가 꺼진 서버처럼 군다."""
    global _override, _use_override
    _override, _use_override = model, True


def reset_chat_model() -> None:
    global _override, _use_override
    _override, _use_override = None, False


@lru_cache
def _anthropic_model(api_key: str) -> AnthropicChatModel:
    return AnthropicChatModel(api_key)


def get_chat_model() -> ChatModel | None:
    """키가 없으면 None — AI 기능이 꺼진 서버다."""
    if _use_override:
        return _override
    settings = get_settings()
    if not settings.ai_configured:
        return None
    return _anthropic_model(settings.anthropic_api_key.strip())
