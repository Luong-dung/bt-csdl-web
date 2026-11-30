"""W49-01: which chat model service the chatbot talks to (ADR-002).

To add a service, add one ``Provider`` to ``PROVIDERS``:
- an OpenAI-compatible API (OpenRouter, OpenAI, Gemini's OpenAI endpoint, vLLM...) or a local server
  (Ollama, LM Studio) only needs its default URL/model and whether it needs a key;
- a service with another wire format (e.g. Claude's Messages API) also needs its own client class
  implementing ``ChatClient.complete`` (OpenAI-style messages and tools in, assistant message out),
  passed as ``factory``.
Then set ``CHAT_PROVIDER`` (and ``CHAT_MODEL``/``CHAT_BASE_URL``/``CHAT_API_KEY`` when needed).
"""
import logging
from dataclasses import dataclass
from typing import Any, Callable

from modules.chatbot.client import ChatClient, OpenAICompatibleClient

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Provider:
    base_url: str
    model: str  # default; empty means CHAT_MODEL is required
    needs_key: bool = True
    factory: Callable[..., ChatClient] = OpenAICompatibleClient


PROVIDERS: dict[str, Provider] = {
    "groq": Provider("https://api.groq.com/openai/v1", "openai/gpt-oss-120b"),
    "openrouter": Provider("https://openrouter.ai/api/v1", ""),
    "ollama": Provider("http://localhost:11434/v1", "", needs_key=False),
    "lmstudio": Provider("http://localhost:1234/v1", "", needs_key=False),
    # Any other OpenAI-compatible server: set CHAT_BASE_URL and CHAT_MODEL (key optional).
    "openai_compatible": Provider("", "", needs_key=False),
}


def build_client(settings: Any) -> ChatClient | None:
    """The configured client, or None (chatbot off) when the configuration is incomplete."""
    name = (settings.CHAT_PROVIDER or "").strip().lower()
    provider = PROVIDERS.get(name)
    if provider is None:
        logger.warning("Chatbot off: unknown CHAT_PROVIDER %r (known: %s)", name, ", ".join(PROVIDERS))
        return None
    key = settings.CHAT_API_KEY or (settings.GROQ_API_KEY if name == "groq" else "")
    base_url = settings.CHAT_BASE_URL or provider.base_url
    model = settings.CHAT_MODEL or provider.model
    if (provider.needs_key and not key) or not base_url or not model:
        return None
    return provider.factory(base_url, key, model, settings.CHAT_MAX_TOKENS, settings.CHAT_TIMEOUT_SECONDS)
