"""Anthropic(Claude Haiku)을 부르는 곳.

라우트는 ChatModel만 안다 — 테스트는 set_chat_model로 가짜를 끼워 실제 API를 부르지
않는다. 키가 없는 서버면 get_chat_model()이 None이고, AI 기능이 꺼진 것으로 본다.
"""

from __future__ import annotations

import logging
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


@dataclass(frozen=True)
class ReplyEnd:
    """답이 끝났을 때 한 번 온다 — 왜 멈췄는지와 토큰 수."""

    stop_reason: str | None
    input_tokens: int
    output_tokens: int


class ModelError(Exception):
    """모델을 부르지 못했다(연결 · 시간 초과 · 키 · 한도 문제). 티켓은 쓰지 않는다."""


class ChatModel(Protocol):
    def stream(self, system: str, messages: list[dict[str, str]]) -> Iterator[str | ReplyEnd]:
        """글자 조각을 차례로 내고, 마지막에 ReplyEnd를 하나 낸다."""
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
