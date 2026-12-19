"""W49-05: per-game scores of a best-of series (table ``match_games``).

Written only by the result route, in the caller's transaction and under its tournament -> match lock,
so the series score, the games and the audit row commit or roll back together. Never edited after the
match is COMPLETED: the result route answers 409 for any different payload.
Series rules (game count, wins, last game) are validated on input by ``match_schemas.validate_series``.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from modules.tournaments.match_schemas import GameInput, MatchGameRead
from modules.tournaments.models import Match, MatchGame


def game_scores(games) -> list[tuple[int, int]]:
    """Comparable form of input games or stored rows (in game order)."""
    return [(game.score_team1, game.score_team2) for game in games]


def stored_games(db: Session, match_ids: list[int]) -> list[MatchGame]:
    if not match_ids:
        return []
    return list(db.scalars(select(MatchGame).where(MatchGame.match_id.in_(match_ids))
                           .order_by(MatchGame.match_id, MatchGame.game_no)))


def add_games(db: Session, match: Match, games: list[GameInput]) -> list[MatchGame]:
    """Caller has checked the match has both teams and holds the match lock."""
    rows = [MatchGame(match_id=match.match_id, game_no=number, score_team1=game.score_team1,
                      score_team2=game.score_team2,
                      winner_id=match.team1_id if game.score_team1 > game.score_team2 else match.team2_id)
            for number, game in enumerate(games, start=1)]
    db.add_all(rows)
    return rows


def game_reads(rows: list[MatchGame]) -> list[MatchGameRead]:
    return [MatchGameRead(match_id=row.match_id, game_no=row.game_no, score_team1=row.score_team1,
                          score_team2=row.score_team2, winner_id=row.winner_id) for row in rows]


def game_audit(rows: list[MatchGame]) -> list[dict]:
    return [{'game_no': row.game_no, 'score_team1': row.score_team1, 'score_team2': row.score_team2,
             'winner_id': row.winner_id} for row in rows]
