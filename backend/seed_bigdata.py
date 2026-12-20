"""Generate and measure an isolated PostgreSQL dataset for W49-06."""

import argparse
import json
import os
import subprocess
from datetime import date
from pathlib import Path
from time import perf_counter

from alembic import command
from alembic.config import Config
from argon2 import PasswordHasher
from psycopg2.errors import DuplicateDatabase
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from config.settings import get_settings
from seed import seed_reference_data

BACKEND = Path(__file__).resolve().parent
SQL = BACKEND.parent / 'database' / 'bigdata'
DATABASE = 'esports_tournament_bigdata'


def progress(message):
    print(message, flush=True)


def run_sql(connection, filename, params):
    with connection.connection.driver_connection.cursor() as cursor:
        cursor.execute((SQL / filename).read_text(encoding='utf-8-sig'), params)
        return cursor.fetchall() if cursor.description else None


def measure(connection):
    tables = connection.execute(text("""
        SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename NOT IN ('alembic_version', 'revoked_access_tokens')
        ORDER BY tablename
    """)).scalars().all()
    return {name: dict(connection.execute(text(f'''
        SELECT count(*) AS rows, pg_total_relation_size(:name) AS bytes FROM "{name}"
    '''), {'name': name}).mappings().one()) for name in tables}


def validate(connection, params, count, full):
    failures = run_sql(connection, 'verify.sql', params)
    if failures:
        raise RuntimeError(f'Invalid synthetic dataset: {failures}')
    tables = measure(connection)
    expected = {'users': params['users'], 'teams': params['teams'], 'tournaments': count,
                'matches': 15 * count, 'bracket_matches': 15 * count,
                'tournament_registrations': 20 * count, 'tournament_rosters': 80 * count,
                'team_memberships': params['users'], 'chat_messages': params['chats']}
    if len(tables) != 23 or any(not table['rows'] for table in tables.values()):
        raise RuntimeError('Expected all 23 application tables to contain data')
    for table, rows in expected.items():
        if tables[table]['rows'] != rows:
            raise RuntimeError(f'{table}: expected {rows} rows, got {tables[table]["rows"]}')
    million_tables = [name for name, table in tables.items() if table['rows'] >= 1_000_000]
    if full and len(million_tables) < 9:
        raise RuntimeError('Full dataset must have at least 9 tables with one million rows')
    size = connection.scalar(text('SELECT pg_database_size(current_database())'))
    return {'database_bytes': size, 'million_tables': million_tables, 'tables': tables}


def generate(url, args, name):
    params = {
        'seed': args.seed, 'as_of': args.as_of, 'organizations': max(1, 10_000 // args.divisor),
        'teams_per_game': max(20, 12_500 // args.divisor), 'chats': max(1, 50_000 // args.divisor),
        'password_hash': PasswordHasher().hash('Synthetic-W49-local-only', salt=b'w49-06-demo-salt'),
    }
    params['teams'] = 4 * params['teams_per_game']
    params['users'] = max(8 * params['teams'] + 2, 1_000_000 // args.divisor)
    count = max(4, 68_000 // args.divisor)
    timer = perf_counter()
    admin = create_engine(url.set(database='postgres'), isolation_level='AUTOCOMMIT')
    try:
        with admin.connect() as connection:
            connection.exec_driver_sql(f'CREATE DATABASE "{name}" TEMPLATE template0 ENCODING \'UTF8\'')
    except ProgrammingError as error:
        if isinstance(error.orig, DuplicateDatabase):
            raise SystemExit(f'{name} already exists. Choose an unused --suffix for another run.') from None
        raise
    finally:
        admin.dispose()

    engine = create_engine(url.set(database=name), connect_args={'options': '-c timezone=UTC'})
    try:
        progress(f'{name}: applying migrations and catalog seed')
        with engine.begin() as connection:
            config = Config(str(BACKEND / 'alembic.ini'))
            config.set_main_option('script_location', str(BACKEND / 'alembic'))
            config.attributes['connection'] = connection
            command.upgrade(config, 'head')
            with Session(connection) as db:
                seed_reference_data(db)
        progress(f'Loading {params["users"]:,} users, {params["teams"]:,} teams and memberships')
        with engine.begin() as connection:
            run_sql(connection, 'entities.sql', params)
        for first in range(1, count + 1, args.batch):
            last = min(first + args.batch - 1, count)
            with engine.begin() as connection:
                run_sql(connection, 'tournaments.sql', params | {'first': first, 'last': last})
            progress(f'Tournaments {last:,}/{count:,} ({perf_counter()-timer:.1f}s)')
        with engine.begin() as connection:
            run_sql(connection, 'finalize.sql', params)
        load_seconds = perf_counter() - timer
        progress(f'Loaded and analyzed in {load_seconds:.2f}s')
        progress('Validating business rules and measuring all tables')
        with engine.connect() as connection:
            metrics = validate(connection, params, count, args.divisor == 1)
    finally:
        engine.dispose()
    return {'database': name, 'seed': args.seed, 'as_of': str(args.as_of), 'scale_divisor': args.divisor,
            'load_seconds': round(load_seconds, 2), 'elapsed_seconds': round(perf_counter()-timer, 2)} | metrics


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--divisor', type=int, default=100, help='100 for pilot and 1 for full size')
    parser.add_argument('--seed', type=int, default=4906)
    parser.add_argument('--as-of', type=date.fromisoformat, default=date(2026, 12, 6))
    parser.add_argument('--batch', type=int, default=2000, help='tournaments per transaction')
    parser.add_argument('--suffix', choices=('retry', 'verify'), help='use another clean synthetic database')
    parser.add_argument('--report', type=Path, help='also save the JSON metrics at this path')
    parser.add_argument('--dump', type=Path, help='measure a pg_dump custom archive at this path')
    parser.add_argument('--pg-dump', default='pg_dump')
    args = parser.parse_args()
    if not 1 <= args.divisor <= 100 or args.batch < 1 or not 0 <= args.seed < 2**31:
        parser.error('divisor must be 1..100, batch positive and seed a nonnegative 32-bit integer')
    if args.dump and args.dump.exists():
        parser.error('the dump path already exists')
    url = make_url(get_settings().DATABASE_URL)
    if url.host not in {'localhost', '127.0.0.1', '::1'}:
        parser.error('the synthetic loader requires a local PostgreSQL instance')
    name = DATABASE if args.divisor == 1 else f'{DATABASE}_pilot_{args.divisor}'
    if args.suffix:
        name += '_' + args.suffix
    result = generate(url, args, name)
    if args.dump:
        progress('Creating the custom-format archive')
        started = perf_counter()
        subprocess.run([args.pg_dump, '-h', url.host, '-p', str(url.port or 5432), '-U', url.username,
                        '-w', '-Fc', '-f', str(args.dump), name], check=True,
                       env=os.environ | {'PGPASSWORD': url.password or ''})
        result['dump_bytes'] = args.dump.stat().st_size
        result['dump_seconds'] = round(perf_counter()-started, 2)
    summary = json.dumps(result, ensure_ascii=False, indent=2)
    if args.report:
        args.report.write_text(summary + '\n', encoding='utf-8')
    progress(summary)


if __name__ == '__main__':
    main()
