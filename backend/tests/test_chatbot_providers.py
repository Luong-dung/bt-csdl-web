"""W49-01: choosing the chat model service from settings (no network)."""
from types import SimpleNamespace

import pytest

from modules.chatbot.client import OpenAICompatibleClient
from modules.chatbot.providers import PROVIDERS, Provider, build_client


def settings(**changes):
    values = dict(CHAT_PROVIDER='groq', CHAT_API_KEY='', GROQ_API_KEY='', CHAT_BASE_URL='', CHAT_MODEL='',
                  CHAT_MAX_TOKENS=800, CHAT_TIMEOUT_SECONDS=30.0)
    return SimpleNamespace(**{**values, **changes})


def test_groq_is_off_without_a_key():
    assert build_client(settings()) is None


@pytest.mark.parametrize('keys', [{'GROQ_API_KEY': 'g-key'}, {'CHAT_API_KEY': 'g-key'}])
def test_groq_defaults(keys):
    client = build_client(settings(**keys))
    assert isinstance(client, OpenAICompatibleClient)
    assert client.url == 'https://api.groq.com/openai/v1/chat/completions'
    assert client.model == 'openai/gpt-oss-120b'
    assert client.http.headers['authorization'] == 'Bearer g-key'


def test_groq_key_is_not_sent_to_another_provider():
    assert build_client(settings(CHAT_PROVIDER='openrouter', GROQ_API_KEY='g-key', CHAT_MODEL='m')) is None


def test_local_server_needs_no_key_but_a_model():
    assert build_client(settings(CHAT_PROVIDER='ollama')) is None
    client = build_client(settings(CHAT_PROVIDER=' Ollama ', CHAT_MODEL='qwen3:8b'))
    assert client.url == 'http://localhost:11434/v1/chat/completions' and client.model == 'qwen3:8b'
    assert 'authorization' not in client.http.headers


def test_overrides_and_generic_openai_compatible():
    assert build_client(settings(CHAT_PROVIDER='openai_compatible', CHAT_MODEL='m')) is None  # no URL
    client = build_client(settings(CHAT_PROVIDER='openai_compatible', CHAT_MODEL='m',
                                   CHAT_BASE_URL='http://gpu-box:8000/v1/'))
    assert client.url == 'http://gpu-box:8000/v1/chat/completions'


def test_unknown_provider_turns_the_chatbot_off():
    assert build_client(settings(CHAT_PROVIDER='nope', CHAT_API_KEY='k')) is None


def test_a_new_provider_can_bring_its_own_client(monkeypatch):
    made = []

    class OtherClient:
        def __init__(self, *args):
            made.append(args)
            self.model = args[2]

        def complete(self, messages, tools):
            return {'content': 'ok'}

    monkeypatch.setitem(PROVIDERS, 'other', Provider('https://other.example/v1', 'other-model', factory=OtherClient))
    client = build_client(settings(CHAT_PROVIDER='other', CHAT_API_KEY='k'))
    assert isinstance(client, OtherClient)
    assert made == [('https://other.example/v1', 'k', 'other-model', 800, 30.0)]
