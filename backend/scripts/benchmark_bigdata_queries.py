"""W49-08: Read-only EXPLAIN (ANALYZE, BUFFERS) benchmark for main API queries on bigdata PostgreSQL.

Usage:
  Measure baseline or post-index (strictly read-only; safe under default_transaction_read_only=on):
    python scripts/benchmark_bigdata_queries.py --mode measure --db-name esports_tournament_bigdata --output C:/Windows/Temp/w49_08_before.json

  Optional opt-in preparation of sparse positive-row audit cohort on a dedicated benchmark DB:
    python scripts/benchmark_bigdata_queries.py --mode prepare-sparse-audit --db-name esports_tournament_bigdata --confirm-mutate-benchmark-db

  Compare two runs:
    python scripts/benchmark_bigdata_queries.py --mode compare --before C:/Windows/Temp/w49_08_before.json --after C:/Windows/Temp/w49_08_after.json
"""

import argparse
import json
import statistics
import sys
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

BACKEND = Path(__file__).resolve().parents[1]
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

from config.settings import get_settings  # noqa: E402

DEFAULT_DB = "esports_tournament_bigdata"
SPARSE_AUDIT_ACTION = "TOURNAMENT_STATUS_CHANGED"
SPARSE_AUDIT_TARGET_ROWS = 335
SPARSE_AUDIT_QUERY_KEYS = frozenset({"audit_count_action_sparse", "audit_list_action_sparse"})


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
    game_id = conn.scalar(
        text("SELECT game_id FROM tournaments GROUP BY game_id ORDER BY count(*) DESC, game_id ASC LIMIT 1")
    )
    referee_role_id = conn.scalar(
        text("SELECT role_id FROM roles WHERE role_name = 'REFEREE' ORDER BY role_id ASC LIMIT 1")
    )
    max_audit_ts = conn.scalar(text("SELECT max(created_at) FROM audit_logs"))
    since_ts = max_audit_ts - timedelta(days=30) if max_audit_ts is not None else None
    sample_username = conn.scalar(text("SELECT username FROM users ORDER BY user_id ASC LIMIT 1"))
    total_audit_rows = int(conn.scalar(text("SELECT count(*) FROM audit_logs")) or 0)
    sparse_audit_step = max(1, total_audit_rows // (SPARSE_AUDIT_TARGET_ROWS - 1)) if total_audit_rows > 0 else 1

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
        "sparse_audit_action": SPARSE_AUDIT_ACTION,
        "sparse_audit_step": int(sparse_audit_step),
    }


def load_params_from_report(report_path: Path) -> dict[str, Any]:
    report = json.loads(report_path.read_text(encoding="utf-8"))
    raw_params = dict(report["params"])
    for ts_key in ("since_ts", "until_ts"):
        if isinstance(raw_params.get(ts_key), str):
            raw_params[ts_key] = datetime.fromisoformat(raw_params[ts_key])
    return raw_params


def build_queries() -> list[tuple[str, str, str]]:
    return [
        (
            "tournaments_count_all",
            "GET /tournaments (unfiltered X-Total-Count)",
            "SELECT count(*) FROM tournaments",
        ),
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
            "audit_count_action_empty",
            "GET /admin/audit-logs?action=TOURNAMENT_CREATED (X-Total-Count, 0-row lookup)",
            "SELECT count(*) FROM audit_logs a LEFT JOIN users u ON u.user_id = a.user_id "
            "WHERE a.action = 'TOURNAMENT_CREATED'",
        ),
        (
            "audit_list_action_empty",
            "GET /admin/audit-logs?action=TOURNAMENT_CREATED&limit=50 (0-row lookup)",
            "SELECT a.log_id, a.action, a.resource, a.created_at, u.username "
            "FROM audit_logs a LEFT JOIN users u ON u.user_id = a.user_id "
            "WHERE a.action = 'TOURNAMENT_CREATED' ORDER BY a.log_id DESC LIMIT 50 OFFSET 0",
        ),
        (
            "audit_count_action_sparse",
            "GET /admin/audit-logs?action=TOURNAMENT_STATUS_CHANGED (X-Total-Count, sparse positive rows)",
            "SELECT count(*) FROM audit_logs a LEFT JOIN users u ON u.user_id = a.user_id "
            "WHERE a.action = :sparse_audit_action",
        ),
        (
            "audit_list_action_sparse",
            "GET /admin/audit-logs?action=TOURNAMENT_STATUS_CHANGED&limit=50 (sparse positive rows)",
            "SELECT a.log_id, a.action, a.resource, a.created_at, u.username "
            "FROM audit_logs a LEFT JOIN users u ON u.user_id = a.user_id "
            "WHERE a.action = :sparse_audit_action ORDER BY a.log_id DESC LIMIT 50 OFFSET 0",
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
            "FROM pg_tables WHERE schemaname = current_schema() AND tablename <> 'alembic_version' "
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


def _measure_single_query(conn, key: str, label: str, sql: str, params: dict[str, Any], runs: int) -> dict[str, Any]:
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
    actual_rows = int(last_plan.get("Actual Rows", 0))
    if sql.lstrip().upper().startswith("SELECT COUNT(*)"):
        matched_rows = int(conn.scalar(text(sql), params) or 0)
    else:
        matched_rows = actual_rows

    result = {
        "label": label,
        "runs": runs,
        "median_planning_ms": round(statistics.median(plan_times), 3),
        "median_execution_ms": round(statistics.median(exec_times), 3),
        "min_execution_ms": round(min(exec_times), 3),
        "max_execution_ms": round(max(exec_times), 3),
        "median_shared_hit": int(statistics.median(hits)),
        "median_shared_read": int(statistics.median(reads)),
        "actual_rows": actual_rows,
        "matched_rows": matched_rows,
        "scans": scans,
        "plan_text": "\n".join(plan_text_lines),
    }
    print(
        f"[{key}] exec={result['median_execution_ms']:.3f}ms "
        f"rows={matched_rows}/{actual_rows} "
        f"buf={result['median_shared_hit']}h/{result['median_shared_read']}r "
        f"scans={', '.join(scans)}",
        flush=True,
    )
    return result


def measure_connection(
    conn,
    db_name: str,
    runs: int,
    params: dict[str, Any] | None = None,
    require_sparse_audit: bool = False,
) -> dict[str, Any]:
    """Run EXPLAIN (ANALYZE, BUFFERS) benchmarks on an existing read-only connection/transaction."""
    meta = collect_db_metadata(conn)
    active_params = dict(params) if params is not None else pick_sample_params(conn)
    all_queries = build_queries()
    results: dict[str, Any] = {}
    skipped_queries: dict[str, str] = {}

    sparse_action = active_params.get("sparse_audit_action", SPARSE_AUDIT_ACTION)
    sparse_cohort_rows = int(
        conn.scalar(
            text("SELECT count(*) FROM audit_logs WHERE action = :sparse_audit_action"),
            {"sparse_audit_action": sparse_action},
        )
        or 0
    )
    if sparse_cohort_rows == 0 and require_sparse_audit:
        raise RuntimeError(
            f"Sparse audit cohort ({sparse_action!r}) has 0 rows in {db_name!r}. "
            "Run --mode prepare-sparse-audit --confirm-mutate-benchmark-db on a dedicated benchmark DB first."
        )

    for key, label, sql in all_queries:
        if key in SPARSE_AUDIT_QUERY_KEYS and sparse_cohort_rows == 0:
            reason = (
                f"No rows for action={sparse_action!r}; run --mode prepare-sparse-audit "
                "--confirm-mutate-benchmark-db on a dedicated benchmark DB first."
            )
            skipped_queries[key] = reason
            print(f"[{key}] SKIPPED ({reason})", flush=True)
            continue
        results[key] = _measure_single_query(conn, key, label, sql, active_params, runs)

    serializable_params = {
        k: (v.isoformat() if hasattr(v, "isoformat") else v) for k, v in active_params.items()
    }
    return {
        "database": db_name,
        "metadata": meta,
        "params": serializable_params,
        "queries": results,
        "skipped_queries": skipped_queries,
    }


def measure_database(
    db_url: str,
    db_name: str,
    runs: int,
    run_analyze: bool,
    allow_non_bigdata: bool,
    params_from: Path | None = None,
    require_sparse_audit: bool = False,
) -> dict[str, Any]:
    ensure_safe_db_name(db_name, allow_non_bigdata)
    url = make_url(db_url).set(database=db_name)
    engine = create_engine(url, connect_args={"options": "-c timezone=UTC"})
    try:
        if run_analyze:
            with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
                conn.execute(text("ANALYZE"))

        loaded_params = load_params_from_report(params_from) if params_from else None
        with engine.connect() as conn:
            tx = conn.begin()
            try:
                conn.execute(text("SET TRANSACTION READ ONLY"))
                return measure_connection(
                    conn,
                    db_name=db_name,
                    runs=runs,
                    params=loaded_params,
                    require_sparse_audit=require_sparse_audit,
                )
            finally:
                tx.rollback()
    finally:
        engine.dispose()


def prepare_sparse_audit_cohort(
    db_url: str,
    db_name: str,
    allow_non_bigdata: bool,
    confirm_mutate: bool,
    sparse_step: int | None = None,
) -> dict[str, Any]:
    """Explicit opt-in preparation step that tags a sparse audit_logs cohort on a dedicated benchmark DB."""
    if not confirm_mutate:
        raise SystemExit(
            "Refusing to mutate database without --confirm-mutate-benchmark-db. "
            "Only run --mode prepare-sparse-audit against a dedicated benchmark database."
        )
    ensure_safe_db_name(db_name, allow_non_bigdata)
    url = make_url(db_url).set(database=db_name)
    engine = create_engine(url, connect_args={"options": "-c timezone=UTC"})
    try:
        with engine.begin() as conn:
            total_audit_rows = int(conn.scalar(text("SELECT count(*) FROM audit_logs")) or 0)
            if total_audit_rows == 0:
                raise RuntimeError(f"Table audit_logs is empty in {db_name!r}; cannot prepare sparse audit cohort.")
            step = int(sparse_step) if sparse_step is not None else max(1, total_audit_rows // (SPARSE_AUDIT_TARGET_ROWS - 1))
            if step < 1:
                raise ValueError("sparse_step must be >= 1")
            result = conn.execute(
                text(
                    "UPDATE audit_logs "
                    "SET action = :sparse_audit_action, resource = 'tournament', resource_id = tournament_id "
                    "WHERE mod(log_id, :sparse_audit_step) = 1"
                ),
                {"sparse_audit_action": SPARSE_AUDIT_ACTION, "sparse_audit_step": step},
            )
            updated_rows = int(result.rowcount or 0)
        with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
            conn.execute(text("ANALYZE audit_logs"))
        return {
            "database": db_name,
            "sparse_audit_action": SPARSE_AUDIT_ACTION,
            "sparse_audit_step": step,
            "updated_rows": updated_rows,
        }
    finally:
        engine.dispose()


def _format_rows_cell(entry: dict[str, Any]) -> str:
    actual = int(entry.get("actual_rows", 0))
    matched = int(entry.get("matched_rows", actual))
    if matched != actual:
        return f"{matched:,} (count)"
    return f"{actual:,}"


def compare_reports(before_path: Path, after_path: Path) -> str:
    before = json.loads(before_path.read_text(encoding="utf-8"))
    after = json.loads(after_path.read_text(encoding="utf-8"))

    before_params = before.get("params", {})
    after_params = after.get("params", {})
    if before_params != after_params:
        all_keys = sorted(set(before_params) | set(after_params))
        diffs = [
            f"{k}: before={before_params.get(k)!r} != after={after_params.get(k)!r}"
            for k in all_keys
            if before_params.get(k) != after_params.get(k)
        ]
        raise ValueError(f"Benchmark params mismatch between reports: {'; '.join(diffs)}")

    before_keys = list(before["queries"].keys())
    after_keys = list(after["queries"].keys())
    if set(before_keys) != set(after_keys):
        raise ValueError(
            f"Benchmark query sets differ: before_only={sorted(set(before_keys) - set(after_keys))}, "
            f"after_only={sorted(set(after_keys) - set(before_keys))}"
        )

    lines = [
        f"### Database: `{after['database']}` (`{before['metadata']['alembic_version']}` -> `{after['metadata']['alembic_version']}`)",
        "",
        f"- **DB size before:** `{before['metadata']['database_bytes']:,}` bytes",
        f"- **DB size after:** `{after['metadata']['database_bytes']:,}` bytes "
        f"(delta: `+{after['metadata']['database_bytes'] - before['metadata']['database_bytes']:,}` bytes)",
        "",
        "| Query | Rows | Before (ms) | After (ms) | Speedup | Before Buffers (hit/read) | After Buffers (hit/read) | Before Scan | After Scan |",
        "|---|---:|---:|---:|---:|---:|---:|---|---|",
    ]
    for key, bq in before["queries"].items():
        aq = after["queries"][key]
        b_actual = int(bq.get("actual_rows", 0))
        a_actual = int(aq.get("actual_rows", 0))
        b_matched = int(bq.get("matched_rows", b_actual))
        a_matched = int(aq.get("matched_rows", a_actual))
        if b_actual != a_actual or b_matched != a_matched:
            raise ValueError(
                f"Matched/actual row count mismatch for query {key!r}: "
                f"before=({b_matched}/{b_actual}) != after=({a_matched}/{a_actual})"
            )
        b_ms = bq["median_execution_ms"]
        a_ms = aq["median_execution_ms"]
        speedup = f"{(b_ms / a_ms):.1f}x" if a_ms > 0 else "inf"
        b_buf = f"{bq['median_shared_hit']}/{bq['median_shared_read']}"
        a_buf = f"{aq['median_shared_hit']}/{aq['median_shared_read']}"
        b_scan = ", ".join(bq["scans"])
        a_scan = ", ".join(aq["scans"])
        lines.append(
            f"| `{key}` | {_format_rows_cell(aq)} | {b_ms:.3f} | {a_ms:.3f} | **{speedup}** | "
            f"{b_buf} | {a_buf} | `{b_scan}` | `{a_scan}` |"
        )
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=("measure", "compare", "prepare-sparse-audit"), required=True)
    parser.add_argument("--db-name", default=DEFAULT_DB)
    parser.add_argument("--db-url", default=None)
    parser.add_argument("--runs", type=int, default=5)
    parser.add_argument("--analyze", action="store_true")
    parser.add_argument("--allow-non-bigdata", action="store_true")
    parser.add_argument("--params-from", type=Path, default=None)
    parser.add_argument("--require-sparse-audit", action="store_true")
    parser.add_argument("--confirm-mutate-benchmark-db", action="store_true")
    parser.add_argument("--sparse-step", type=int, default=None)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--before", type=Path)
    parser.add_argument("--after", type=Path)
    args = parser.parse_args()

    if args.mode == "measure":
        db_url = args.db_url or get_settings().DATABASE_URL
        data = measure_database(
            db_url,
            args.db_name,
            args.runs,
            args.analyze,
            args.allow_non_bigdata,
            params_from=args.params_from,
            require_sparse_audit=args.require_sparse_audit,
        )
        payload = json.dumps(data, ensure_ascii=False, indent=2)
        if args.output:
            args.output.write_text(payload + "\n", encoding="utf-8")
            print(f"Saved report to {args.output}", flush=True)
        else:
            print(payload)
    elif args.mode == "prepare-sparse-audit":
        db_url = args.db_url or get_settings().DATABASE_URL
        summary = prepare_sparse_audit_cohort(
            db_url,
            args.db_name,
            args.allow_non_bigdata,
            confirm_mutate=args.confirm_mutate_benchmark_db,
            sparse_step=args.sparse_step,
        )
        print(json.dumps(summary, ensure_ascii=False, indent=2))
    else:
        if not args.before or not args.after:
            parser.error("--mode compare requires --before and --after")
        print(compare_reports(args.before, args.after))


if __name__ == "__main__":
    main()
