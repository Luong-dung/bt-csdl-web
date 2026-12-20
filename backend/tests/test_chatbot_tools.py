"""W49-02: chatbot read tools on the W48-01 demo scenario (SQLite by default, PostgreSQL with --postgres).

Each tool must return what an anonymous visitor sees through the public API, so results are compared
with the real endpoints on the same data. Sample questions (ADR-002) run through the tool loop with a
scripted model: no real model is called.
"""
import json
from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from config.database import get_db
from main import create_app
from modules.chatbot.service import run_chat
from modules.chatbot.tools import TOO_LONG, TOOLS, fit_page, run_tool
from modules.teams.models import Team
from modules.tournaments.models import Tournament
from seed_demo_scenario import CUP, DRAFT, LEAGUE, OPEN
from test_bracket_foundation import bracket_case  # noqa: F401  (fixture)
from test_bracket_read import build
from test_catalog_api import session_factory  # noqa: F401  (fixture)
from test_chatbot import FakeClient, tool_call
from test_match_foundation import match_case  # noqa: F401  (fixture)
from test_permissions import access  # noqa: F401  (fixture)
from test_seed_demo_scenario import connection, seed_all, session  # noqa: F401  (fixture)

pytestmark = pytest.mark.postgres

TODAY = date(2027, 1, 10)  # the scenario then schedules unplayed matches on 2027-01-11 19:00/21:00 (VN)
SENSITIVE_KEYS = {'email', 'password', 'password_hash', 'created_by', 'user_id', 'username', 'roster',
                  'registration_id', 'assignment_id', 'details', 'real_name'}


@pytest.fixture
def scenario(connection):  # noqa: F811
    seed_all(connection, today=TODAY)
    with session(connection) as db:
        ids = dict(db.execute(select(Tournament.name, Tournament.tournament_id)).all())
    app = create_app()

    def override_db():
        with session(connection) as db:
            yield db

    app.dependency_overrides[get_db] = override_db
    return {'connection': connection, 'ids': ids, 'api': TestClient(app)}


def call(scenario, tool, **arguments):
    with session(scenario['connection']) as db:
        return json.loads(run_tool(db, tool, json.dumps(arguments)))


def api(scenario, path):
    response = scenario['api'].get('/api/v1' + path)
    assert response.status_code == 200, response.text
    return response.json()


def keys(value):
    if isinstance(value, dict):
        return set(value) | set().union(*(keys(v) for v in value.values()))
    if isinstance(value, list):
        return set().union(*(keys(v) for v in value)) if value else set()
    return set()


def test_every_tool_is_read_only_with_a_strict_schema():
    assert set(TOOLS) == {'search_tournaments', 'get_tournament', 'get_standings', 'get_bracket',
                          'list_matches', 'search_teams', 'list_games', 'get_team_members'}
    for tool in TOOLS.values():
        assert tool.kind == 'read'
        assert tool.schema()['function']['parameters']['additionalProperties'] is False


@pytest.mark.parametrize('name', [CUP, OPEN])
def test_standings_and_bracket_match_the_public_api(scenario, name):
    tid = scenario['ids'][name]
    public = api(scenario, f'/tournaments/{tid}/bracket/standings')
    tool = call(scenario, 'get_standings', tournament_id=tid)
    assert tool['status'] == public['status']
    assert [(r['team_id'], r['team'], r['rank'], r['wins'], r['losses'], r['matches_played']) for r in tool['items']] == [
        (i['team']['team_id'], i['team']['name'], i['rank'], i['wins'], i['losses'], i['matches_played'])
        for i in public['items']]

    bracket = api(scenario, f'/tournaments/{tid}/bracket')
    tool = call(scenario, 'get_bracket', tournament_id=tid)
    assert [(m['match_id'], m['status'], m['bracket_round'], m['position']) for m in tool['matches']] == [
        (n['match']['match_id'], n['match']['status'], n['round_index'], n['position']) for n in bracket['matches']]
    for mine, node in zip(tool['matches'], bracket['matches']):
        result = node['match']['result']
        assert ('score' in mine) == (result is not None)
        if result:
            assert mine['score'] == f"{result['score_team1']}-{result['score_team2']}"
    remaining = call(scenario, 'get_bracket', tournament_id=tid, part='remaining_teams')
    assert remaining['remaining_teams'] == [i['team']['name'] for i in public['items'] if i['rank'] is None]
    assert tool['remaining_team_count'] == len(remaining['remaining_teams'])
    assert len(call(scenario, 'get_bracket', tournament_id=tid, round=1)['matches']) == 2


@pytest.mark.parametrize('name', [CUP, OPEN, LEAGUE, DRAFT])
def test_tournament_detail_lists_only_approved_teams(scenario, name):
    tid = scenario['ids'][name]
    detail = call(scenario, 'get_tournament', tournament_id=tid)
    public = api(scenario, f'/tournaments/{tid}')
    assert (detail['name'], detail['status'], detail['start_date']) == (public['name'], public['status'],
                                                                         public['start_date'])
    assert detail['approved_teams'] == [{'team_id': t['team_id'], 'name': t['name']}
                                        for t in api(scenario, f'/tournaments/{tid}/teams')]
    assert detail['has_bracket'] == (name in (CUP, OPEN))


def test_champion_only_after_the_final(scenario):
    cup = call(scenario, 'get_tournament', tournament_id=scenario['ids'][CUP])
    [first] = [r for r in call(scenario, 'get_standings', tournament_id=scenario['ids'][CUP])['items'] if r['rank'] == 1]
    assert cup['standings_status'] == 'FINAL' and cup['champion'] == first['team']
    final = call(scenario, 'get_bracket', tournament_id=scenario['ids'][CUP], round=2)['matches'][0]
    assert final['winner'] == cup['champion']
    open_ = call(scenario, 'get_tournament', tournament_id=scenario['ids'][OPEN])
    assert open_['standings_status'] == 'PROVISIONAL' and open_['champion'] is None
    assert call(scenario, 'get_bracket', tournament_id=scenario['ids'][OPEN])['remaining_team_count'] == 3


def test_upcoming_and_recent_matches(scenario):
    upcoming = call(scenario, 'list_matches')
    # Only the Open still has matches to play: semifinal 2 tomorrow 19:00, then the final at 21:00.
    assert [(m['tournament_id'], m['scheduled_at']) for m in upcoming] == [
        (scenario['ids'][OPEN], '2027-01-11 19:00'), (scenario['ids'][OPEN], '2027-01-11 21:00')]
    assert upcoming[0]['team1'] and upcoming[0]['team2'] and 'score' not in upcoming[0]
    assert upcoming[1]['team2'] is None  # final waits for the semifinal 2 winner

    team = upcoming[0]['team1']
    assert [m['match_id'] for m in call(scenario, 'list_matches', team_name=team.upper())] == [upcoming[0]['match_id']]
    recent = call(scenario, 'list_matches', when='recent', limit=10)
    assert len(recent) == 4 and all(m['status'] == 'COMPLETED' and m['winner'] for m in recent)
    assert [m['scheduled_at'] for m in recent] == sorted((m['scheduled_at'] for m in recent), reverse=True)
    assert call(scenario, 'list_matches', tournament_id=scenario['ids'][CUP]) == []
    assert len(call(scenario, 'list_matches', tournament_id=scenario['ids'][CUP], when='recent')) == 3


def test_team_search_shows_only_approved_tournaments(scenario):
    [bravo] = call(scenario, 'search_teams', name='bravo')
    # Bravo is APPROVED in Cup and Open but only PENDING in the League: the League is not public for it.
    assert {t['name'] for t in bravo['tournaments']} == {CUP, OPEN}
    assert [t['tag'] for t in call(scenario, 'search_teams', name='DEMO48C')] == ['DEMO48C']
    assert call(scenario, 'search_teams', name='%') == [] and call(scenario, 'search_teams', name='_') == []


@pytest.mark.parametrize('name,arguments,message', [
    ('get_standings', {'tournament_id': 'draft'}, 'chưa có nhánh đấu'),
    ('get_bracket', {'tournament_id': 'draft'}, 'chưa có nhánh đấu'),
    ('get_tournament', {'tournament_id': 999999}, 'Không tìm thấy giải #999999'),
    ('get_standings', {'tournament_id': 999999}, 'Không tìm thấy giải'),
    ('get_bracket', {'tournament_id': 999999}, 'Không tìm thấy giải'),
    ('list_matches', {'tournament_id': 999999}, 'Không tìm thấy giải'),
    ('get_tournament', {'tournament_id': 0}, 'Tham số không hợp lệ'),
    ('get_bracket', {'tournament_id': 'draft', 'round': 7}, 'Tham số không hợp lệ'),
    ('list_matches', {'when': 'tomorrow'}, 'Tham số không hợp lệ'),
    ('search_teams', {}, 'Tham số không hợp lệ'),
    ('get_standings', {'tournament_id': 'draft', 'user_id': 1}, 'Tham số không hợp lệ'),
])
def test_errors_are_returned_to_the_model(scenario, name, arguments, message):
    if arguments.get('tournament_id') == 'draft':
        arguments = arguments | {'tournament_id': scenario['ids'][DRAFT]}
    assert message in call(scenario, name, **arguments)['error']


def test_no_tool_result_exposes_private_fields(scenario):
    results = [call(scenario, 'search_tournaments', limit=10), call(scenario, 'search_teams', name='demo', limit=10),
               call(scenario, 'list_matches', limit=10), call(scenario, 'list_matches', when='recent', limit=10),
               call(scenario, 'list_games'), call(scenario, 'get_team_members', team='DEMO43')]
    for tid in scenario['ids'].values():
        results += [call(scenario, name, tournament_id=tid) for name in ('get_tournament', 'get_standings', 'get_bracket')]
    text = json.dumps(results, ensure_ascii=False)
    assert '@' not in text and 'demo_player' not in text and 'demo_manager' not in text
    assert not keys(results) & SENSITIVE_KEYS


def ask(scenario, question, *replies):
    model = FakeClient(*replies)
    with session(scenario['connection']) as db:
        result = run_chat(db, model, question, max_tool_rounds=4, max_tool_result_chars=4000)
    tool_results = [json.loads(m['content']) for m in model.calls[-1]['messages'] if m['role'] == 'tool']
    return result, tool_results


def answer(text):
    return {'role': 'assistant', 'content': text}


def test_games_total_matches_catalog(scenario):
    games = api(scenario, '/catalog/games')
    listing = call(scenario, 'list_games')
    assert listing == {'total': len(games), 'games': [game['name'] for game in games], 'next_offset': None}
    assert call(scenario, 'list_games', offset=len(games)) == {
        'total': len(games), 'games': [], 'next_offset': None,
    }


def test_team_member_answer_is_rendered_without_sending_handles_to_model(scenario):
    team = call(scenario, 'get_team_members', team='demo43')
    assert team['tag'] == 'DEMO43'
    assert call(scenario, 'get_team_members', team=team['name']) == team
    assert len(call(scenario, 'get_team_members', team='W48 Demo')['matching_teams']) > 1
    members = api(scenario, f"/teams/{team['team_id']}/members")
    model = FakeClient({'tool_calls': [tool_call('get_team_members', {'team': 'DEMO43'})]})
    with session(scenario['connection']) as db:
        result = run_chat(db, model, 'Đội DEMO43 gồm những ai?', 4, 4000)
    assert result.tools_used == ['get_team_members']
    assert len(model.calls) == 1
    for member in members:
        assert member['username'] in result.answer
        assert member['username'] not in json.dumps(model.calls)


def test_sample_question_team_rank(scenario):
    tid = scenario['ids'][CUP]
    [row] = [r for r in call(scenario, 'get_standings', tournament_id=tid)['items'] if r['team'] == 'W48 Demo Bravo']
    result, [tool] = ask(scenario, 'Đội W48 Demo Bravo đứng hạng mấy ở W48 Demo Cup?',
                         {'tool_calls': [tool_call('get_standings', {'tournament_id': tid, 'team_name': 'bravo'})]},
                         answer(f"W48 Demo Bravo hạng {row['rank']} ở giải #{tid}."))
    assert tool['items'] == [row] and result.tools_used == ['get_standings']


def test_sample_question_next_match(scenario):
    result, [tool] = ask(scenario, 'Trận tiếp theo là trận nào?',
                         {'tool_calls': [tool_call('list_matches', {'when': 'upcoming', 'limit': 1})]},
                         answer('Trận tiếp theo lúc 19:00 ngày 11/01/2027.'))
    assert tool[0]['scheduled_at'] == '2027-01-11 19:00' and result.tools_used == ['list_matches']


def test_sample_question_champion_needs_search_then_detail(scenario):
    tid = scenario['ids'][CUP]
    result, tools = ask(
        scenario, 'Đội nào vô địch W48 Demo Cup?',
        {'tool_calls': [tool_call('search_tournaments', {'name': 'demo cup'})]},
        {'tool_calls': [tool_call('get_tournament', {'tournament_id': tid}, 'call_2')]},
        answer('Đội vô địch là ...'))
    assert [t['tournament_id'] for t in tools[0]] == [tid]
    assert tools[1]['champion'] == call(scenario, 'get_tournament', tournament_id=tid)['champion'] is not None
    assert result.tools_used == ['search_tournaments', 'get_tournament']


def test_sample_question_teams_left_in_bracket(scenario):
    tid = scenario['ids'][OPEN]
    result, [tool] = ask(scenario, 'W48 Demo Open còn những đội nào chưa bị loại?',
                         {'tool_calls': [tool_call('get_bracket', {'tournament_id': tid,
                                                                   'part': 'remaining_teams'})]},
                         answer('Còn 3 đội.'))
    standings = call(scenario, 'get_standings', tournament_id=tid)['items']
    assert tool['remaining_teams'] == [r['team'] for r in standings if r['still_in_bracket']]
    assert len(tool['remaining_teams']) == 3 and result.tools_used == ['get_bracket']


def test_sample_question_out_of_scope_calls_no_tool(scenario):
    model_reply = answer('Xin lỗi, mình chỉ tra cứu được giải đấu, nhánh đấu, lịch trận và đội trong hệ thống.')
    result, tools = ask(scenario, 'Thời tiết Hà Nội mai thế nào?', model_reply)
    assert tools == [] and result.tools_used == [] and result.answer == model_reply['content']


def test_cancelled_bracket_has_no_team_still_competing(scenario):
    """Review DUNG P2: a bracket cancelled midway must not answer "which teams are left?" with live teams."""
    tid = scenario['ids'][OPEN]
    before = call(scenario, 'get_standings', tournament_id=tid)['items']
    with session(scenario['connection']) as db:
        db.get(Tournament, tid).status = 'CANCELLED'
        db.commit()
    public = api(scenario, f'/tournaments/{tid}/bracket/standings')
    standings = call(scenario, 'get_standings', tournament_id=tid)
    bracket = call(scenario, 'get_bracket', tournament_id=tid, part='remaining_teams')
    assert public['status'] == standings['status'] == bracket['status'] == 'CANCELLED'
    assert bracket['remaining_teams'] == [] and bracket['remaining_team_count'] == 0 and not any(r['still_in_bracket'] for r in standings['items'])
    # Ranks already decided stay; teams never knocked out keep rank null (as the public table).
    assert [(r['team'], r['rank']) for r in standings['items']] == [(r['team'], r['rank']) for r in before]
    assert call(scenario, 'get_tournament', tournament_id=tid)['champion'] is None


def test_fit_page_keeps_whole_items_within_the_budget():
    result = {'id': 1, 'items': [{'n': 'x' * 20}] * 10}
    full = fit_page(result, 'items', 0, 10_000)
    assert full['items'] == result['items'] and (full['total'], full['offset'], full['next_offset']) == (10, 0, None)
    page = fit_page(result, 'items', 0, 150)
    assert 0 < len(page['items']) < 10 and page['next_offset'] == len(page['items'])
    assert len(json.dumps(page, ensure_ascii=False)) <= 150
    assert fit_page(result, 'items', 50, 150) == {'id': 1, 'items': [], 'total': 10, 'offset': 10,
                                                  'next_offset': None}
    assert fit_page(result, 'items', 0, 40) is None


@pytest.fixture
def big_bracket(access, session_factory, bracket_case):  # noqa: F811
    """64 teams whose names have 80 characters (the API allows 100) and a long description:
    the largest results the bracket, standings and team lists can give."""
    client, headers, _, teams, roles = access
    ids, created = build(client, headers, session_factory, bracket_case, roles, teams, 64)
    team_ids = [created['matches'][i]['match'][side]['team_id'] for i in range(32) for side in ('team1', 'team2')]
    with session_factory.begin() as db:
        for index, team in enumerate(db.scalars(select(Team).where(Team.team_id.in_(team_ids)))):
            team.name = f'Đội thi đấu số {index:02d} '.ljust(80, 'x')
        db.get(Tournament, ids['tid']).description = 'Mô tả rất dài. ' * 400
    return ids['tid'], [node['match']['match_id'] for node in created['matches']]


def follow(db, tool, key, budget, **arguments):
    """Every page of a paged list, following next_offset; each page must fit the budget."""
    items, offset, pages = [], 0, 0
    while offset is not None:
        reply = run_tool(db, tool, arguments | {'offset': offset}, budget)
        assert len(reply) <= budget and reply != TOO_LONG
        page = json.loads(reply)
        items, offset, pages = items + page[key], page['next_offset'], pages + 1
        assert page['total'] >= len(items)
    assert page['total'] == len(items)
    return items, pages


def test_sixty_four_team_bracket_is_paged_as_valid_json(big_bracket, session_factory):  # noqa: F811
    """Review DUNG P1: a 64-team bracket (63 matches, ~12k chars) used to be cut mid-JSON at 4000 chars;
    then 64 long team names in every page left no room for matches. Both lists are now fetched apart."""
    tid, match_ids = big_bracket
    budget = 4000
    model = FakeClient({'tool_calls': [
        tool_call('get_bracket', {'tournament_id': tid}),
        tool_call('get_bracket', {'tournament_id': tid, 'round': 1}, 'call_2'),
        tool_call('get_bracket', {'tournament_id': tid, 'part': 'remaining_teams'}, 'call_3')]}, answer('...'))
    with session_factory() as db:
        result = run_chat(db, model, 'Nhánh đấu thế nào?', max_tool_rounds=4, max_tool_result_chars=budget)
    replies = [m['content'] for m in model.calls[-1]['messages'] if m['role'] == 'tool']
    assert result.tools_used == ['get_bracket'] * 3 and TOO_LONG not in replies
    for reply, key, total in zip(replies, ('matches', 'matches', 'remaining_teams'), (63, 32, 64)):
        assert len(reply) <= budget
        page = json.loads(reply)
        assert page['remaining_team_count'] == 64 and page['total'] == total and page['offset'] == 0
        assert 0 < len(page[key]) == page['next_offset'] < total
    with session_factory() as db:
        matches, _ = follow(db, 'get_bracket', 'matches', budget, tournament_id=tid)
        first_round, _ = follow(db, 'get_bracket', 'matches', budget, tournament_id=tid, round=1)
        remaining, _ = follow(db, 'get_bracket', 'remaining_teams', budget, tournament_id=tid, part='remaining_teams')
    assert [m['match_id'] for m in matches] == match_ids and [m['match_id'] for m in first_round] == match_ids[:32]
    assert len(set(remaining)) == 64 and all(len(name) == 80 for name in remaining)


def test_sixty_four_team_standings_and_teams_are_paged(big_bracket, session_factory):  # noqa: F811
    tid, _ = big_bracket
    with session_factory() as db:
        rows, pages = follow(db, 'get_standings', 'items', 4000, tournament_id=tid)
        assert len(rows) == len({r['team_id'] for r in rows}) == 64 and pages > 1
        teams, pages = follow(db, 'get_tournament', 'approved_teams', 4000, tournament_id=tid)
        assert len(teams) == len({t['team_id'] for t in teams}) >= 64 and pages > 1
        detail = json.loads(run_tool(db, 'get_tournament', {'tournament_id': tid}, 4000))
    assert len(detail['description']) == 501 and detail['description'].endswith('…')


def test_many_long_stages_keep_tournament_detail(access, big_bracket, session_factory):  # noqa: F811
    """Review DUNG P2: 50 stages with 80-character names, created through the public API, used to sit
    in every page of get_tournament, which then gave TOO_LONG at every offset and lost the tournament
    itself. Teams and stages are now fetched apart, each paged, with counts in every page."""
    client, headers, *_ = access
    tid, _ = big_bracket
    names = [f'Vòng đấu số {i:02d} '.ljust(80, 'x') for i in range(50)]
    for i, name in enumerate(names):
        response = client.post(f'/api/v1/tournaments/{tid}/stages', headers=headers('organizer'),
                               json={'name': name, 'sequence_order': 100 + i})
        assert response.status_code == 201, response.text
    public = client.get(f'/api/v1/tournaments/{tid}').json()
    budget = 4000
    model = FakeClient({'tool_calls': [
        tool_call('get_tournament', {'tournament_id': tid}),
        tool_call('get_tournament', {'tournament_id': tid, 'part': 'stages'}, 'call_2'),
        tool_call('get_tournament', {'tournament_id': tid, 'part': 'stages', 'offset': 20}, 'call_3')]},
        answer('...'))
    with session_factory() as db:
        result = run_chat(db, model, 'Giải này có những vòng nào?', max_tool_rounds=4,
                          max_tool_result_chars=budget)
    replies = [m['content'] for m in model.calls[-1]['messages'] if m['role'] == 'tool']
    assert result.tools_used == ['get_tournament'] * 3 and TOO_LONG not in replies
    for reply in replies:
        page = json.loads(reply)
        assert len(reply) <= budget and (page['name'], page['status']) == (public['name'], public['status'])
        assert page['stage_count'] >= 50 and page['approved_team_count'] >= 64
    assert 'stages' not in json.loads(replies[0]) and json.loads(replies[2])['offset'] == 20
    with session_factory() as db:
        stages, pages = follow(db, 'get_tournament', 'stages', budget, tournament_id=tid, part='stages')
    assert stages[-50:] == names and pages > 1


def test_tournament_search_accepts_missing_punctuation(access, session_factory):
    with session_factory.begin() as db:
        db.add(Tournament(name="PNGA: Holi Edition", game_id=1, start_date=date(2025, 3, 22)))
    with session_factory() as db:
        rows = json.loads(run_tool(db, "search_tournaments", '{"name":"PNGA Holi Edition"}'))
    assert [row["name"] for row in rows] == ["PNGA: Holi Edition"]
