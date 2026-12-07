"""W49-08: Verify performance indexes exist on SQLite/PostgreSQL, round-trip via Alembic, and match planner queries."""

import json
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import inspect, text

import main  # noqa: F401  (register all SQLAlchemy models on Base.metadata for SQLite create_all)
from scripts import benchmark_bigdata_queries as bench

pytestmark = pytest.mark.postgres

BACKEND = Path(__file__).resolve().parents[1]
PREV_REVISION = "j49a05b00001"
CURRENT_REVISION = "k49a08b00001"

EXPECTED_INDEXES: tuple[tuple[str, str, list[str]], ...] = (
    ("tournaments", "ix_tournaments_start_id", ["start_date", "tournament_id"]),
    ("tournaments", "ix_tournaments_status_start_id", ["status", "start_date", "tournament_id"]),
    ("tournaments", "ix_tournaments_game_start_id", ["game_id", "start_date", "tournament_id"]),
    ("matches", "ix_matches_status_scheduled_id", ["status", "scheduled_at", "match_id"]),
    ("audit_logs", "ix_audit_logs_action_log", ["action", "log_id"]),
    ("audit_logs", "ix_audit_logs_created_at_log", ["created_at", "log_id"]),
    ("role_assignments", "ix_role_assignments_scope", ["scope_type", "scope_id", "role_id"]),
)


def _index_map(bind, table_name: str) -> dict[str, list[str]]:
    return {idx["name"]: list(idx["column_names"]) for idx in inspect(bind).get_indexes(table_name)}


def test_performance_indexes_exist_on_sqlite_and_postgres(base_session_factory):
    with base_session_factory() as db:
        bind = db.get_bind()
        for table, name, columns in EXPECTED_INDEXES:
            indexes = _index_map(bind, table)
            assert name in indexes, f"Missing index {name} on table {table}"
            assert indexes[name] == columns, f"Index {name} columns mismatch: {indexes[name]} != {columns}"


def test_k49a08b00001_downgrade_and_upgrade_round_trip(request):
    if not request.config.getoption("--postgres"):
        pytest.skip("PostgreSQL migration round-trip; run with --postgres -m postgres")

    factory = request.getfixturevalue("postgres_session_factory")
    conn = factory.kw["bind"]
    schema = conn.scalar(text("SELECT current_schema()"))

    config = Config(str(BACKEND / "alembic.ini"))
    config.attributes["connection"] = conn
    config.attributes["version_table_schema"] = schema

    assert conn.scalar(text("SELECT version_num FROM alembic_version")) == CURRENT_REVISION

    command.downgrade(config, PREV_REVISION)
    conn.execute(text(f'SET LOCAL search_path TO "{schema}"'))
    assert conn.scalar(text("SELECT version_num FROM alembic_version")) == PREV_REVISION
    for table, name, _ in EXPECTED_INDEXES:
        assert name not in _index_map(conn, table), f"Index {name} was not removed on downgrade"

    command.upgrade(config, "head")
    conn.execute(text(f'SET LOCAL search_path TO "{schema}"'))
    assert conn.scalar(text("SELECT version_num FROM alembic_version")) == CURRENT_REVISION
    for table, name, columns in EXPECTED_INDEXES:
        indexes = _index_map(conn, table)
        assert name in indexes, f"Index {name} was not recreated on upgrade"
        assert indexes[name] == columns


def test_postgres_planner_uses_new_indexes_when_seqscan_disabled(request):
    if not request.config.getoption("--postgres"):
        pytest.skip("PostgreSQL EXPLAIN check; run with --postgres -m postgres")

    factory = request.getfixturevalue("postgres_session_factory")
    queries = (
        (
            "ix_tournaments_start_id",
            "SELECT tournament_id FROM tournaments ORDER BY start_date DESC, tournament_id DESC LIMIT 50",
        ),
        (
            "ix_tournaments_status_start_id",
            "SELECT tournament_id FROM tournaments WHERE status = 'ONGOING' "
            "ORDER BY start_date DESC, tournament_id DESC LIMIT 50",
        ),
        (
            "ix_tournaments_game_start_id",
            "SELECT tournament_id FROM tournaments WHERE game_id = 1 "
            "ORDER BY start_date DESC, tournament_id DESC LIMIT 50",
        ),
        (
            "ix_matches_status_scheduled_id",
            "SELECT match_id FROM matches WHERE status = 'PENDING' ORDER BY scheduled_at, match_id LIMIT 5",
        ),
        (
            "ix_audit_logs_action_log",
            "SELECT log_id FROM audit_logs WHERE action = 'TOURNAMENT_CREATED' ORDER BY log_id DESC LIMIT 50",
        ),
        (
            "ix_audit_logs_created_at_log",
            "SELECT log_id FROM audit_logs WHERE created_at >= '2026-11-01T00:00:00Z' "
            "AND created_at <= '2026-12-06T23:59:59Z'",
        ),
        (
            "ix_role_assignments_scope",
            "SELECT assignment_id FROM role_assignments "
            "WHERE scope_type = 'TOURNAMENT' AND scope_id = 1 AND role_id = 1",
        ),
    )

    with factory() as db:
        db.execute(text("SET LOCAL enable_seqscan = off"))
        for expected_index, sql in queries:
            plan = "\n".join(db.execute(text(f"EXPLAIN {sql}")).scalars().all())
            assert expected_index in plan, f"Expected planner to use {expected_index}, got:\n{plan}"


def test_build_queries_includes_unfiltered_tournament_count_and_both_audit_action_cases():
    query_keys = [key for key, _, _ in bench.build_queries()]
    assert "tournaments_count_all" in query_keys
    assert "tournaments_list_all" in query_keys
    assert "audit_count_action_empty" in query_keys
    assert "audit_list_action_empty" in query_keys
    assert "audit_count_action_sparse" in query_keys
    assert "audit_list_action_sparse" in query_keys
    assert bench.SPARSE_AUDIT_QUERY_KEYS.issubset(set(query_keys))


def test_compare_reports_rejects_mismatched_params_or_row_counts(tmp_path):
    base_report = {
        "database": "esports_tournament_bigdata",
        "metadata": {"alembic_version": "j49a05b00001", "database_bytes": 1000},
        "params": {"game_id": 1, "completed_tid": 100},
        "queries": {
            "tournaments_count_all": {
                "median_execution_ms": 18.0,
                "median_shared_hit": 500,
                "median_shared_read": 0,
                "actual_rows": 1,
                "matched_rows": 68000,
                "scans": ["Seq Scan(tournaments)"],
            }
        },
    }
    after_ok = {
        "database": "esports_tournament_bigdata",
        "metadata": {"alembic_version": "k49a08b00001", "database_bytes": 1200},
        "params": {"game_id": 1, "completed_tid": 100},
        "queries": {
            "tournaments_count_all": {
                "median_execution_ms": 9.0,
                "median_shared_hit": 200,
                "median_shared_read": 0,
                "actual_rows": 1,
                "matched_rows": 68000,
                "scans": ["Index Only Scan(ix_tournaments_start_id)"],
            }
        },
    }

    before_path = tmp_path / "before.json"
    after_path = tmp_path / "after.json"
    before_path.write_text(json.dumps(base_report), encoding="utf-8")
    after_path.write_text(json.dumps(after_ok), encoding="utf-8")

    md = bench.compare_reports(before_path, after_path)
    assert "68,000 (count)" in md
    assert "**2.0x**" in md

    bad_params = json.loads(json.dumps(after_ok))
    bad_params["params"]["game_id"] = 2
    after_path.write_text(json.dumps(bad_params), encoding="utf-8")
    with pytest.raises(ValueError, match="params mismatch"):
        bench.compare_reports(before_path, after_path)

    bad_rows = json.loads(json.dumps(after_ok))
    bad_rows["queries"]["tournaments_count_all"]["matched_rows"] = 67999
    after_path.write_text(json.dumps(bad_rows), encoding="utf-8")
    with pytest.raises(ValueError, match="row count mismatch"):
        bench.compare_reports(before_path, after_path)
