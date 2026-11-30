"""W49-01: chat_messages, history of the read-only chatbot (ADR-002).

Revision ID: i49a01b00001
Revises: h48a04b00002

No user id, IP or token: the chatbot only answers anonymous public questions.
The base revision runs create_all from the current models, so a fresh install may already have
the table and its indexes: create each only when missing (same pattern as g48a04b00001).
"""
import sqlalchemy as sa
from alembic import op

revision = 'i49a01b00001'
down_revision = 'h48a04b00002'
branch_labels = None
depends_on = None


INDEXES = {
    'ix_chat_messages_session_message': ['session_id', 'message_id'],
    'ix_chat_messages_created_at': ['created_at'],
}


def upgrade():
    bind = op.get_bind()
    if sa.inspect(bind).has_table('chat_messages'):
        existing = {ix['name'] for ix in sa.inspect(bind).get_indexes('chat_messages')}
        for name, columns in INDEXES.items():
            if name not in existing:
                op.create_index(name, 'chat_messages', columns)
        return
    op.create_table(
        'chat_messages',
        sa.Column('message_id', sa.Integer(), primary_key=True),
        sa.Column('session_id', sa.String(64), nullable=False),
        sa.Column('question', sa.Text(), nullable=False),
        sa.Column('answer', sa.Text(), nullable=True),
        sa.Column('status', sa.String(20), nullable=False),
        sa.Column('tools_used', sa.JSON(), nullable=False),
        sa.Column('model', sa.String(100), nullable=False),
        sa.Column('latency_ms', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("status IN ('ANSWERED', 'FAILED')", name='ck_chat_messages_status'),
        sa.CheckConstraint('latency_ms >= 0', name='ck_chat_messages_latency'),
        sa.CheckConstraint("status = 'FAILED' OR answer IS NOT NULL", name='ck_chat_messages_answer'),
    )
    for name, columns in INDEXES.items():
        op.create_index(name, 'chat_messages', columns)


def downgrade():
    op.drop_index('ix_chat_messages_created_at', table_name='chat_messages')
    op.drop_index('ix_chat_messages_session_message', table_name='chat_messages')
    op.drop_table('chat_messages')
