"""W49-05: match_games, per-game scores of a best-of series.

Revision ID: j49a05b00001
Revises: i49a01b00001

Optional detail written in the same transaction as the match result; the series score stays on
matches. The base revision runs create_all from the current models, so a fresh install may already
have the table: create it only when missing (same pattern as i49a01b00001).
"""
import sqlalchemy as sa
from alembic import op

revision = 'j49a05b00001'
down_revision = 'i49a01b00001'
branch_labels = None
depends_on = None


def upgrade():
    if sa.inspect(op.get_bind()).has_table('match_games'):
        return
    op.create_table(
        'match_games',
        sa.Column('game_id', sa.Integer(), primary_key=True),
        sa.Column('match_id', sa.Integer(), nullable=False),
        sa.Column('game_no', sa.Integer(), nullable=False),
        sa.Column('score_team1', sa.Integer(), nullable=False),
        sa.Column('score_team2', sa.Integer(), nullable=False),
        sa.Column('winner_id', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['match_id'], ['matches.match_id'], name='fk_match_games_match',
                                ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['winner_id'], ['teams.team_id'], name='fk_match_games_winner',
                                ondelete='RESTRICT'),
        sa.UniqueConstraint('match_id', 'game_no', name='uq_match_games_match_game'),
        sa.CheckConstraint('game_no BETWEEN 1 AND 7', name='ck_match_games_game_no'),
        sa.CheckConstraint('score_team1 >= 0 AND score_team2 >= 0', name='ck_match_games_scores'),
        sa.CheckConstraint('score_team1 <> score_team2', name='ck_match_games_no_draw'),
    )


def downgrade():
    op.drop_table('match_games')
