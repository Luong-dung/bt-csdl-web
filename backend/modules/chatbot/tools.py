"""W49-01: read-only tools the chatbot may call (ADR-002).

Every tool reads public data only, exactly what an anonymous visitor sees through the public API,
and returns a compact JSON-able value: the free model tier counts tokens per minute. Tools must
never write. W49-02 adds the full set (tournament detail, bracket, standings, matches, teams).
"""
import json
import logging
from dataclasses import dataclass
from typing import Any, Callable, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from modules.catalog.models import Game
from modules.tournaments.models import Tournament

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class ChatTool:
    name: str
    description: str
    arguments: type[BaseModel]
    handler: Callable[[Session, Any], Any]
    kind: Literal["read"] = "read"

    def schema(self) -> dict[str, Any]:
        parameters = self.arguments.model_json_schema()
        parameters.pop("title", None)
        return {"type": "function",
                "function": {"name": self.name, "description": self.description, "parameters": parameters}}


class SearchTournamentsArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str | None = Field(default=None, max_length=150, description="Một phần tên giải, không phân biệt hoa thường")
    status: Literal["UPCOMING", "ONGOING", "COMPLETED", "CANCELLED"] | None = Field(
        default=None, description="Lọc theo trạng thái giải")
    limit: int = Field(default=5, ge=1, le=10, description="Số giải tối đa trả về")


def search_tournaments(db: Session, args: SearchTournamentsArgs) -> list[dict[str, Any]]:
    query = (select(Tournament.tournament_id, Tournament.name, Tournament.status, Tournament.format,
                    Tournament.start_date, Tournament.end_date, Game.name)
             .join(Game, Game.game_id == Tournament.game_id)
             .order_by(Tournament.start_date.desc(), Tournament.tournament_id.desc())
             .limit(args.limit))
    if args.name and args.name.strip():
        query = query.where(func.lower(Tournament.name).contains(args.name.strip().lower(), autoescape=True))
    if args.status:
        query = query.where(Tournament.status == args.status)
    return [{"tournament_id": tid, "name": name, "status": status, "format": fmt, "game": game,
             "start_date": start.isoformat(), "end_date": end.isoformat() if end else None}
            for tid, name, status, fmt, start, end, game in db.execute(query)]


TOOLS: dict[str, ChatTool] = {tool.name: tool for tool in [
    ChatTool("search_tournaments",
             "Tìm giải đấu theo một phần tên và/hoặc trạng thái. Trả về mã giải (tournament_id), "
             "tên, trạng thái, thể thức, game và ngày bắt đầu/kết thúc.",
             SearchTournamentsArgs, search_tournaments),
]}


def tool_schemas() -> list[dict[str, Any]]:
    return [tool.schema() for tool in TOOLS.values()]


def run_tool(db: Session, name: str, raw_arguments: Any) -> str:
    """Run one tool call and return its JSON result; every failure becomes an error the model reads."""
    tool = TOOLS.get(name)
    if tool is None:
        return json.dumps({"error": f"Không có tool tên {name!r}."}, ensure_ascii=False)
    try:
        arguments = json.loads(raw_arguments or "{}") if isinstance(raw_arguments, str) else (raw_arguments or {})
        if not isinstance(arguments, dict):
            raise ValueError("arguments must be a JSON object")
        parsed = tool.arguments.model_validate(arguments)
    except (ValueError, ValidationError) as error:
        return json.dumps({"error": f"Tham số không hợp lệ: {error}"}, ensure_ascii=False)
    try:
        result = tool.handler(db, parsed)
    except SQLAlchemyError:
        # Keep the session usable (PostgreSQL aborts the transaction) so the history row still saves.
        db.rollback()
        logger.exception("Chat tool %s failed", name)
        return json.dumps({"error": "Không đọc được dữ liệu, thử lại sau."}, ensure_ascii=False)
    return json.dumps(result, ensure_ascii=False, default=str)
