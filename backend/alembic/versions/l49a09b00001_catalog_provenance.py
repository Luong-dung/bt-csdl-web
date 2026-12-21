"""Track real and synthetic catalog records and keep imports unique."""

import sqlalchemy as sa
from alembic import op

revision = "l49a09b00001"
down_revision = "k49a08b00001"
branch_labels = None
depends_on = None

ORDERING = {
    "teams": ("ix_teams_source_name_id", ["data_source", "name", "team_id"]),
    "tournaments": (
        "ix_tournaments_source_start_id",
        ["data_source", sa.text("start_date DESC"), sa.text("tournament_id DESC")],
    ),
}


def upgrade():
    inspector = sa.inspect(op.get_bind())
    for table, (index, columns) in ORDERING.items():
        if "data_source" in {col["name"] for col in inspector.get_columns(table)}:
            continue
        with op.batch_alter_table(table) as batch:
            batch.add_column(sa.Column("data_source", sa.String(12), nullable=False, server_default="local"))
            batch.add_column(sa.Column("source_url", sa.String(512)))
            batch.create_unique_constraint(f"uq_{table}_source_url", ["source_url"])
            batch.create_check_constraint(
                f"ck_{table}_data_source",
                "(data_source = 'liquipedia' AND source_url IS NOT NULL) OR "
                "(data_source IN ('local', 'synthetic') AND source_url IS NULL)",
            )
        op.create_index(index, table, columns)


def downgrade():
    for table, (index, _) in ORDERING.items():
        op.drop_index(index, table_name=table)
        with op.batch_alter_table(table) as batch:
            batch.drop_constraint(f"ck_{table}_data_source", type_="check")
            batch.drop_constraint(f"uq_{table}_source_url", type_="unique")
            batch.drop_column("source_url")
            batch.drop_column("data_source")
