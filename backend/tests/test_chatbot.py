"""W49-01: chatbot endpoint, tool loop and chat_messages history (ADR-002). No real model is called."""
import json
from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from config.database import get_db
from main import create_app
from modules.chatbot.client import ChatUnavailable
from modules.chatbot.models import ChatMessage
from modules.chatbot.rate_limit import RateLimiter
from modules.chatbot.service import FALLBACK_ANSWER, TOO_MANY_ROUNDS, run_chat
from modules.chatbot.tools import TOO_LONG, TOOLS, run_tool, tool_schemas
from modules.tournaments.models import Tournament
from routes.chat import get_chat_client, get_rate_limiter
from test_catalog_api import session_factory  # noqa: F401  (fixture)

pytestmark = pytest.mark.postgres

CHAT = '/api/v1/chat'


class FakeClient:
    """Plays back scripted assistant messages and records what it was sent."""
    model = 'fake-model'

    def __init__(self, *replies):
        self.replies = list(replies)
        self.calls = []

    def complete(self, messages, tools):
        self.calls.append({'messages': [dict(m) for m in messages], 'tools': tools})
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply


def tool_call(name, arguments, call_id='call_1'):
    args = arguments if isinstance(arguments, str) else json.dumps(arguments)
    return {'id': call_id, 'type': 'function', 'function': {'name': name, 'arguments': args}}


def make_app(session_factory, client, limiter=None):
    app = create_app()

    def override_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_chat_client] = lambda: client
    app.dependency_overrides[get_rate_limiter] = lambda: limiter or RateLimiter()
    return TestClient(app)


def history(session_factory):
    with session_factory() as db:
        return db.scalars(select(ChatMessage).order_by(ChatMessage.message_id)).all()


@pytest.fixture
def tournaments(session_factory):
    with session_factory.begin() as db:
        db.add_all([
            Tournament(name='W49 Demo Cup', game_id=1, start_date=date(2026, 11, 1), status='COMPLETED'),
            Tournament(name='W49 Demo League', game_id=1, start_date=date(2026, 12, 1), status='UPCOMING'),
            Tournament(name='Khác', game_id=1, start_date=date(2026, 12, 5), status='ONGOING'),
        ])


def test_disabled_without_key_returns_503_and_stores_nothing(session_factory):
    api = make_app(session_factory, None)
    assert api.get(CHAT + '/status').json() == {'enabled': False}
    response = api.post(CHAT, json={'question': 'Giải nào đang diễn ra?'})
    assert response.status_code == 503 and response.json()['detail'] == 'Chatbot chưa được bật trên máy chủ.'
    assert response.headers['cache-control'] == 'no-store'
    assert history(session_factory) == []


def test_direct_answer_is_stored(session_factory):
    fake = FakeClient({'content': '<think>nghĩ</think> Xin chào!'})
    api = make_app(session_factory, fake)
    assert api.get(CHAT + '/status').json() == {'enabled': True}
    response = api.post(CHAT, json={'question': '  Chào bạn  ', 'session_id': 'sess-0001'})
    assert response.status_code == 200
    assert response.json() == {'session_id': 'sess-0001', 'answer': 'Xin chào!', 'tools_used': []}
    sent = fake.calls[0]
    assert sent['messages'][0]['role'] == 'system' and sent['messages'][1] == {'role': 'user', 'content': 'Chào bạn'}
    assert [t['function']['name'] for t in sent['tools']] == list(TOOLS)
    [row] = history(session_factory)
    assert (row.session_id, row.question, row.answer, row.status, row.tools_used, row.model) == (
        'sess-0001', 'Chào bạn', 'Xin chào!', 'ANSWERED', [], 'fake-model')
    assert row.latency_ms >= 0 and row.created_at is not None


def test_tool_call_round_trip(session_factory, tournaments):
    fake = FakeClient(
        {'content': None, 'tool_calls': [tool_call('search_tournaments', {'name': 'demo', 'status': 'COMPLETED'})]},
        {'content': 'Giải W49 Demo Cup đã kết thúc.'},
    )
    api = make_app(session_factory, fake)
    response = api.post(CHAT, json={'question': 'Giải Demo nào đã xong?'})
    assert response.status_code == 200 and response.json()['tools_used'] == ['search_tournaments']
    assert len(response.json()['session_id']) == 32  # generated when the client sends none
    second = fake.calls[1]['messages']
    assert second[2]['role'] == 'assistant' and second[2]['tool_calls'][0]['id'] == 'call_1'
    assert second[3]['role'] == 'tool' and second[3]['tool_call_id'] == 'call_1'
    result = json.loads(second[3]['content'])
    assert [t['name'] for t in result] == ['W49 Demo Cup']
    assert set(result[0]) == {'tournament_id', 'name', 'status', 'format', 'game', 'start_date', 'end_date'}
    assert history(session_factory)[0].tools_used == ['search_tournaments']


@pytest.mark.parametrize('name, arguments, error', [
    ('drop_database', {}, 'Không có tool'),
    ('search_tournaments', '{not json', 'Tham số không hợp lệ'),
    ('search_tournaments', {'status': 'DELETED'}, 'Tham số không hợp lệ'),
    ('search_tournaments', {'limit': 1000}, 'Tham số không hợp lệ'),
    ('search_tournaments', {'sql': 'DROP TABLE users'}, 'Tham số không hợp lệ'),
    ('search_tournaments', '[1, 2]', 'Tham số không hợp lệ'),
])
def test_bad_tool_calls_are_returned_to_the_model(session_factory, name, arguments, error):
    fake = FakeClient({'tool_calls': [tool_call(name, arguments)]}, {'content': 'Không tìm thấy.'})
    response = make_app(session_factory, fake).post(CHAT, json={'question': 'x'})
    assert response.status_code == 200 and response.json()['answer'] == 'Không tìm thấy.'
    assert error in json.loads(fake.calls[1]['messages'][3]['content'])['error']


def test_tool_rounds_are_capped(session_factory):
    calls = [{'tool_calls': [tool_call('search_tournaments', {}, f'c{i}')]} for i in range(10)]
    fake = FakeClient(*calls)
    with session_factory() as db:
        result = run_chat(db, fake, 'x', max_tool_rounds=2, max_tool_result_chars=4000)
    assert result.answer == TOO_MANY_ROUNDS and len(fake.calls) == 3


def test_calls_past_the_per_round_cap_get_an_error(session_factory):
    fake = FakeClient({'tool_calls': [tool_call('search_tournaments', {}, f'c{i}') for i in range(7)]},
                      {'content': 'ok'})
    with session_factory() as db:
        result = run_chat(db, fake, 'x', max_tool_rounds=4, max_tool_result_chars=4000)
    replies = [m for m in fake.calls[1]['messages'] if m['role'] == 'tool']
    assert len(replies) == 7 and result.tools_used == ['search_tournaments'] * 5
    assert all('error' in json.loads(m['content']) for m in replies[5:])


def test_too_long_tool_results_become_a_valid_json_error(session_factory, tournaments):
    fake = FakeClient({'tool_calls': [tool_call('search_tournaments', {})]}, {'content': ''})
    with session_factory() as db:
        result = run_chat(db, fake, 'x', max_tool_rounds=4, max_tool_result_chars=50)
    tool_reply = fake.calls[1]['messages'][3]['content']
    assert tool_reply == TOO_LONG and 'Kết quả quá dài' in json.loads(tool_reply)['error']
    assert result.answer == FALLBACK_ANSWER  # empty content after tools


def test_upstream_failure_is_503_and_stored_as_failed(session_factory):
    fake = FakeClient(ChatUnavailable('Chatbot đang quá tải, thử lại sau ít phút.', retry_after=20))
    response = make_app(session_factory, fake).post(CHAT, json={'question': 'x', 'session_id': 'sess-0002'})
    assert response.status_code == 503 and response.headers['retry-after'] == '20'
    assert response.json()['detail'] == 'Chatbot đang quá tải, thử lại sau ít phút.'
    [row] = history(session_factory)
    assert (row.status, row.answer, row.tools_used) == ('FAILED', None, [])


@pytest.mark.parametrize('payload', [
    {}, {'question': ''}, {'question': '   '}, {'question': 'x' * 501},
    {'question': 'x', 'session_id': 'short'}, {'question': 'x', 'session_id': 'có dấu cách 123'},
    {'question': 'x', 'extra': 1},
])
def test_invalid_request_is_422(session_factory, payload):
    fake = FakeClient()
    assert make_app(session_factory, fake).post(CHAT, json=payload).status_code == 422
    assert fake.calls == [] and history(session_factory) == []


def test_rate_limit_per_client(session_factory, monkeypatch):
    monkeypatch.setattr('routes.chat.get_settings', lambda: type('S', (), {
        'CHAT_RATE_LIMIT_PER_MINUTE': 2, 'CHAT_MAX_TOOL_ROUNDS': 4, 'CHAT_MAX_TOOL_RESULT_CHARS': 4000})())
    fake = FakeClient({'content': 'a'}, {'content': 'b'})
    api = make_app(session_factory, fake, RateLimiter())
    assert [api.post(CHAT, json={'question': 'x'}).status_code for _ in range(2)] == [200, 200]
    limited = api.post(CHAT, json={'question': 'x'})
    assert limited.status_code == 429 and 1 <= int(limited.headers['retry-after']) <= 61
    assert len(fake.calls) == 2 and len(history(session_factory)) == 2


def test_rate_limiter_window():
    now = [0.0]
    limiter = RateLimiter(clock=lambda: now[0])
    assert [limiter.check('a', 2) for _ in range(2)] == [None, None]
    assert limiter.check('a', 2) == 61 and limiter.check('b', 2) is None
    now[0] = 60.0
    assert limiter.check('a', 2) is None


def test_every_tool_is_read_only_and_schema_is_valid():
    assert TOOLS and all(tool.kind == 'read' for tool in TOOLS.values())
    for schema in tool_schemas():
        assert schema['type'] == 'function'
        params = schema['function']['parameters']
        assert params['type'] == 'object' and params.get('additionalProperties') is False


def test_search_tournaments_filters(session_factory, tournaments):
    with session_factory() as db:
        names = lambda args: [t['name'] for t in json.loads(run_tool(db, 'search_tournaments', args))]  # noqa: E731
        assert names({'name': 'DEMO'}) == ['W49 Demo League', 'W49 Demo Cup']
        assert names({'status': 'ONGOING'}) == ['Khác']
        assert names({'limit': 1}) == ['Khác']
        assert names({'name': 'không có'}) == []


def test_malformed_upstream_message_is_503_and_stored(session_factory):
    """Review #130: end to end with the real client, a null message gives 503 and a FAILED row."""
    import httpx

    from modules.chatbot.client import OpenAICompatibleClient
    transport = httpx.MockTransport(lambda request: httpx.Response(200, json={'choices': [{'message': None}]}))
    real = OpenAICompatibleClient('https://ai.example.test/v1', 'k', 'm', 100, 5, transport=transport)
    response = make_app(session_factory, real).post(CHAT, json={'question': 'x'})
    assert response.status_code == 503 and 'không hợp lệ' in response.json()['detail']
    assert [row.status for row in history(session_factory)] == ['FAILED']


def test_database_error_in_a_tool_goes_back_to_the_model(session_factory, monkeypatch):
    """Review #130: a DB error inside a tool is an error result, the session stays usable, the row saves."""
    from sqlalchemy.exc import OperationalError

    import modules.chatbot.tools as tools_module

    def broken(db, args):
        raise OperationalError('SELECT 1', {}, Exception('db down'))

    monkeypatch.setitem(tools_module.TOOLS, 'search_tournaments',
                        tools_module.ChatTool('search_tournaments', 'x', tools_module.SearchTournamentsArgs, broken))
    fake = FakeClient({'tool_calls': [tool_call('search_tournaments', {})]}, {'content': 'Lỗi dữ liệu.'})
    response = make_app(session_factory, fake).post(CHAT, json={'question': 'x'})
    assert response.status_code == 200 and response.json()['answer'] == 'Lỗi dữ liệu.'
    assert json.loads(fake.calls[1]['messages'][3]['content']) == {'error': 'Không đọc được dữ liệu, thử lại sau.'}
    assert [row.status for row in history(session_factory)] == ['ANSWERED']


def test_like_wildcards_in_names_are_literal(session_factory, tournaments):
    """Review #130: '%' or '_' from the model must not match every tournament."""
    with session_factory() as db:
        for pattern in ['%', '_', 'W49%Cup']:
            assert json.loads(run_tool(db, 'search_tournaments', {'name': pattern})) == []


def test_configured_client_is_built_once(monkeypatch):
    """Review #130: one client (and HTTP pool) per process, not one per request."""
    import routes.chat as chat_routes
    from test_chatbot_providers import settings as provider_settings

    monkeypatch.setattr(chat_routes, 'get_settings', lambda: provider_settings(GROQ_API_KEY='k'))
    chat_routes._configured_client.cache_clear()
    try:
        first = chat_routes.get_chat_client()
        assert first is not None and chat_routes.get_chat_client() is first
    finally:
        chat_routes._configured_client.cache_clear()
