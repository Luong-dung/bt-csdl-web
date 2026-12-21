"""W49-01: read-only tools the chatbot may call (ADR-002).

Every tool reads public data only, exactly what an anonymous visitor sees through the public API,
and returns a compact JSON-able value: the free model tier counts tokens per minute. Tools must
never write. W49-02: tournament detail, standings, bracket, matches and teams, reusing the same
reads as the public API (``core.standings``, ``match_reads``, APPROVED registrations only).
Times are given in Vietnam time (UTC+7), the zone the demo audience reads.
"""
import json
import logging
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import case, func, or_, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from core.brackets import get_bracket
from core.matches import as_utc
from core.standings import bracket_standings
from modules.catalog.models import CompetitionArea, Game
from modules.identity.models import User
from modules.teams.models import Team, TeamMembership
from modules.tournaments.match_schemas import MatchRead, match_reads
from modules.tournaments.models import BracketMatch, Match, Stage, Tournament, TournamentRegistration

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class ChatTool:
    name: str
    description: str
    arguments: type[BaseModel]
    handler: Callable[[Session, Any], Any]
    kind: Literal["read"] = "read"
    # Lists in the result that may be long (at most one per result): run_tool returns only the
    # part that fits the budget.
    page_keys: tuple[str, ...] = ()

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
             .order_by(Tournament.data_source, Tournament.start_date.desc(), Tournament.tournament_id.desc())
             .limit(args.limit))
    if args.name and args.name.strip():
        name = args.name.strip()
        literal = contains(Tournament.name, name)
        words = name.split()
        if len(words) > 1 and all(word.isalnum() for word in words):
            # Wiki titles often contain separators that users and models omit.
            query = query.where(or_(literal, Tournament.name.ilike("%" + "%".join(words) + "%")))
        else:
            query = query.where(literal)
    if args.status:
        query = query.where(Tournament.status == args.status)
    return [{"tournament_id": tid, "name": name, "status": status, "format": fmt, "game": game,
             "start_date": start.isoformat(), "end_date": end.isoformat() if end else None}
            for tid, name, status, fmt, start, end, game in db.execute(query)]


VN = timezone(timedelta(hours=7))
INT_MAX = 2147483647


def vn_time(value: datetime | None) -> str | None:
    return as_utc(value).astimezone(VN).strftime("%Y-%m-%d %H:%M") if value else None


DESCRIPTION_CHARS = 500  # description is TEXT (no limit); keep the fixed part of a page small


def short(text: str | None, limit: int) -> str | None:
    return text if text is None or len(text) <= limit else text[:limit].rstrip() + "…"


def not_found(tournament_id: int) -> dict[str, str]:
    return {"error": f"Không tìm thấy giải #{tournament_id}."}


def contains(column, text: str):
    return func.lower(column).contains(text.strip().lower(), autoescape=True)


def compact_match(read: MatchRead) -> dict[str, Any]:
    """One match in few tokens: names instead of nested objects, score only once COMPLETED."""
    item = {"match_id": read.match_id, "tournament_id": read.tournament_id, "stage": read.stage_name,
            "round": read.round_no, "team1": read.team1.name if read.team1 else None,
            "team2": read.team2.name if read.team2 else None, "status": read.status,
            "scheduled_at": vn_time(read.scheduled_at)}
    if read.result:
        winner = read.team1 if read.team1 and read.team1.team_id == read.result.winner_id else read.team2
        item.update(score=f"{read.result.score_team1}-{read.result.score_team2}",
                    winner=winner.name if winner else None)
    return item


def standings_table(db: Session, tournament_id: int) -> tuple[str, list[dict[str, Any]]] | None:
    """Public standings of the tournament's bracket (same source as GET .../bracket/standings), or None.
    In a CANCELLED tournament unranked teams stay unranked but nobody is still competing."""
    bracket = get_bracket(db, tournament_id)
    if bracket is None:
        return None
    status, order, stats = bracket_standings(db, bracket)
    names = dict(db.execute(select(Team.team_id, Team.name).where(Team.team_id.in_(order))).all()) if order else {}
    return status, [{"team_id": tid, "team": names[tid], "rank": stats[tid]["rank"],
                     "still_in_bracket": stats[tid]["rank"] is None and status != "CANCELLED",
                     "wins": stats[tid]["wins"],
                     "losses": stats[tid]["losses"], "matches_played": stats[tid]["matches_played"]}
                    for tid in order]


class TournamentArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tournament_id: int = Field(gt=0, le=INT_MAX, description="Mã giải (tournament_id), lấy từ search_tournaments")
    offset: int = Field(default=0, ge=0, le=1000,
                        description="Bỏ qua bao nhiêu phần tử đầu danh sách; dùng next_offset của lần gọi trước "
                                    "để lấy phần tiếp theo")


class TournamentDetailArgs(TournamentArgs):
    part: Literal["teams", "stages"] = Field(
        default="teams", description="teams: danh sách đội đã được duyệt; stages: tên các vòng đấu. "
                                     "Thông tin chung của giải có ở cả hai, mỗi danh sách có thể chia phần")


def get_tournament(db: Session, args: TournamentDetailArgs) -> dict[str, Any]:
    tournament = db.get(Tournament, args.tournament_id)
    if tournament is None:
        return not_found(args.tournament_id)
    game = db.get(Game, tournament.game_id)
    area = db.get(CompetitionArea, tournament.area_id) if tournament.area_id else None
    teams = db.execute(select(Team.team_id, Team.name)
                       .join(TournamentRegistration, TournamentRegistration.team_id == Team.team_id)
                       .where(TournamentRegistration.tournament_id == tournament.tournament_id,
                              TournamentRegistration.status == "APPROVED")
                       .order_by(Team.name, Team.team_id)).all()
    stages = db.scalars(select(Stage.name).where(Stage.tournament_id == tournament.tournament_id)
                        .order_by(Stage.sequence_order, Stage.stage_id)).all()
    # Only one list per call (review DUNG): with both in every page, 50 long stage names or many
    # long team names left no room for the tournament itself.
    listed = ({"stages": list(stages)} if args.part == "stages"
              else {"approved_teams": [{"team_id": tid, "name": name} for tid, name in teams]})
    standings = standings_table(db, tournament.tournament_id)
    champion = None
    if standings and standings[0] == "FINAL":
        champion = next((row["team"] for row in standings[1] if row["rank"] == 1), None)
    return {"tournament_id": tournament.tournament_id, "name": tournament.name, "status": tournament.status,
            "format": tournament.format, "game": game.name if game else None, "area": area.name if area else None,
            "start_date": tournament.start_date.isoformat(),
            "end_date": tournament.end_date.isoformat() if tournament.end_date else None,
            "description": short(tournament.description, DESCRIPTION_CHARS),
            "stage_count": len(stages), "approved_team_count": len(teams),
            "has_bracket": standings is not None, "standings_status": standings[0] if standings else None,
            "champion": champion} | listed


class StandingsArgs(TournamentArgs):
    team_name: str | None = Field(default=None, max_length=100,
                                  description="Chỉ lấy dòng của đội có tên chứa chuỗi này (không phân biệt hoa thường)")


def get_standings(db: Session, args: StandingsArgs) -> dict[str, Any]:
    if db.get(Tournament, args.tournament_id) is None:
        return not_found(args.tournament_id)
    standings = standings_table(db, args.tournament_id)
    if standings is None:
        return {"error": f"Giải #{args.tournament_id} chưa có nhánh đấu nên chưa có bảng xếp hạng."}
    status, rows = standings
    if args.team_name and args.team_name.strip():
        needle = args.team_name.strip().lower()
        rows = [row for row in rows if needle in row["team"].lower()]
    return {"tournament_id": args.tournament_id, "status": status, "items": rows}


class BracketArgs(TournamentArgs):
    part: Literal["matches", "remaining_teams"] = Field(
        default="matches", description="matches: các trận của nhánh; remaining_teams: tên các đội còn đang "
                                       "tranh giải. Hai danh sách lấy riêng, mỗi danh sách có thể chia phần")
    round: int | None = Field(default=None, ge=1, le=6,
                              description="Chỉ lấy trận của một vòng (1 = vòng đầu), dùng với part=matches")


def get_bracket_tool(db: Session, args: BracketArgs) -> dict[str, Any]:
    if db.get(Tournament, args.tournament_id) is None:
        return not_found(args.tournament_id)
    bracket = get_bracket(db, args.tournament_id)
    if bracket is None:
        return {"error": f"Giải #{args.tournament_id} chưa có nhánh đấu."}
    status, standings = standings_table(db, args.tournament_id)
    remaining = [row["team"] for row in standings if row["still_in_bracket"]]
    result = {"tournament_id": args.tournament_id, "status": status, "team_count": bracket.team_count,
              "round_count": bracket.round_count, "remaining_team_count": len(remaining)}
    if args.part == "remaining_teams":
        return result | {"remaining_teams": remaining}
    query = (select(BracketMatch.round_index, BracketMatch.position, Match)
             .join(Match, Match.match_id == BracketMatch.match_id)
             .where(BracketMatch.bracket_id == bracket.bracket_id)
             .order_by(BracketMatch.round_index, BracketMatch.position))
    if args.round is not None:
        query = query.where(BracketMatch.round_index == args.round)
    rows = db.execute(query).all()
    reads = match_reads(db, [match for *_, match in rows])
    return result | {"matches": [compact_match(read) | {"bracket_round": round_index, "position": position}
                                 for (round_index, position, _), read in zip(rows, reads)]}


class MatchesArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tournament_id: int | None = Field(default=None, gt=0, le=INT_MAX, description="Chỉ lấy trận của giải này")
    team_name: str | None = Field(default=None, max_length=100,
                                  description="Chỉ lấy trận có đội có tên chứa chuỗi này")
    when: Literal["upcoming", "recent"] = Field(
        default="upcoming", description="upcoming: trận chưa đá/đang đá, sớm nhất trước; "
                                        "recent: trận đã có kết quả, mới nhất trước")
    limit: int = Field(default=5, ge=1, le=10, description="Số trận tối đa trả về")


def list_matches(db: Session, args: MatchesArgs) -> dict[str, Any] | list[dict[str, Any]]:
    query = select(Match).join(Tournament, Tournament.tournament_id == Match.tournament_id)
    if args.tournament_id is not None:
        if db.get(Tournament, args.tournament_id) is None:
            return not_found(args.tournament_id)
        query = query.where(Match.tournament_id == args.tournament_id)
    if args.team_name and args.team_name.strip():
        team_ids = select(Team.team_id).where(contains(Team.name, args.team_name))
        query = query.where(or_(Match.team1_id.in_(team_ids), Match.team2_id.in_(team_ids)))
    if args.when == "upcoming":
        # A PENDING match of a finished or cancelled tournament will never be played.
        query = (query.where(Match.status.in_(["PENDING", "ONGOING"]),
                             Tournament.status.in_(["UPCOMING", "ONGOING"]))
                 .order_by(Match.scheduled_at.is_(None), Match.scheduled_at, Match.match_id))
    else:
        query = (query.where(Match.status == "COMPLETED")
                 .order_by(Match.scheduled_at.is_(None), Match.scheduled_at.desc(), Match.match_id.desc()))
    return [compact_match(read) for read in match_reads(db, list(db.scalars(query.limit(args.limit))))]


class TeamsArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=100, description="Một phần tên hoặc tag của đội")
    limit: int = Field(default=5, ge=1, le=10, description="Số đội tối đa trả về")


def search_teams(db: Session, args: TeamsArgs) -> list[dict[str, Any]]:
    rows = db.execute(select(Team.team_id, Team.name, Team.tag, Game.name)
                      .join(Game, Game.game_id == Team.game_id)
                      .where(or_(contains(Team.name, args.name), contains(Team.tag, args.name)))
                      .order_by(Team.data_source, Team.name, Team.team_id).limit(args.limit)).all()
    entered: dict[int, list[dict[str, Any]]] = {row[0]: [] for row in rows}
    if entered:
        # Only APPROVED registrations are public (same as GET /tournaments/{id}/teams).
        for team_id, tournament_id, name, status in db.execute(
                select(TournamentRegistration.team_id, Tournament.tournament_id, Tournament.name, Tournament.status)
                .join(Tournament, Tournament.tournament_id == TournamentRegistration.tournament_id)
                .where(TournamentRegistration.team_id.in_(list(entered)),
                       TournamentRegistration.status == "APPROVED")
                .order_by(Tournament.start_date.desc(), Tournament.tournament_id.desc())):
            if len(entered[team_id]) < 5:
                entered[team_id].append({"tournament_id": tournament_id, "name": name, "status": status})
    return [{"team_id": tid, "name": name, "tag": tag, "game": game, "tournaments": entered[tid]}
            for tid, name, tag, game in rows]


class GamesArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    offset: int = Field(default=0, ge=0, le=INT_MAX)


def list_games(db: Session, args: GamesArgs) -> dict[str, Any]:
    total = db.scalar(select(func.count()).select_from(Game))
    names = list(db.scalars(select(Game.name).order_by(Game.name).offset(args.offset).limit(20)))
    end = args.offset + len(names)
    return {"total": total, "games": names, "next_offset": end if end < total else None}


class TeamMembersArgs(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    team: str = Field(min_length=1, max_length=100, description="Tên, tag hoặc ID của đội")


def find_team_for_members(db: Session, args: TeamMembersArgs) -> dict[str, Any]:
    query = select(Team.team_id, Team.name, Team.tag)
    if args.team.isascii() and args.team.isdecimal() and len(args.team) <= 10:
        team_id = int(args.team)
        rows = db.execute(query.where(Team.team_id == team_id)).all() if team_id <= INT_MAX else []
    else:
        term = args.team.lower()
        exact = or_(func.lower(Team.name) == term, func.lower(Team.tag) == term)
        rows = db.execute(
            query.where(or_(contains(Team.name, term), contains(Team.tag, term)))
            .order_by(case((exact, 0), else_=1), Team.name, Team.team_id).limit(5)
        ).all()
        precise = [row for row in rows if term in (row.name.lower(), row.tag.lower())]
        if precise:
            rows = precise
    if not rows:
        return {"error": "Không tìm thấy đội. Hãy kiểm tra tên hoặc tag."}
    teams = [row._asdict() for row in rows]
    return teams[0] if len(teams) == 1 else {"matching_teams": teams}


def public_team_members_answer(db: Session, team: dict[str, Any]) -> str:
    # Render the same active handles as the public team endpoint locally, outside the model context.
    members = db.execute(
        select(User.username, TeamMembership.role_in_team)
        .join(TeamMembership, TeamMembership.user_id == User.user_id)
        .where(TeamMembership.team_id == team["team_id"], TeamMembership.status == "ACTIVE")
        .order_by(TeamMembership.joined_date, TeamMembership.membership_id)
        .limit(21)
    ).all()
    label = f'{team["name"]} ({team["tag"]})'
    if not members:
        return f"{label} chưa có thành viên đang hoạt động."
    roles = {"MANAGER": "Quản lý", "COACH": "Huấn luyện viên", "PLAYER": "Tuyển thủ", "SUBSTITUTE": "Dự bị"}
    intro = f"{label} có {len(members)} thành viên đang hoạt động:"
    if len(members) > 20:
        intro = f"20 thành viên đang hoạt động đầu tiên của {label}:"
    return "\n".join([intro, *(f"• {name} — {roles.get(role, role)}" for name, role in members[:20])])


TOOLS: dict[str, ChatTool] = {tool.name: tool for tool in [
    ChatTool("list_games",
             "Đếm tổng số game trong danh mục của hệ thống và lấy tên game. Nếu next_offset khác null thì còn game.",
             GamesArgs, list_games),
    ChatTool("get_team_members",
             "Dùng khi hỏi một đội gồm những ai, danh sách thành viên, tuyển thủ hoặc quản lý. "
             "Truyền tên đội, tag hoặc ID. Nếu có nhiều đội trùng, hỏi người dùng chọn theo tag hoặc ID.",
             TeamMembersArgs, find_team_for_members),
    ChatTool("search_tournaments",
             "Tìm giải đấu theo một phần tên và/hoặc trạng thái. Trả về mã giải (tournament_id), "
             "tên, trạng thái, thể thức, game và ngày bắt đầu/kết thúc.",
             SearchTournamentsArgs, search_tournaments),
    ChatTool("get_tournament",
             "Chi tiết một giải: trạng thái, game, khu vực, ngày, mô tả, số vòng (stage_count), số đội đã được "
             "duyệt (approved_team_count), có nhánh đấu chưa và đội vô địch (champion, chỉ có khi đã đá xong "
             "chung kết). part=teams (mặc định): danh sách đội đã được duyệt; part=stages: tên các vòng đấu. "
             "Danh sách dài được chia phần: next_offset khác null là còn, gọi lại với offset đó.",
             TournamentDetailArgs, get_tournament, page_keys=("approved_teams", "stages")),
    ChatTool("get_standings",
             "Bảng xếp hạng của giải theo nhánh đấu: hạng (rank), số trận/thắng/thua của từng đội. "
             "rank null và still_in_bracket true nghĩa là đội chưa bị loại. status FINAL là đã chốt, "
             "PROVISIONAL là đang đá, CANCELLED là giải đã hủy (không còn đội nào thi đấu). "
             "Dùng team_name để hỏi hạng của một đội. Bảng dài được chia phần: next_offset khác null là còn dòng, "
             "gọi lại với offset đó.",
             StandingsArgs, get_standings, page_keys=("items",)),
    ChatTool("get_bracket",
             "Nhánh đấu loại trực tiếp của giải, status như get_standings và remaining_team_count là số đội "
             "còn đang tranh giải (0 khi giải đã hủy). part=matches (mặc định): các trận theo vòng "
             "(bracket_round, position), hai đội, tỉ số, đội thắng, giờ thi đấu (giờ Việt Nam). "
             "part=remaining_teams: tên các đội còn đang tranh giải. Danh sách dài được chia phần: next_offset "
             "khác null là còn, gọi lại với offset đó (với trận có thể lọc thêm theo round).",
             BracketArgs, get_bracket_tool, page_keys=("matches", "remaining_teams")),
    ChatTool("list_matches",
             "Lịch trận hoặc kết quả gần đây, lọc theo giải và/hoặc tên đội. when=upcoming cho trận sắp tới "
             "(trận tiếp theo là phần tử đầu tiên), when=recent cho kết quả mới nhất. Giờ theo giờ Việt Nam.",
             MatchesArgs, list_matches),
    ChatTool("search_teams",
             "Tìm đội theo một phần tên hoặc tag. Trả về mã đội, tên, tag, game và các giải đội đã được duyệt "
             "tham gia.",
             TeamsArgs, search_teams),
]}


def tool_schemas() -> list[dict[str, Any]]:
    return [tool.schema() for tool in TOOLS.values()]


TOO_LONG = json.dumps({"error": "Kết quả quá dài. Hãy gọi lại với bộ lọc hẹp hơn (round, team_name) "
                                "hoặc limit nhỏ hơn."}, ensure_ascii=False)


def dumps(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, default=str)


def fit_page(result: dict[str, Any], key: str, offset: int, max_chars: int) -> dict[str, Any] | None:
    """Keep as many items of ``result[key]`` from ``offset`` as fit in ``max_chars`` of JSON, with
    total/offset/next_offset so the model can ask for the rest. None when not even one item fits."""
    items = result[key]
    start = min(offset, len(items))
    page = result | {key: [], "total": len(items), "offset": start, "next_offset": None}
    size = len(dumps(page)) + len(str(len(items)))  # room for next_offset digits instead of null
    end = start
    for item in items[start:]:
        size += len(dumps(item)) + (2 if end > start else 0)
        if size > max_chars:
            break
        end += 1
    if end == start < len(items):
        return None
    return page | {key: items[start:end], "next_offset": end if end < len(items) else None}


def run_tool(db: Session, name: str, raw_arguments: Any, max_chars: int = 4000) -> str:
    """Run one tool call and return its JSON result; every failure becomes an error the model reads.
    A paged list is cut to whole items within ``max_chars``, so the JSON always stays valid."""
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
    key = next((key for key in tool.page_keys if isinstance(result, dict) and isinstance(result.get(key), list)),
               None)
    if key is not None:
        result = fit_page(result, key, parsed.offset, max_chars)
        if result is None:
            return TOO_LONG
    return dumps(result)
