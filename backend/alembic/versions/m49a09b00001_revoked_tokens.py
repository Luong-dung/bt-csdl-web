"""Persist access token revocations across API processes."""

import sqlalchemy as sa
from alembic import op

revision = "m49a09b00001"
down_revision = "l49a09b00001"
branch_labels = None
depends_on = None


def upgrade():
    if op.get_bind().dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public")
        for column in ("username", "real_name"):
            op.execute(
                f"CREATE INDEX IF NOT EXISTS ix_users_{column}_trgm ON users USING gin ({column} public.gin_trgm_ops)"
            )
    if not sa.inspect(op.get_bind()).has_table("revoked_access_tokens"):
        op.create_table(
            "revoked_access_tokens",
            sa.Column("token_id", sa.String(36), primary_key=True),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_revoked_access_tokens_expires_at", "revoked_access_tokens", ["expires_at"])


def downgrade():
    if op.get_bind().dialect.name == "postgresql":
        op.drop_index("ix_users_real_name_trgm", table_name="users")
        op.drop_index("ix_users_username_trgm", table_name="users")
    op.drop_table("revoked_access_tokens")
