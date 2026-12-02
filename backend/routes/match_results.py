"""Atomic match results, managed bracket advancement and audit (W45-02/W46-02), per-game scores (W49-05).

One transaction: lock tournament -> source/destination in ID order, recheck the actor,
write result + optional games + destination slot + audit, then commit. Any failure rolls back all of it.
Games are optional: without them the W45 contract is unchanged. Once COMPLETED nothing is rewritten.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from config.database import get_db
from core.audit import record_audit
from core.brackets import advance_bracket_winner, lock_bracket_match_context, managed_match
from core.match_games import add_games, game_audit, game_reads, game_scores, stored_games
from core.matches import can_submit_result, get_match_or_404, match_result_open, match_state
from core.tournaments import get_tournament_or_404
from core.validation import INT_MAX, ResourceId
from middleware.auth import get_current_user
from modules.identity.models import User
from modules.tournaments.models import Match, MatchGame
from modules.tournaments.match_schemas import MatchGameRead, MatchRead, ResultInput, match_read

router = APIRouter(prefix='/api/v1/tournaments/{tournament_id}/matches', tags=['Match results'])
games_router = APIRouter(prefix='/api/v1/tournaments/{tournament_id}/match-games', tags=['Match results'])


@router.put('/{match_id}/result', response_model=MatchRead)
def submit_result(tournament_id: ResourceId, match_id: ResourceId, data: ResultInput,
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    try:
        tournament, match, destination, user = lock_bracket_match_context(db, tournament_id, match_id, user, can_submit_result)
        node = managed_match(db, match_id)  # identity-map hit for managed matches, loaded under the lock
        winner_id = match.team1_id if data.score_team1 > data.score_team2 else match.team2_id
        if match.status == 'COMPLETED':
            # Idempotent replay of the stored result: no second audit row.
            # Omitting games replays a stored result whether or not it has games; sending them must match.
            same_games = data.games is None or game_scores(data.games) == game_scores(stored_games(db, [match_id]))
            if same_games and (match.score_team1, match.score_team2, match.winner_id) == (
                    data.score_team1, data.score_team2, winner_id):
                advance_bracket_winner(node, destination, winner_id, replay=True)
                result = match_read(db, match)
                db.rollback()
                return result
            raise HTTPException(status_code=409, detail='Trận đã có kết quả khác, không thể ghi đè')
        if not match_result_open(tournament, match):
            raise HTTPException(status_code=409, detail='Chỉ nhập kết quả cho trận ONGOING khi giải ONGOING')
        if match.team1_id is None or match.team2_id is None:
            raise HTTPException(status_code=409, detail='Trận chưa đủ hai đội')
        before = match_state(match)
        advancement = advance_bracket_winner(node, destination, winner_id)
        match.score_team1, match.score_team2 = data.score_team1, data.score_team2
        match.winner_id, match.status = winner_id, 'COMPLETED'
        games = add_games(db, match, data.games) if data.games is not None else []
        db.flush()
        details = {
            'tournament_id': tournament_id, 'match_id': match_id, 'before': before, 'after': match_state(match),
        }
        if games:
            details['games'] = game_audit(games)
        if node is not None:
            details.update(bracket_id=node.bracket_id, advancement=advancement)
        record_audit(db, user.user_id, 'MATCH_RESULT_SUBMITTED', 'match', details)
        result = match_read(db, match)
        db.commit()
        return result
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail='Kết quả vi phạm ràng buộc dữ liệu trận')
    except Exception:
        db.rollback()
        raise


@router.get('/{match_id}/games', response_model=list[MatchGameRead])
def list_match_games(tournament_id: ResourceId, match_id: ResourceId, db: Session = Depends(get_db)):
    """Public, like the match detail. Empty when no result yet or the result was entered without games."""
    get_tournament_or_404(db, tournament_id)
    get_match_or_404(db, tournament_id, match_id)
    return game_reads(stored_games(db, [match_id]))


@games_router.get('', response_model=list[MatchGameRead])
def list_tournament_games(tournament_id: ResourceId, db: Session = Depends(get_db),
                          stage_id: Annotated[int | None, Query(gt=0, le=INT_MAX)] = None):
    """Public: every stored game of the tournament (optionally one stage), ordered by match then game.
    Bounded by the tournament size (at most 7 rows per match), so one call serves a whole bracket."""
    get_tournament_or_404(db, tournament_id)
    query = (select(MatchGame).join(Match, Match.match_id == MatchGame.match_id)
             .where(Match.tournament_id == tournament_id))
    if stage_id is not None:
        query = query.where(Match.stage_id == stage_id)
    return game_reads(list(db.scalars(query.order_by(MatchGame.match_id, MatchGame.game_no))))
