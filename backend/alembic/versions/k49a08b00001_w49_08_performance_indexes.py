"""W49-08: performance indexes validated by EXPLAIN ANALYZE on esports_tournament_bigdata.

Revision ID: k49a08b00001
Revises: j49a05b00001

The base revision runs Base.metadata.create_all() from the current models, so a fresh schema may
already have these indexes; inspect existing indexes before creating or dropping them.
"""

import sqlalchemy as sa
from alembic import op

revision = "k49a08b00001"
down_revision = "j49a05b00001"
branch_labels = None
depends_on = None

INDEXES: tuple[tuple[str, str, list[str]], ...] = (
    ("tournaments", "ix_tournaments_start_id", ["start_date", "tournament_id"]),
    ("tournaments", "ix_tournaments_status_start_id", ["status", "start_date", "tournament_id"]),
    ("tournaments", "ix_tournaments_game_start_id", ["game_id", "start_date", "tournament_id"]),
    ("matches", "ix_matches_status_scheduled_id", ["status", "scheduled_at", "match_id"]),
    ("audit_logs", "ix_audit_logs_action_log", ["action", "log_id"]),
    ("audit_logs", "ix_audit_logs_created_at_log", ["created_at", "log_id"]),
    ("role_assignments", "ix_role_assignments_scope", ["scope_type", "scope_id", "role_id"]),
)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    by_table: dict[str, set[str]] = {}
    for table, name, columns in INDEXES:
        present = by_table.setdefault(table, {idx["name"] for idx in inspector.get_indexes(table)})
        if name not in present:
            op.create_index(name, table, columns)
            present.add(name)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    by_table: dict[str, set[str]] = {}
    for table, name, _ in reversed(INDEXES):
        present = by_table.setdefault(table, {idx["name"] for idx in inspector.get_indexes(table)})
        if name in present:
            op.drop_index(name, table_name=table)
            present.discard(name)
