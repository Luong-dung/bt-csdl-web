"""W49-01: OpenAI-compatible client against a mocked HTTP transport (no network)."""
import json

import httpx
import pytest

from modules.chatbot.client import ChatUnavailable, OpenAICompatibleClient


def make_client(*responses):
    seen, queue, slept = [], list(responses), []

    def handler(request):
        seen.append(request)
        item = queue.pop(0)
        if isinstance(item, Exception):
            raise item
        return item

    client = OpenAICompatibleClient('https://api.example.test/openai/v1/', 'secret-key', 'm', 300, 5,
                                    transport=httpx.MockTransport(handler), sleep=slept.append)
    return client, seen, slept


def ok(message):
    return httpx.Response(200, json={'choices': [{'message': message}]})


def test_sends_model_tools_and_key():
    client, seen, _ = make_client(ok({'content': 'hi'}))
    assert client.complete([{'role': 'user', 'content': 'x'}], [{'type': 'function'}]) == {'content': 'hi'}
    [request] = seen
    assert str(request.url) == 'https://api.example.test/openai/v1/chat/completions'
    assert request.headers['authorization'] == 'Bearer secret-key'
    body = json.loads(request.content)
    assert body == {'model': 'm', 'messages': [{'role': 'user', 'content': 'x'}], 'max_tokens': 300,
                    'tools': [{'type': 'function'}], 'tool_choice': 'auto'}


def test_short_rate_limit_waits_once_then_succeeds():
    client, seen, slept = make_client(httpx.Response(429, headers={'retry-after': '2'}, text='TPM'),
                                      ok({'content': 'ok'}))
    assert client.complete([], [])['content'] == 'ok' and slept == [2.0] and len(seen) == 2


def test_long_rate_limit_is_reported_without_waiting():
    client, _, slept = make_client(httpx.Response(429, headers={'retry-after': '30'}, text='TPM'))
    with pytest.raises(ChatUnavailable) as error:
        client.complete([], [])
    assert slept == [] and error.value.retry_after == 31 and 'quá tải' in error.value.message


def test_daily_quota_is_reported():
    client, _, _ = make_client(httpx.Response(429, text='Rate limit reached ... tokens per day (TPD): Limit 200000'))
    with pytest.raises(ChatUnavailable, match='hết hạn mức trong ngày'):
        client.complete([], [])


def test_server_error_retries_once():
    client, seen, _ = make_client(httpx.Response(503), httpx.Response(502))
    with pytest.raises(ChatUnavailable, match='đang lỗi'):
        client.complete([], [])
    assert len(seen) == 2


def test_network_error_retries_once_then_succeeds():
    client, seen, _ = make_client(httpx.ConnectError('down'), ok({'content': 'ok'}))
    assert client.complete([], [])['content'] == 'ok' and len(seen) == 2


@pytest.mark.parametrize('response', [httpx.Response(401, text='bad key'), httpx.Response(200, json={'x': 1}),
                                      httpx.Response(200, text='not json')])
def test_bad_responses_raise_without_leaking_the_key(response):
    client, _, _ = make_client(response)
    with pytest.raises(ChatUnavailable) as error:
        client.complete([], [])
    assert 'secret-key' not in error.value.message


@pytest.mark.parametrize('message', [None, 'text', [], {'content': 'x', 'tool_calls': 'oops'},
                                     {'tool_calls': [None]}, {'tool_calls': [{'id': 'a', 'function': 'x'}]}])
def test_malformed_message_is_reported_not_returned(message):
    """Review #130: a null/odd message used to reach the tool loop and crash it (500)."""
    client, _, _ = make_client(httpx.Response(200, json={'choices': [{'message': message}]}))
    with pytest.raises(ChatUnavailable, match='không hợp lệ'):
        client.complete([], [])
