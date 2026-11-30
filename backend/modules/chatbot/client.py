"""W49-01: minimal client for an OpenAI-compatible chat completions API (Groq by default).

Only what the chatbot needs: one request with tools, a short retry on transient errors, and
clear errors when the free tier quota runs out. A web request must not hang, so it never waits
long for a rate limit: anything above MAX_WAIT_SECONDS is reported to the caller instead.
"""
import re
import time
from typing import Any, Callable, Protocol

import httpx

MAX_WAIT_SECONDS = 3.0
INVALID_RESPONSE = "Dịch vụ AI trả về dữ liệu không hợp lệ."
DAILY_LIMIT = re.compile(r"per day|\(TPD\)|\(RPD\)", re.IGNORECASE)


class ChatUnavailable(Exception):
    """The model could not answer; ``message`` is safe to show to the user."""

    def __init__(self, message: str, retry_after: int | None = None):
        super().__init__(message)
        self.message = message
        self.retry_after = retry_after


class ChatClient(Protocol):
    model: str

    def complete(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> dict[str, Any]:
        """Return the assistant message (``content`` and optional ``tool_calls``)."""


def retry_after_seconds(response: httpx.Response) -> float | None:
    value = response.headers.get("retry-after")
    try:
        return max(float(value), 0.0) if value is not None else None
    except ValueError:
        return None


class OpenAICompatibleClient:
    def __init__(self, base_url: str, api_key: str, model: str, max_tokens: int, timeout: float,
                 transport: httpx.BaseTransport | None = None,
                 sleep: Callable[[float], None] = time.sleep):
        self.url = base_url.rstrip("/") + "/chat/completions"
        self.model = model
        self.max_tokens = max_tokens
        self.sleep = sleep
        # Local servers (Ollama, LM Studio) take no key: send no Authorization header then.
        headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        self.http = httpx.Client(timeout=timeout, transport=transport, headers=headers)

    def complete(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> dict[str, Any]:
        payload: dict[str, Any] = {"model": self.model, "messages": messages, "max_tokens": self.max_tokens}
        if tools:
            payload["tools"] = tools
            payload["tool_choice"] = "auto"
        for attempt in range(2):
            try:
                response = self.http.post(self.url, json=payload)
            except httpx.HTTPError as error:
                if attempt == 0:
                    continue
                raise ChatUnavailable("Không kết nối được dịch vụ AI, thử lại sau.") from error
            status = response.status_code
            if status == 429:
                if DAILY_LIMIT.search(response.text or ""):
                    raise ChatUnavailable("Chatbot đã dùng hết hạn mức trong ngày, thử lại vào ngày mai.")
                wait = retry_after_seconds(response)
                if attempt == 0 and wait is not None and wait <= MAX_WAIT_SECONDS:
                    self.sleep(wait)
                    continue
                raise ChatUnavailable("Chatbot đang quá tải, thử lại sau ít phút.",
                                      retry_after=int(wait) + 1 if wait is not None else 60)
            if status >= 500:
                if attempt == 0:
                    continue
                raise ChatUnavailable("Dịch vụ AI đang lỗi, thử lại sau.")
            if status >= 400:
                raise ChatUnavailable(f"Dịch vụ AI từ chối yêu cầu (HTTP {status}).")
            try:
                message = response.json()["choices"][0]["message"]
            except (ValueError, KeyError, IndexError, TypeError) as error:
                raise ChatUnavailable(INVALID_RESPONSE) from error
            # A null or odd message would otherwise crash the tool loop (500) instead of a clean 503.
            calls = message.get("tool_calls") if isinstance(message, dict) else None
            if not isinstance(message, dict) or not isinstance(calls or [], list) or any(
                    not isinstance(call, dict) or not isinstance(call.get("function") or {}, dict)
                    for call in calls or []):
                raise ChatUnavailable(INVALID_RESPONSE)
            return message
        raise ChatUnavailable("Dịch vụ AI đang lỗi, thử lại sau.")
