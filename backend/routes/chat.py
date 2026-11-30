"""W49-01: read-only chatbot endpoint (ADR-002). Anonymous, rate limited, off without an API key."""
import time
from functools import lru_cache
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.orm import Session

from config.database import get_db
from config.settings import get_settings
from modules.chatbot.client import ChatClient, ChatUnavailable
from modules.chatbot.models import ChatMessage
from modules.chatbot.providers import build_client
from modules.chatbot.rate_limit import RateLimiter
from modules.chatbot.service import run_chat

router = APIRouter(prefix="/api/v1/chat", tags=["chat"])

MAX_QUESTION_CHARS = 500
DISABLED = "Chatbot chưa được bật trên máy chủ."
NO_STORE = {"Cache-Control": "no-store"}
_limiter = RateLimiter()


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: str = Field(min_length=1, max_length=MAX_QUESTION_CHARS)
    session_id: str | None = Field(default=None, pattern=r"^[A-Za-z0-9_-]{8,64}$")

    @field_validator("question")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Câu hỏi không được để trống")
        return value


class ChatResponse(BaseModel):
    session_id: str
    answer: str
    tools_used: list[str]


class ChatStatus(BaseModel):
    enabled: bool


@lru_cache(maxsize=1)
def _configured_client() -> ChatClient | None:
    # One client per process so its HTTP connection pool is reused (settings are cached too).
    return build_client(get_settings())


def get_chat_client() -> ChatClient | None:
    return _configured_client()


def get_rate_limiter() -> RateLimiter:
    return _limiter


@router.get("/status", response_model=ChatStatus)
def chat_status(client: ChatClient | None = Depends(get_chat_client)):
    """Lets the UI hide the chat box when the server has no key."""
    return ChatStatus(enabled=client is not None)


@router.post("", response_model=ChatResponse)
def ask(data: ChatRequest, request: Request, response: Response, db: Session = Depends(get_db),
        client: ChatClient | None = Depends(get_chat_client),
        limiter: RateLimiter = Depends(get_rate_limiter)):
    response.headers.update(NO_STORE)
    if client is None:
        raise HTTPException(status_code=503, detail=DISABLED, headers=NO_STORE)
    settings = get_settings()
    wait = limiter.check(request.client.host if request.client else "unknown", settings.CHAT_RATE_LIMIT_PER_MINUTE)
    if wait is not None:
        raise HTTPException(status_code=429, detail="Bạn hỏi nhanh quá, đợi một chút rồi hỏi tiếp nhé.",
                            headers={**NO_STORE, "Retry-After": str(wait)})
    session_id = data.session_id or uuid4().hex
    started = time.monotonic()
    row = ChatMessage(session_id=session_id, question=data.question, model=client.model)
    try:
        result = run_chat(db, client, data.question, settings.CHAT_MAX_TOOL_ROUNDS,
                          settings.CHAT_MAX_TOOL_RESULT_CHARS)
    except ChatUnavailable as error:
        db.rollback()
        row.status, row.answer, row.tools_used = "FAILED", None, []
        row.latency_ms = int((time.monotonic() - started) * 1000)
        db.add(row)
        db.commit()
        headers = {**NO_STORE, "Retry-After": str(error.retry_after)} if error.retry_after else NO_STORE
        raise HTTPException(status_code=503, detail=error.message, headers=headers) from error
    row.status, row.answer, row.tools_used = "ANSWERED", result.answer, result.tools_used
    row.latency_ms = int((time.monotonic() - started) * 1000)
    db.add(row)
    db.commit()
    return ChatResponse(session_id=session_id, answer=result.answer, tools_used=result.tools_used)
