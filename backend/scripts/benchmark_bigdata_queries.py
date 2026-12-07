"""W49-08: Read-only EXPLAIN (ANALYZE, BUFFERS) benchmark for main API queries on bigdata PostgreSQL.

Usage:
  Measure baseline or post-index:
    python scripts/benchmark_bigdata_queries.py --mode measure --db-name esports_tournament_bigdata --output C:/Windows/Temp/w49_08_before.json

  Compare two runs:
    python scripts/benchmark_bigdata_queries.py --mode compare --before C:/Windows/Temp/w49_08_before.json --after C:/Windows/Temp/w49_08_after.json
"""

import argparse
import json
import statistics
import sys
from datetime import timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

BACKEND = Path(__file__).resolve().parents[1]
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

from config.settings import get_settings  # noqa: E402

DEFAULT_DB = "esports_tournament_bigdata"


def ensure_safe_db_name(db_name: str, allow_non_bigdata: bool) -> None:
    lowered = db_name.lower()
    if not allow_non_bigdata and ("bigdata" not in lowered and "perf" not in lowered):
        raise SystemExit(
            f"Refusing to run against database {db_name!r}. "
            "Use esports_tournament_bigdata (or pass --allow-non-bigdata explicitly)."
        )


def collect_scan_nodes(plan_node: dict[str, Any]) -> list[str]:
    node_type = plan_node.get("Node Type", "")
    relation = plan_node.get("Relation Name")
    index_name = plan_node.get("Index Name")
    tags: list[str] = []
    if "Scan" in node_type:
        detail = index_name or relation or ""
        tags.append(f"{node_type}({detail})" if detail else node_type)
    for child in plan_node.get("Plans", []):
        tags.extend(collect_scan_nodes(child))
    return tags


def sum_buffers(plan_node: dict[str, Any]) -> tuple[int, int]:
    hit = int(plan_node.get("Shared Hit Blocks", 0))
    read = int(plan_node.get("Shared Read Blocks", 0))
    return hit, read


def pick_sample_params(conn) -> dict[str, Any]:
    completed_tid = conn.scalar(
        text(
            "SELECT t.tournament_id FROM tournaments t "
            "JOIN tournament_brackets b ON b.tournament_id = t.tournament_id "
            "WHERE t.status = 'COMPLETED' ORDER BY t.tournament_id DESC LIMIT 1"
        )
    )
    ongoing_tid = conn.scalar(
        text(
            "SELECT t.tournament_id FROM tournaments t "
            "JOIN tournament_brackets b ON b.tournament_id = t.tournament_id "
            "WHERE t.status = 'ONGOING' ORDER BY t.tournament_id DESC LIMIT 1"
        )
    )
    game_id = conn.scalar(text("SELECT game_id FROM tournaments GROUP BY game_id ORDER BY count(*) DESC LIMIT 1"))
    referee_role_id = conn.scalar(text("SELECT role_id FROM roles WHERE role_name = 'REFEREE'"))
    max_audit_ts = conn.scalar(text("SELECT max(created_at) FROM audit_logs"))
    since_ts = max_audit_ts - timedelta(days=30) if max_audit_ts is not None else None
    sample_username = conn.scalar(text("SELECT username FROM users ORDER BY user_id ASC LIMIT 1"))

    if not completed_tid or not ongoing_tid or not game_id or not referee_role_id or not max_audit_ts:
        raise RuntimeError("Database does not contain expected synthetic bigdata records (completed/ongoing/audit).")

    return {
        "completed_tid": int(completed_tid),
        "ongoing_tid": int(ongoing_tid),
        "game_id": int(game_id),
        "referee_role_id": int(referee_role_id),
        "since_ts": since_ts,
        "until_ts": max_audit_ts,
        "sample_username": str(sample_username),
    }


def build_queries() -> list[tuple[str, str, str]]:
    return [
        (
            "tournaments_list_all",
            "GET /tournaments?limit=50 (ORDER BY start_date DESC, tournament_id DESC)",
            "SELECT tournament_id, game_id, area_id, name, format, start_date, end_date, status "
            "FROM tournaments ORDER BY start_date DESC, tournament_id DESC LIMIT 50 OFFSET 0",
        ),
        (
            "tournaments_count_status",
            "GET /tournaments?status=ONGOING (X-Total-Count)",
            "SELECT count(*) FROM tournaments WHERE status = 'ONGOING'",
        ),
        (
            "tournaments_list_status",
            "GET /tournaments?status=ONGOING&limit=50",
            "SELECT tournament_id, game_id, area_id, name, format, start_date, end_date, status "
            "FROM tournaments WHERE status = 'ONGOING' "
            "ORDER BY start_date DESC, tournament_id DESC LIMIT 50 OFFSET 0",
        ),
        (
            "tournaments_count_game",
            "GET /tournaments?game_id=<id> (X-Total-Count)",
            "SELECT count(*) FROM tournaments WHERE game_id = :game_id",
        ),
        (
            "tournaments_list_game",
            "GET /tournaments?game_id=<id>&limit=50",
            "SELECT tournament_id, game_id, area_id, name, format, start_date, end_date, status "
            "FROM tournaments WHERE game_id = :game_id "
            "ORDER BY start_date DESC, tournament_id DESC LIMIT 50 OFFSET 0",
        ),
        (
            "bracket_read",
            "GET /tournaments/{id}/bracket (COMPLETED bracket tree)",
            "SELECT bm.match_id, bm.round_index, bm.position, m.status, m.team1_id, m.team2_id, m.winner_id "
            "FROM bracket_matches bm JOIN matches m ON m.match_id = bm.match_id "
            "WHERE bm.bracket_id = :completed_tid ORDER BY bm.round_index, bm.position",
        ),
        (
            "standings_completed",
            "GET /tournaments/{id}/bracket/standings (COMPLETED snapshot)",
            "SELECT tournament_id, team_id, final_rank, matches_played, wins, losses "
            "FROM tournament_standings WHERE tournament_id = :completed_tid",
        ),
        (
            "standings_ongoing",
            "GET /tournaments/{id}/bracket/standings (ONGOING derived)",
            "SELECT t.status, bm.round_index, m.status, m.team1_id, m.team2_id, m.winner_id "
            "FROM bracket_matches bm "
            "JOIN matches m ON m.match_id = bm.match_id "
            "JOIN tournaments t ON t.tournament_id = bm.tournament_id "
            "WHERE bm.bracket_id = :ongoing_tid",
        ),
        (
            "matches_by_tournament",
            "GET /tournaments/{id}/matches?limit=50",
            "SELECT m.match_id, m.stage_id, m.round_no, m.status, m.scheduled_at "
            "FROM matches m JOIN stages s ON s.stage_id = m.stage_id "
            "WHERE m.tournament_id = :completed_tid "
            "ORDER BY s.sequence_order, m.round_no, m.match_id LIMIT 50 OFFSET 0",
        ),
        (
            "match_games_by_tournament",
            "GET /tournaments/{id}/match-games (W49-05/07)",
            "SELECT mg.game_id, mg.match_id, mg.game_no, mg.score_team1, mg.score_team2, mg.winner_id "
            "FROM match_games mg JOIN matches m ON m.match_id = mg.match_id "
            "WHERE m.tournament_id = :completed_tid ORDER BY mg.match_id, mg.game_no",
        ),
        (
            "matches_upcoming_global",
            "Chatbot list_matches(upcoming) / Admin Dashboard pending matches",
            "SELECT m.match_id, m.tournament_id, m.status, m.scheduled_at "
            "FROM matches m JOIN tournaments t ON t.tournament_id = m.tournament_id "
            "WHERE m.status IN ('PENDING', 'ONGOING') AND t.status IN ('UPCOMING', 'ONGOING') "
            "ORDER BY (m.scheduled_at IS NULL), m.scheduled_at, m.match_id LIMIT 5",
        ),
        (
            "matches_recent_global",
            "Chatbot list_matches(recent)",
            "SELECT m.match_id, m.tournament_id, m.status, m.scheduled_at "
            "FROM matches m JOIN tournaments t ON t.tournament_id = m.tournament_id "
            "WHERE m.status = 'COMPLETED' "
            "ORDER BY (m.scheduled_at IS NULL), m.scheduled_at DESC, m.match_id DESC LIMIT 5",
        ),
        (
            "audit_by_tournament",
            "GET /tournaments/{id}/audit-logs?limit=50",
            "SELECT a.log_id, a.action, a.resource, a.created_at, u.username "
            "FROM audit_logs a LEFT JOIN users u ON u.user_id = a.user_id "
            "WHERE a.tournament_id = :completed_tid ORDER BY a.log_id DESC LIMIT 50 OFFSET 0",
        ),
        (
            "audit_count_action_rare",
            "GET /admin/audit-logs?action=TOURNAMENT_CREATED (X-Total-Count)",
            "SELECT count(*) FROM audit_logs a LEFT JOIN users u ON u.user_id = a.user_id "
            "WHERE a.action = 'TOURNAMENT_CREATED'",
        ),
        (
            "audit_list_action_rare",
            "GET /admin/audit-logs?action=TOURNAMENT_CREATED&limit=50",
            "SELECT a.log_id, a.action, a.resource, a.created_at, u.username "
            "FROM audit_logs a LEFT JOIN users u ON u.user_id = a.user_id "
            "WHERE a.action = 'TOURNAMENT_CREATED' ORDER BY a.log_id DESC LIMIT 50 OFFSET 0",
        ),
        (
            "audit_count_date_range",
            "GET /admin/audit-logs?since=<30d>&until=<max> (X-Total-Count)",
            "SELECT count(*) FROM audit_logs a LEFT JOIN users u ON u.user_id = a.user_id "
            "WHERE a.created_at >= :since_ts AND a.created_at <= :until_ts",
        ),
        (
            "audit_list_date_range",
            "GET /admin/audit-logs?since=<30d>&until=<max>&limit=50",
            "SELECT a.log_id, a.action, a.resource, a.created_at, u.username "
            "FROM audit_logs a LEFT JOIN users u ON u.user_id = a.user_id "
            "WHERE a.created_at >= :since_ts AND a.created_at <= :until_ts "
            "ORDER BY a.log_id DESC LIMIT 50 OFFSET 0",
        ),
        (
            "referees_by_tournament",
            "GET /tournaments/{id}/referees",
            "SELECT ra.assignment_id, ra.user_id, u.username "
            "FROM role_assignments ra JOIN users u ON u.user_id = ra.user_id "
            "WHERE ra.role_id = :referee_role_id AND ra.scope_type = 'TOURNAMENT' "
            "AND ra.scope_id = :ongoing_tid AND ra.revoked_at IS NULL "
            "ORDER BY ra.assignment_id LIMIT 50 OFFSET 0",
        ),
        (
            "auth_login_lookup",
            "POST /auth/login (users lookup by username)",
            "SELECT user_id, role_id, username, password_hash FROM users WHERE username = :sample_username",
        ),
    ]


def collect_db_metadata(conn) -> dict[str, Any]:
    pg_version = conn.scalar(text("SHOW server_version"))
    alembic_head = conn.scalar(text("SELECT version_num FROM alembic_version LIMIT 1"))
    db_bytes = int(conn.scalar(text("SELECT pg_database_size(current_database())")))
    rows = conn.execute(
        text(
            "SELECT tablename, "
            "pg_relation_size(quote_ident(tablename)) AS heap_bytes, "
            "pg_indexes_size(quote_ident(tablename)) AS index_bytes, "
            "pg_total_relation_size(quote_ident(tablename)) AS total_bytes "
            "FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'alembic_version' "
            "ORDER BY tablename"
        )
    ).mappings().all()
    table_stats = {
        row["tablename"]: {
            "heap_bytes": int(row["heap_bytes"]),
            "index_bytes": int(row["index_bytes"]),
            "total_bytes": int(row["total_bytes"]),
        }
        for row in rows
    }
    return {
        "postgres_version": pg_version,
        "alembic_version": alembic_head,
        "database_bytes": db_bytes,
        "table_sizes": table_stats,
    }


def measure_database(db_url: str, db_name: str, runs: int, run_analyze: bool, allow_non_bigdata: bool) -> dict[str, Any]:
    ensure_safe_db_name(db_name, allow_non_bigdata)
    url = make_url(db_url).set(database=db_name)
    engine = create_engine(url, connect_args={"options": "-c timezone=UTC"})
    try:
        if run_analyze:
            with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
                conn.execute(text("ANALYZE"))

        with engine.connect() as conn:
            tx = conn.begin()
            try:
                meta = collect_db_metadata(conn)
                params = pick_sample_params(conn)
                results: dict[str, Any] = {}
                for key, label, sql in build_queries():
                    explain_json_sql = text(f"EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) {sql}")
                    explain_text_sql = text(f"EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) {sql}")

                    # 1 warmup run
                    conn.execute(explain_json_sql, params).scalar_one()

                    plan_times: list[float] = []
                    exec_times: list[float] = []
                    hits: list[int] = []
                    reads: list[int] = []
                    last_plan: dict[str, Any] = {}
                    for _ in range(runs):
                        raw = conn.execute(explain_json_sql, params).scalar_one()
                        entry = raw[0] if isinstance(raw, list) else json.loads(raw)[0]
                        plan_times.append(float(entry["Planning Time"]))
                        exec_times.append(float(entry["Execution Time"]))
                        hit, read = sum_buffers(entry["Plan"])
                        hits.append(hit)
                        reads.append(read)
                        last_plan = entry["Plan"]

                    plan_text_lines = conn.execute(explain_text_sql, params).scalars().all()
                    scans = collect_scan_nodes(last_plan)
                    results[key] = {
                        "label": label,
                        "runs": runs,
                        "median_planning_ms": round(statistics.median(plan_times), 3),
                        "median_execution_ms": round(statistics.median(exec_times), 3),
                        "min_execution_ms": round(min(exec_times), 3),
                        "max_execution_ms": round(max(exec_times), 3),
                        "median_shared_hit": int(statistics.median(hits)),
                        "median_shared_read": int(statistics.median(reads)),
                        "actual_rows": int(last_plan.get("Actual Rows", 0)),
                        "scans": scans,
                        "plan_text": "\n".join(plan_text_lines),
                    }
                    print(
                        f"[{key}] exec={results[key]['median_execution_ms']:.3f}ms "
                        f"buf={results[key]['median_shared_hit']}h/{results[key]['median_shared_read']}r "
                        f"scans={', '.join(scans)}",
                        flush=True,
                    )
            finally:
                tx.rollback()

        serializable_params = {
            k: (v.isoformat() if hasattr(v, "isoformat") else v) for k, v in params.items()
        }
        return {
            "database": db_name,
            "metadata": meta,
            "params": serializable_params,
            "queries": results,
        }
    finally:
        engine.dispose()


def compare_reports(before_path: Path, after_path: Path) -> str:
    before = json.loads(before_path.read_text(encoding="utf-8"))
    after = json.loads(after_path.read_text(encoding="utf-8"))
    lines = [
        f"### Database: `{after['database']}` (`{before['metadata']['alembic_version']}` -> `{after['metadata']['alembic_version']}`)",
        "",
        f"- **DB size before:** `{before['metadata']['database_bytes']:,}` bytes",
        f"- **DB size after:** `{after['metadata']['database_bytes']:,}` bytes "
        f"(delta: `+{after['metadata']['database_bytes'] - before['metadata']['database_bytes']:,}` bytes)",
        "",
        "| Query | Before (ms) | After (ms) | Speedup | Before Buffers (hit/read) | After Buffers (hit/read) | Before Scan | After Scan |",
        "|---|---:|---:|---:|---:|---:|---|---|",
    ]
    for key, bq in before["queries"].items():
        aq = after["queries"][key]
        b_ms = bq["median_execution_ms"]
        a_ms = aq["median_execution_ms"]
        speedup = f"{(b_ms / a_ms):.1f}x" if a_ms > 0 else "inf"
        b_buf = f"{bq['median_shared_hit']}/{bq['median_shared_read']}"
        a_buf = f"{aq['median_shared_hit']}/{aq['median_shared_read']}"
        b_scan = ", ".join(bq["scans"])
        a_scan = ", ".join(aq["scans"])
        lines.append(
            f"| `{key}` | {b_ms:.3f} | {a_ms:.3f} | **{speedup}** | {b_buf} | {a_buf} | `{b_scan}` | `{a_scan}` |"
        )
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=("measure", "compare"), required=True)
    parser.add_argument("--db-name", default=DEFAULT_DB)
    parser.add_argument("--db-url", default=None)
    parser.add_argument("--runs", type=int, default=5)
    parser.add_argument("--analyze", action="store_true")
    parser.add_argument("--allow-non-bigdata", action="store_true")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--before", type=Path)
    parser.add_argument("--after", type=Path)
    args = parser.parse_args()

    if args.mode == "measure":
        db_url = args.db_url or get_settings().DATABASE_URL
        data = measure_database(db_url, args.db_name, args.runs, args.analyze, args.allow_non_bigdata)
        payload = json.dumps(data, ensure_ascii=False, indent=2)
        if args.output:
            args.output.write_text(payload + "\n", encoding="utf-8")
            print(f"Saved report to {args.output}", flush=True)
        else:
            print(payload)
    else:
        if not args.before or not args.after:
            parser.error("--mode compare requires --before and --after")
        print(compare_reports(args.before, args.after))


if __name__ == "__main__":
    main()
