from sqlalchemy import JSON, CheckConstraint, Column, DateTime, Index, Integer, String, Text
from sqlalchemy.sql import func

from config.database import Base


class ChatMessage(Base):
    """W49-01: one question/answer of the read-only chatbot (ADR-002).

    No user id, IP or token is stored: the chatbot answers anonymous public questions only.
    """
    __tablename__ = "chat_messages"

    message_id = Column(Integer, primary_key=True)
    session_id = Column(String(64), nullable=False)
    question = Column(Text, nullable=False)
    answer = Column(Text, nullable=True)
    status = Column(String(20), nullable=False)
    tools_used = Column(JSON, nullable=False, default=list)
    model = Column(String(100), nullable=False)
    latency_ms = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        CheckConstraint("status IN ('ANSWERED', 'FAILED')", name="ck_chat_messages_status"),
        CheckConstraint("latency_ms >= 0", name="ck_chat_messages_latency"),
        CheckConstraint("status = 'FAILED' OR answer IS NOT NULL", name="ck_chat_messages_answer"),
        Index("ix_chat_messages_session_message", "session_id", "message_id"),
        Index("ix_chat_messages_created_at", "created_at"),
    )
