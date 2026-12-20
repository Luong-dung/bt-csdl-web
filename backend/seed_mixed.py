"""Build a separate local PostgreSQL catalog from Liquipedia and synthetic data."""

import argparse
import json
import re
import secrets
from datetime import date, datetime, timezone
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile
from time import sleep
from urllib.parse import quote

import httpx
from sqlalchemy import create_engine, select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from config.settings import BASE_DIR, Settings
from core.match_games import add_games
from core.security import hash_password
from core.standings import finalize_standings
from modules.catalog.models import Game
from modules.identity.models import Role, User
from modules.teams.models import Team
from modules.tournaments.match_schemas import ResultInput
from modules.tournaments.models import (
    BracketMatch, Match, Stage, Tournament, TournamentBracket, TournamentRegistration,
    TournamentStanding,
)
from seed_bigdata import generate, progress

API = "https://api.liquipedia.net/api/v3"
LICENSE = "https://creativecommons.org/licenses/by-sa/3.0/"
GAMES = {"valorant": "valorant", "leagueoflegends": "league-of-legends",
         "arenaofvalor": "arena-of-valor", "freefire": "free-fire"}
DEFAULT_PAGE = "VALORANT_PNGA_Holi_Edition"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def source_url(wiki, page):
    require(page and not any(part in {"", ".", ".."} for part in page.split("/")),
            "Invalid Liquipedia page")
    url = f"https://liquipedia.net/{wiki}/{quote(page.replace(' ', '_'), safe='/')}"
    require(len(url) <= 512, "Liquipedia source URL is too long")
    return url


def read_snapshot(args, key):
    if args.cache.exists():
        progress(f"Reading cached Liquipedia snapshot from {args.cache}")
        return json.loads(args.cache.read_text(encoding="utf-8"))
    require(not args.cache_only, "Liquipedia cache does not exist")
    require(key, "Set LIQUIPEDIA_API_KEY in the environment or --env-file")
    params = {"wiki": args.wiki, "conditions": f"[[pagename::{args.page}]]", "limit": 25}
    snapshot = {"wiki": args.wiki, "page": args.page}
    with httpx.Client(timeout=20, headers={
        "Authorization": f"Apikey {key}", "User-Agent": "PTD-Arena/1.0 (local catalog import)",
    }) as client:
        for index, (field, endpoint) in enumerate((
            ("tournament", "tournament"), ("matches", "match"), ("placements", "placement"),
        )):
            if index:
                sleep(3)
            query = params.copy()
            if field == "placements":
                query["conditions"] += " AND [[placement::>0]]"
            response = client.get(f"{API}/{endpoint}", params=query)
            require(response.is_success, f"Liquipedia {endpoint} returned HTTP {response.status_code}")
            snapshot[field] = response.json()["result"]
            progress(f"Downloaded {endpoint}: {len(snapshot[field])} records")
    prepare(snapshot, args.wiki, args.page)
    with NamedTemporaryFile(dir=args.cache.parent, encoding="utf-8", mode="w", delete=False) as file:
        temp_path = Path(file.name)
        json.dump(snapshot, file, ensure_ascii=False)
    try:
        temp_path.replace(args.cache)
    finally:
        temp_path.unlink(missing_ok=True)
    return snapshot


def prepare(snapshot, wiki, page):
    require((snapshot["wiki"], snapshot["page"]) == (wiki, page), "Cache belongs to a different event")
    event, = snapshot["tournament"]
    matches, placements = snapshot["matches"], snapshot["placements"]
    require(all(row["wiki"] == wiki and row["pagename"] == page
                for row in [event, *matches, *placements]), "Source rows belong to different events")
    require(len(matches) == 3 and len(placements) == 4, "Only completed four-team single elimination is supported")
    start, end = date.fromisoformat(event["startdate"]), date.fromisoformat(event["enddate"])
    require(start <= end <= date.today() and 0 < len(event["name"]) <= 150, "Invalid tournament details")
    series = {}
    teams = {}
    for row in matches:
        bracket = row["match2bracketdata"]
        coords = bracket["coordinates"]
        slot = (coords["roundIndex"] + 1, coords["matchIndexInRound"] + 1)
        require(bracket["bracketType"] == "Bracket/4" and slot not in series
                and row["dateexact"] == 1 and len(row["match2opponents"]) == 2,
                "Unexpected bracket layout or incomplete match")
        a, b = row["match2opponents"]
        names = (a["name"], b["name"])
        require(names[0] != names[1], "Match contains a duplicate team")
        for opponent in (a, b):
            name = opponent["name"]
            require(opponent["type"] == "team" and 0 < len(name) <= 100, "Invalid source team")
            url = source_url(wiki, opponent["teamtemplate"]["page"])
            require(teams.setdefault(name, url) == url, "Ambiguous source team")
        winner = int(row["winner"]) - 1
        scores = (a["score"], b["score"])
        require(winner in (0, 1) and scores[winner] > scores[1 - winner]
                and 2 * scores[winner] - 1 == row["bestof"], "Invalid series result")
        games = [g for g in row["match2games"] if g.get("scores") and g.get("status") != "notplayed"]
        require(bool(games), "Match has no game results")
        result = ResultInput(score_team1=scores[0], score_team2=scores[1], games=[
            {"score_team1": g["scores"][0], "score_team2": g["scores"][1]} for g in games
        ])
        timestamp = datetime.fromisoformat(row["date"])
        if timestamp.tzinfo is None:
            timestamp = timestamp.replace(tzinfo=timezone.utc)
        series[slot] = (row, names, winner, result, timestamp)
    require(set(series) == {(1, 1), (1, 2), (2, 1)} and len(teams) == len(set(teams.values())) == 4,
            "Unexpected four-team bracket")
    final, finalists, _, _, _ = series[(2, 1)]
    ordered_names = []
    for position in (1, 2):
        row, names, winner, _, _ = series[(1, position)]
        require(row["objectname"].endswith(final["match2bracketdata"]["lowerMatchIds"][position - 1])
                and names[winner] == finalists[position - 1], "Semi-final winner does not feed the expected slot")
        ordered_names.extend(names)
    require(len(set(ordered_names)) == 4, "A team appears in both semi-finals")
    ranks = {r["opponentname"]: int(str(r["placement"]).split("-")[0]) for r in placements}
    require(ranks.keys() == teams.keys() and sorted(ranks.values()) == [1, 2, 3, 3],
            "Placements do not match the imported teams")
    return event["name"], start, end, teams, ordered_names, series, ranks


def import_event(db, wiki, page, source):
    name, start, end, teams, seed_order, series, ranks = source
    url = source_url(wiki, page)
    existing = db.scalar(select(Tournament.tournament_id).where(Tournament.source_url == url))
    if existing is not None:
        return existing
    game_id = db.scalar(select(Game.game_id).where(Game.slug == GAMES[wiki]))
    require(game_id is not None, f"Missing catalog game {GAMES[wiki]}")
    username = "liquipedia_importer"
    importer = db.scalar(select(User).where(User.username == username))
    if importer is None:
        role_id = db.scalar(select(Role.role_id).where(Role.role_name == "VIEWER"))
        importer = User(username=username, email=f"{username}@example.invalid", role_id=role_id,
                        password_hash=hash_password(secrets.token_urlsafe(48)))
        db.add(importer)
        db.flush()
    event = Tournament(
        game_id=game_id, name=name, format="SINGLE_ELIM", status="COMPLETED",
        start_date=start, end_date=end, data_source="liquipedia", source_url=url,
        description=f"Results and standings from Liquipedia ({url}). CC BY-SA 3.0 ({LICENSE}).",
        created_by=importer.user_id,
    )
    db.add(event)
    db.flush()
    stage = Stage(tournament_id=event.tournament_id, name="Playoffs", sequence_order=1)
    db.add(stage)
    team_rows = {}
    for team_name in seed_order:
        team_url = teams[team_name]
        team = db.scalar(select(Team).where(Team.source_url == team_url))
        if team is None:
            tag = "LP" + sha256(team_url.encode()).hexdigest()[:8].upper()
            team = Team(name=team_name, tag=tag, game_id=game_id,
                        data_source="liquipedia", source_url=team_url)
            db.add(team)
        team_rows[team_name] = team
    db.flush()
    now = datetime.now(timezone.utc)
    for team in team_rows.values():
        db.add(TournamentRegistration(tournament_id=event.tournament_id, team_id=team.team_id,
                                      status="APPROVED", reviewed_at=now, reviewed_by=importer.user_id))
    bracket = TournamentBracket(
        tournament_id=event.tournament_id, stage_id=stage.stage_id, team_count=4, round_count=2,
        team_order=[team_rows[name].team_id for name in seed_order], created_by=importer.user_id,
    )
    db.add(bracket)
    db.flush()
    final = None
    for round_no, position in ((2, 1), (1, 1), (1, 2)):
        _, names, winner, result, scheduled_at = series[(round_no, position)]
        ids = [team_rows[name].team_id for name in names]
        match = Match(
            tournament_id=event.tournament_id, stage_id=stage.stage_id, round_no=round_no,
            team1_id=ids[0], team2_id=ids[1], winner_id=ids[winner], status="COMPLETED",
            score_team1=result.score_team1, score_team2=result.score_team2, scheduled_at=scheduled_at,
            next_match_id=final.match_id if final else None,
        )
        db.add(match)
        db.flush()
        add_games(db, match, result.games)
        db.add(BracketMatch(
            match_id=match.match_id, bracket_id=bracket.bracket_id, tournament_id=event.tournament_id,
            stage_id=stage.stage_id, round_count=2, round_index=round_no, position=position,
            next_round=2 if final else None, next_position=1 if final else None,
            next_slot=position if final else None,
        ))
        if round_no == 2:
            final = match
    db.flush()
    finalize_standings(db, event, importer)
    db.flush()
    observed = dict(db.execute(
        select(Team.name, TournamentStanding.final_rank)
        .join(TournamentStanding, TournamentStanding.team_id == Team.team_id)
        .where(TournamentStanding.tournament_id == event.tournament_id)
    ).all())
    require(observed == ranks, "Calculated standings disagree with Liquipedia")
    return event.tournament_id


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--wiki", choices=GAMES, default="valorant")
    parser.add_argument("--page", default=DEFAULT_PAGE)
    parser.add_argument("--cache", type=Path, required=True, help="Read or create this snapshot file")
    parser.add_argument("--cache-only", action="store_true")
    parser.add_argument("--env-file", type=Path, default=BASE_DIR / ".env")
    parser.add_argument("--suffix", required=True, help="Unused lowercase identifier for the new database")
    parser.add_argument("--divisor", type=int, default=100, help="100 for pilot, 1 for full W49 scale")
    parser.add_argument("--seed", type=int, default=4906)
    parser.add_argument("--as-of", type=date.fromisoformat, default=date(2026, 12, 6))
    parser.add_argument("--batch", type=int, default=2000)
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z][a-z0-9_]{0,30}", args.suffix):
        parser.error("suffix must be a lowercase identifier, at most 31 characters")
    if not re.fullmatch(r"[\w./() -]{1,125}", args.page):
        parser.error("unsupported Liquipedia page characters")
    if not 1 <= args.divisor <= 100 or args.batch < 1 or not 0 <= args.seed < 2**31:
        parser.error("divisor must be 1..100, batch positive and seed a nonnegative 32-bit integer")
    settings = Settings(_env_file=args.env_file)
    url = make_url(settings.DATABASE_URL)
    if url.host not in {"localhost", "127.0.0.1", "::1"}:
        parser.error("mixed seeding requires a local PostgreSQL instance")
    try:
        snapshot = read_snapshot(args, settings.LIQUIPEDIA_API_KEY)
        source = prepare(snapshot, args.wiki, args.page)
    except ValueError as error:
        parser.error(f"Liquipedia snapshot rejected: {error}")
    except (KeyError, TypeError, IndexError, httpx.RequestError) as error:
        parser.error(f"Liquipedia snapshot rejected ({type(error).__name__})")
    name = f"esports_mixed_{args.suffix}"
    metrics = generate(url, args, name)
    engine = create_engine(url.set(database=name))
    try:
        with Session(engine) as db, db.begin():
            event_id = import_event(db, args.wiki, args.page, source)
    finally:
        engine.dispose()
    progress(json.dumps({"database": name, "tournament_id": event_id, "liquipedia_tournaments": 1,
                         "liquipedia_teams": len(source[3]), "liquipedia_matches": len(source[5]),
                         "synthetic_tournaments": metrics["tables"]["tournaments"]["rows"],
                         "synthetic_teams": metrics["tables"]["teams"]["rows"],
                         "load_seconds": metrics["elapsed_seconds"]}))


if __name__ == "__main__":
    main()
