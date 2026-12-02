"""W49-05: per-game scores (match_games) written with the match result, and public reads."""

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from modules.identity.models import AuditLog
from modules.tournaments.models import Match, MatchGame
from test_catalog_api import session_factory  # noqa: F401
from test_match_foundation import match_case  # noqa: F401
from test_permissions import access  # noqa: F401

pytestmark = pytest.mark.postgres

BO3 = [{'score_team1': 13, 'score_team2': 9}, {'score_team1': 10, 'score_team2': 13},
       {'score_team1': 13, 'score_team2': 11}]


def result_url(tid, mid):
    return f'/api/v1/tournaments/{tid}/matches/{mid}/result'


def games_url(tid, mid):
    return f'/api/v1/tournaments/{tid}/matches/{mid}/games'


def series(score1, score2, games):
    return {'score_team1': score1, 'score_team2': score2, 'games': games}


def stored_games(factory, mid):
    with factory() as db:
        return [(g.game_no, g.score_team1, g.score_team2, g.winner_id) for g in db.scalars(
            select(MatchGame).where(MatchGame.match_id == mid).order_by(MatchGame.game_no))]


def result_logs(factory):
    with factory() as db:
        return list(db.scalars(select(AuditLog).where(AuditLog.action == 'MATCH_RESULT_SUBMITTED')))


def match_status(factory, mid):
    with factory() as db:
        return db.get(Match, mid).status


@pytest.fixture
def ongoing(session_factory, match_case):  # noqa: F811
    with session_factory.begin() as db:
        db.get(Match, match_case['match']).status = 'ONGOING'
    return match_case


def test_result_with_games_is_stored_with_audit_and_read_publicly(access, session_factory, ongoing):  # noqa: F811
    client, headers, _, teams, _ = access
    tid, mid = ongoing['tid'], ongoing['match']
    response = client.put(result_url(tid, mid), headers=headers('organizer'), json=series(2, 1, BO3))
    assert response.status_code == 200, response.text
    # W45 response contract unchanged: games are read from their own endpoint.
    assert response.json()['result'] == {'score_team1': 2, 'score_team2': 1, 'winner_id': teams['Alpha']}
    alpha, beta = teams['Alpha'], teams['Beta']
    assert stored_games(session_factory, mid) == [(1, 13, 9, alpha), (2, 10, 13, beta), (3, 13, 11, alpha)]
    [log] = result_logs(session_factory)
    assert log.details['games'] == [
        {'game_no': 1, 'score_team1': 13, 'score_team2': 9, 'winner_id': alpha},
        {'game_no': 2, 'score_team1': 10, 'score_team2': 13, 'winner_id': beta},
        {'game_no': 3, 'score_team1': 13, 'score_team2': 11, 'winner_id': alpha}]

    # Anonymous reads: per match and per tournament (optionally one stage).
    expected = [{'match_id': mid, 'game_no': n, 'score_team1': a, 'score_team2': b, 'winner_id': w}
                for n, a, b, w in stored_games(session_factory, mid)]
    assert client.get(games_url(tid, mid)).json() == expected
    assert client.get(f'/api/v1/tournaments/{tid}/match-games').json() == expected
    assert client.get(f'/api/v1/tournaments/{tid}/match-games?stage_id={ongoing["stage"]}').json() == expected
    assert client.get(f'/api/v1/tournaments/{tid}/match-games?stage_id={ongoing["other_stage"]}').json() == []
    assert client.get(f'/api/v1/tournaments/{ongoing["other"]}/match-games').json() == []


def test_result_without_games_keeps_the_w45_contract(access, session_factory, ongoing):  # noqa: F811
    client, headers, *_ = access
    tid, mid = ongoing['tid'], ongoing['match']
    assert client.get(games_url(tid, mid)).json() == []  # no result yet
    response = client.put(result_url(tid, mid), headers=headers('admin'), json={'score_team1': 3, 'score_team2': 0})
    assert response.status_code == 200, response.text
    assert stored_games(session_factory, mid) == []
    assert 'games' not in result_logs(session_factory)[0].details
    assert client.get(games_url(tid, mid)).json() == []


def test_sweep_and_bo1_are_accepted(access, session_factory, ongoing):  # noqa: F811
    client, headers, _, teams, _ = access
    sweep = [{'score_team1': 0, 'score_team2': 1}] * 3
    response = client.put(result_url(ongoing['tid'], ongoing['match']), headers=headers('admin'),
                          json=series(0, 3, sweep))
    assert response.status_code == 200, response.text
    assert [g[3] for g in stored_games(session_factory, ongoing['match'])] == [teams['Beta']] * 3


@pytest.mark.parametrize('body', [
    series(2, 1, BO3[:2]),                                                     # fewer games than series score
    series(2, 0, BO3[:2]),                                                     # wins do not match series score
    series(2, 1, [BO3[0], BO3[2], BO3[1]]),                                    # last game won by the loser
    series(2, 1, [BO3[0], {'score_team1': 7, 'score_team2': 7}, BO3[2]]),      # drawn game
    series(1, 0, [{'score_team1': -1, 'score_team2': 0}]),                     # negative game score
    series(1, 0, [{'score_team1': 1, 'score_team2': 0, 'game_no': 1}]),        # unknown field
    series(1, 0, [{'score_team1': True, 'score_team2': 0}]),                   # not a strict int
    series(1, 0, []),                                                          # empty list: omit instead
    series(5, 0, [{'score_team1': 1, 'score_team2': 0}] * 5),                  # beyond BO7
    series(4, 4, [{'score_team1': 1, 'score_team2': 0}] * 8),                  # draw + too many games
    {'score_team1': 1, 'score_team2': 0, 'games': None, 'extra': 1},
])
def test_invalid_games_are_rejected_without_writes(access, session_factory, ongoing, body):  # noqa: F811
    client, headers, *_ = access
    response = client.put(result_url(ongoing['tid'], ongoing['match']), headers=headers('admin'), json=body)
    assert response.status_code == 422, response.text
    assert match_status(session_factory, ongoing['match']) == 'ONGOING'
    assert stored_games(session_factory, ongoing['match']) == [] and result_logs(session_factory) == []


def test_bo7_full_series_is_accepted(access, session_factory, ongoing):  # noqa: F811
    client, headers, *_ = access
    a, b = {'score_team1': 2, 'score_team2': 1}, {'score_team1': 1, 'score_team2': 2}
    response = client.put(result_url(ongoing['tid'], ongoing['match']), headers=headers('admin'),
                          json=series(4, 3, [a, b, a, b, a, b, a]))
    assert response.status_code == 200, response.text
    assert len(stored_games(session_factory, ongoing['match'])) == 7


def test_games_cannot_change_after_the_result_is_final(access, session_factory, ongoing):  # noqa: F811
    client, headers, *_ = access
    path, auth = result_url(ongoing['tid'], ongoing['match']), headers('admin')
    assert client.put(path, headers=auth, json=series(2, 1, BO3)).status_code == 200
    before = stored_games(session_factory, ongoing['match'])

    # Same payload, or the series score alone, is an idempotent replay (no new audit row).
    assert client.put(path, headers=auth, json=series(2, 1, BO3)).status_code == 200
    assert client.put(path, headers=auth, json={'score_team1': 2, 'score_team2': 1}).status_code == 200
    # Different game scores with the same series score: 409, nothing rewritten.
    changed = [BO3[0], BO3[1], {'score_team1': 13, 'score_team2': 5}]
    conflict = client.put(path, headers=auth, json=series(2, 1, changed))
    assert conflict.status_code == 409, conflict.text
    assert stored_games(session_factory, ongoing['match']) == before
    assert len(result_logs(session_factory)) == 1


def test_games_cannot_be_added_to_a_result_entered_without_them(access, session_factory, ongoing):  # noqa: F811
    client, headers, *_ = access
    path, auth = result_url(ongoing['tid'], ongoing['match']), headers('admin')
    assert client.put(path, headers=auth, json={'score_team1': 2, 'score_team2': 1}).status_code == 200
    assert client.put(path, headers=auth, json=series(2, 1, BO3)).status_code == 409
    assert stored_games(session_factory, ongoing['match']) == []


def test_games_need_permission_and_an_open_match(access, session_factory, match_case):  # noqa: F811
    client, headers, *_ = access
    path = result_url(match_case['tid'], match_case['match'])
    assert client.put(path, headers=headers('viewer'), json=series(2, 1, BO3)).status_code == 403
    assert client.put(path, json=series(2, 1, BO3)).status_code == 401
    # Match still PENDING: result is not open.
    assert client.put(path, headers=headers('admin'), json=series(2, 1, BO3)).status_code == 409
    assert stored_games(session_factory, match_case['match']) == []


def test_audit_failure_rolls_back_games(access, session_factory, ongoing, monkeypatch):  # noqa: F811
    client, headers, *_ = access

    def broken(*args, **kwargs):
        raise RuntimeError('audit store unavailable')
    monkeypatch.setattr('routes.match_results.record_audit', broken)
    with pytest.raises(RuntimeError, match='audit store unavailable'):
        client.put(result_url(ongoing['tid'], ongoing['match']), headers=headers('admin'), json=series(2, 1, BO3))
    assert match_status(session_factory, ongoing['match']) == 'ONGOING'
    assert stored_games(session_factory, ongoing['match']) == []


def test_read_endpoints_return_404_for_unknown_or_foreign_match(access, ongoing):  # noqa: F811
    client, *_ = access
    assert client.get(games_url(ongoing['tid'], 999999)).status_code == 404
    assert client.get(games_url(ongoing['other'], ongoing['match'])).status_code == 404
    assert client.get(games_url(999999, ongoing['match'])).status_code == 404
    assert client.get('/api/v1/tournaments/999999/match-games').status_code == 404
    assert client.get(f'/api/v1/tournaments/{ongoing["tid"]}/match-games?stage_id=0').status_code == 422


@pytest.mark.parametrize('values,constraint', [
    ({'game_no': 0}, 'ck_match_games_game_no'),
    ({'game_no': 8}, 'ck_match_games_game_no'),
    ({'score_team1': -1}, 'ck_match_games_scores'),
    ({'score_team1': 5, 'score_team2': 5}, 'ck_match_games_no_draw'),
    ({'game_no': 1}, 'uq_match_games_match_game'),  # duplicate of the row inserted first
])
def test_database_rejects_invalid_direct_writes(access, session_factory, match_case, values, constraint):  # noqa: F811
    _, _, _, teams, _ = access
    base = {'match_id': match_case['match'], 'game_no': 1, 'score_team1': 13, 'score_team2': 7,
            'winner_id': teams['Alpha']}
    with session_factory.begin() as db:
        db.add(MatchGame(**base))
    with session_factory() as db:
        db.add(MatchGame(**(base | values)))
        with pytest.raises(IntegrityError) as error:
            db.flush()
        if db.get_bind().dialect.name == 'postgresql':
            assert constraint in str(error.value)


def test_games_are_deleted_with_their_match(access, session_factory, match_case):  # noqa: F811
    _, _, _, teams, _ = access
    with session_factory.begin() as db:
        db.add(MatchGame(match_id=match_case['match'], game_no=1, score_team1=1, score_team2=0,
                         winner_id=teams['Alpha']))
    with session_factory.begin() as db:
        db.delete(db.get(Match, match_case['match']))
    with session_factory() as db:
        assert db.scalar(select(func.count()).select_from(MatchGame)) == 0
