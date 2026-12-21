"""W49-08: Verify performance indexes exist on SQLite/PostgreSQL, round-trip via Alembic, and match planner queries."""

import json
from datetime import date, datetime, timezone
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import inspect, text

import main  # noqa: F401  (register all SQLAlchemy models on Base.metadata for SQLite create_all)
from modules.catalog.models import CompetitionArea, Game
from modules.identity.models import AuditLog, Role, User
from modules.tournaments.models import Stage, Tournament, TournamentBracket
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

    head = ScriptDirectory.from_config(config).get_current_head()
    assert conn.scalar(text("SELECT version_num FROM alembic_version")) == head

    command.downgrade(config, PREV_REVISION)
    conn.execute(text(f'SET LOCAL search_path TO "{schema}"'))
    assert conn.scalar(text("SELECT version_num FROM alembic_version")) == PREV_REVISION
    for table, name, _ in EXPECTED_INDEXES:
        assert name not in _index_map(conn, table), f"Index {name} was not removed on downgrade"

    command.upgrade(config, CURRENT_REVISION)
    conn.execute(text(f'SET LOCAL search_path TO "{schema}"'))
    assert conn.scalar(text("SELECT version_num FROM alembic_version")) == CURRENT_REVISION
    for table, name, columns in EXPECTED_INDEXES:
        indexes = _index_map(conn, table)
        assert name in indexes, f"Index {name} was not recreated on upgrade"
        assert indexes[name] == columns
    command.upgrade(config, head)
    assert conn.scalar(text("SELECT version_num FROM alembic_version")) == head


def test_postgres_planner_uses_new_indexes_when_seqscan_disabled(request):
    if not request.config.getoption("--postgres"):
        pytest.skip("PostgreSQL EXPLAIN check; run with --postgres -m postgres")

    factory = request.getfixturevalue("postgres_session_factory")
    queries = (
        (
            "ix_tournaments_source_start_id",
            "SELECT tournament_id FROM tournaments ORDER BY data_source, start_date DESC, tournament_id DESC LIMIT 50",
        ),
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
        # Give PostgreSQL statistics and enough rows for ORDER BY / LIMIT to prefer the ordered scan.
        db.execute(text("""
            INSERT INTO tournaments (game_id, name, format, start_date, status, data_source, created_at)
            SELECT games.game_id, 'Planner cup ' || sample.n, 'SINGLE_ELIM',
                   DATE '2026-01-01' + sample.n,
                   CASE WHEN sample.n % 16 = 0 THEN 'ONGOING' ELSE 'COMPLETED' END,
                   CASE WHEN sample.n % 4 = 0 THEN 'local' ELSE 'synthetic' END,
                   CURRENT_TIMESTAMP
            FROM games CROSS JOIN generate_series(1, 2048) AS sample(n)
        """))
        db.execute(text("ANALYZE tournaments"))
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


def test_prepare_sparse_audit_requires_explicit_opt_in():
    with pytest.raises(SystemExit, match="--confirm-mutate-benchmark-db"):
        bench.prepare_sparse_audit_cohort(
            "postgresql://localhost/esports_tournament_bigdata",
            "esports_tournament_bigdata",
            allow_non_bigdata=False,
            confirm_mutate=False,
        )


def test_benchmark_measure_succeeds_under_read_only_transaction_on_postgres(request):
    if not request.config.getoption("--postgres"):
        pytest.skip("PostgreSQL read-only benchmark smoke test; run with --postgres -m postgres")

    factory = request.getfixturevalue("postgres_session_factory")
    conn = factory.kw["bind"]

    with factory.begin() as db:
        role_user = db.query(Role).filter(Role.role_name == "VIEWER").one()
        game = db.query(Game).order_by(Game.game_id.asc()).first()
        area = db.query(CompetitionArea).order_by(CompetitionArea.area_id.asc()).first()
        assert game is not None and area is not None

        user = User(
            role_id=role_user.role_id,
            username="bench_ro_user",
            password_hash="not-a-real-hash",
            email="bench_ro_user@example.invalid",
            real_name="Bench ReadOnly",
        )
        db.add(user)
        db.flush()

        t_completed = Tournament(
            game_id=game.game_id,
            area_id=area.area_id,
            name="Bench Completed",
            format="SINGLE_ELIM",
            start_date=date(2026, 11, 1),
            end_date=date(2026, 11, 5),
            status="COMPLETED",
        )
        t_ongoing = Tournament(
            game_id=game.game_id,
            area_id=area.area_id,
            name="Bench Ongoing",
            format="SINGLE_ELIM",
            start_date=date(2026, 12, 1),
            end_date=date(2026, 12, 10),
            status="ONGOING",
        )
        db.add_all([t_completed, t_ongoing])
        db.flush()

        s_completed = Stage(tournament_id=t_completed.tournament_id, name="Main", sequence_order=1)
        s_ongoing = Stage(tournament_id=t_ongoing.tournament_id, name="Main", sequence_order=1)
        db.add_all([s_completed, s_ongoing])
        db.flush()

        db.add_all(
            [
                TournamentBracket(
                    tournament_id=t_completed.tournament_id,
                    stage_id=s_completed.stage_id,
                    team_count=2,
                    round_count=1,
                    team_order=[1, 2],
                    created_by=user.user_id,
                ),
                TournamentBracket(
                    tournament_id=t_ongoing.tournament_id,
                    stage_id=s_ongoing.stage_id,
                    team_count=2,
                    round_count=1,
                    team_order=[1, 2],
                    created_by=user.user_id,
                ),
                AuditLog(
                    user_id=user.user_id,
                    tournament_id=t_completed.tournament_id,
                    action="MATCH_RESULT_SUBMITTED",
                    resource="match",
                    created_at=datetime(2026, 12, 5, 12, 0, tzinfo=timezone.utc),
                ),
            ]
        )

    # 1) Without sparse cohort: strictly read-only transaction skips sparse queries without SQLSTATE 25006.
    with conn.begin_nested():
        conn.execute(text("SET LOCAL transaction_read_only = on"))
        report = bench.measure_connection(conn, db_name="esports_tournament_bigdata", runs=1)
        assert set(report["skipped_queries"]) == set(bench.SPARSE_AUDIT_QUERY_KEYS)
        assert len(report["queries"]) == len(bench.build_queries()) - len(bench.SPARSE_AUDIT_QUERY_KEYS)
        assert "tournaments_count_all" in report["queries"]
        assert "audit_count_action_empty" in report["queries"]
        with pytest.raises(RuntimeError, match="prepare-sparse-audit"):
            bench.measure_connection(
                conn, db_name="esports_tournament_bigdata", runs=1, require_sparse_audit=True
            )

    # 2) Once sparse cohort exists on a benchmark DB, all 22 queries succeed under read-only transaction.
    with factory.begin() as db:
        user = db.query(User).filter(User.username == "bench_ro_user").one()
        t_completed = db.query(Tournament).filter(Tournament.name == "Bench Completed").one()
        db.add(
            AuditLog(
                user_id=user.user_id,
                tournament_id=t_completed.tournament_id,
                action=bench.SPARSE_AUDIT_ACTION,
                resource="tournament",
                resource_id=t_completed.tournament_id,
                created_at=datetime(2026, 12, 5, 13, 0, tzinfo=timezone.utc),
            )
        )

    with conn.begin_nested():
        conn.execute(text("SET LOCAL transaction_read_only = on"))
        report_full = bench.measure_connection(
            conn, db_name="esports_tournament_bigdata", runs=1, require_sparse_audit=True
        )
        assert report_full["skipped_queries"] == {}
        assert len(report_full["queries"]) == len(bench.build_queries())
        assert report_full["queries"]["audit_count_action_sparse"]["matched_rows"] == 1
        assert report_full["queries"]["audit_list_action_sparse"]["actual_rows"] == 1
