-- Mirror of the schema produced by `alembic upgrade head` (source of truth: backend/alembic).
-- Kept in sync by tests/test_schema_sql_sync.py (PostgreSQL); edit migrations first, then this file.

CREATE TABLE roles (
    role_id SERIAL PRIMARY KEY,
    role_name VARCHAR(50) NOT NULL UNIQUE
);
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;

CREATE TABLE revoked_access_tokens (
    token_id VARCHAR(36) PRIMARY KEY,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX ix_revoked_access_tokens_expires_at ON revoked_access_tokens (expires_at);

CREATE TABLE permissions (
    permission_id SERIAL PRIMARY KEY,
    permission_name VARCHAR(100) NOT NULL UNIQUE,
    description VARCHAR(255)
);
-- W48-04: global permissions granted per role (read by has_permission).
CREATE TABLE role_permissions (
    role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
    permission_id INT NOT NULL REFERENCES permissions(permission_id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);
CREATE INDEX ix_role_permissions_permission_id ON role_permissions(permission_id);
CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE RESTRICT,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    real_name VARCHAR(100),
    avatar_url VARCHAR(255),
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX ix_users_username_trgm ON users USING gin (username public.gin_trgm_ops);
CREATE INDEX ix_users_real_name_trgm ON users USING gin (real_name public.gin_trgm_ops);

CREATE TABLE role_assignments (
    assignment_id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
    scope_type VARCHAR(30) NOT NULL,
    scope_id INT,
    -- W47-01: grant/revoke history; revoked rows stay, only revoked_at IS NULL grants anything.
    granted_by INT CONSTRAINT fk_role_assignments_granted_by REFERENCES users(user_id) ON DELETE SET NULL,
    granted_at TIMESTAMPTZ,
    revoked_by INT CONSTRAINT fk_role_assignments_revoked_by REFERENCES users(user_id) ON DELETE SET NULL,
    revoked_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_role_assignments_active ON role_assignments
    (user_id, role_id, scope_type, coalesce(scope_id, 0)) WHERE revoked_at IS NULL;
CREATE INDEX ix_role_assignments_scope ON role_assignments (scope_type, scope_id, role_id);
CREATE TABLE audit_logs (
    log_id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(user_id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    resource VARCHAR(100) NOT NULL,
    details JSON NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    -- W47-02: derived from details by core.audit.record_audit; no FK so history survives deletes.
    tournament_id INT,
    resource_id INT
);
CREATE INDEX ix_audit_logs_tournament_log ON audit_logs (tournament_id, log_id);
CREATE INDEX ix_audit_logs_resource_log ON audit_logs (resource, resource_id, log_id);
CREATE INDEX ix_audit_logs_user_log ON audit_logs (user_id, log_id);
CREATE INDEX ix_audit_logs_action_log ON audit_logs (action, log_id);
CREATE INDEX ix_audit_logs_created_at_log ON audit_logs (created_at, log_id);
CREATE TABLE publishers (
    publisher_id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE
);
CREATE TABLE games (
    game_id SERIAL PRIMARY KEY,
    publisher_id INT NOT NULL REFERENCES publishers(publisher_id),
    name VARCHAR(120) NOT NULL UNIQUE,
    slug VARCHAR(120) NOT NULL UNIQUE
);
CREATE TABLE countries (
    country_code VARCHAR(2) PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE
);
CREATE TABLE competition_areas (
    area_id SERIAL PRIMARY KEY,
    parent_id INT REFERENCES competition_areas(area_id),
    name VARCHAR(120) NOT NULL,
    code VARCHAR(30) NOT NULL UNIQUE,
    country_code VARCHAR(2),
    CONSTRAINT fk_competition_areas_country FOREIGN KEY (country_code)
        REFERENCES countries(country_code) ON DELETE RESTRICT
);
CREATE INDEX ix_competition_areas_country_code ON competition_areas (country_code);
CREATE TABLE organizations (
    organization_id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL UNIQUE
);
CREATE TABLE teams (
    team_id SERIAL PRIMARY KEY,
    organization_id INT REFERENCES organizations(organization_id),
    game_id INT NOT NULL REFERENCES games(game_id),
    name VARCHAR(100) NOT NULL,
    tag VARCHAR(10) NOT NULL UNIQUE,
    data_source VARCHAR(12) NOT NULL DEFAULT 'local',
    source_url VARCHAR(512),
    CONSTRAINT uq_teams_source_url UNIQUE (source_url),
    CONSTRAINT ck_teams_data_source CHECK (
        (data_source = 'liquipedia' AND source_url IS NOT NULL)
        OR (data_source IN ('local', 'synthetic') AND source_url IS NULL)
    ),
    logo_url VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX ix_teams_source_name_id ON teams (data_source, name, team_id);
CREATE TABLE team_memberships (
    membership_id SERIAL PRIMARY KEY,
    team_id INT NOT NULL REFERENCES teams(team_id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    role_in_team VARCHAR(30) NOT NULL,
    joined_date DATE NOT NULL,
    left_date DATE,
    status VARCHAR(20) NOT NULL,
    UNIQUE (team_id, user_id, joined_date)
);
CREATE UNIQUE INDEX uq_one_active_team_per_user ON team_memberships(user_id) WHERE status = 'ACTIVE';
CREATE TABLE tournaments (
    tournament_id SERIAL PRIMARY KEY,
    game_id INT NOT NULL REFERENCES games(game_id),
    area_id INT REFERENCES competition_areas(area_id),
    name VARCHAR(150) NOT NULL,
    format VARCHAR(30) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE,
    status VARCHAR(20) NOT NULL,
    data_source VARCHAR(12) NOT NULL DEFAULT 'local',
    source_url VARCHAR(512),
    CONSTRAINT uq_tournaments_source_url UNIQUE (source_url),
    CONSTRAINT ck_tournaments_data_source CHECK (
        (data_source = 'liquipedia' AND source_url IS NOT NULL)
        OR (data_source IN ('local', 'synthetic') AND source_url IS NULL)
    ),
    description TEXT,
    created_by INT REFERENCES users(user_id) ON DELETE SET NULL,
    roster_locked_at TIMESTAMPTZ,
    roster_locked_by INT CONSTRAINT fk_tournaments_roster_locked_by REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL,
    CHECK (format IN ('SINGLE_ELIM', 'DOUBLE_ELIM', 'ROUND_ROBIN')),
    CONSTRAINT ck_tournaments_status CHECK (status IN ('UPCOMING', 'ONGOING', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT ck_tournaments_dates CHECK (end_date IS NULL OR end_date >= start_date),
    CONSTRAINT ck_tournaments_roster_lock CHECK (roster_locked_at IS NOT NULL OR roster_locked_by IS NULL)
);
CREATE INDEX ix_tournaments_source_start_id ON tournaments (data_source, start_date DESC, tournament_id DESC);
CREATE INDEX ix_tournaments_start_id ON tournaments (start_date, tournament_id);
CREATE INDEX ix_tournaments_status_start_id ON tournaments (status, start_date, tournament_id);
CREATE INDEX ix_tournaments_game_start_id ON tournaments (game_id, start_date, tournament_id);
CREATE TABLE tournament_registrations (
    registration_id SERIAL PRIMARY KEY,
    tournament_id INT NOT NULL REFERENCES tournaments(tournament_id) ON DELETE CASCADE,
    team_id INT NOT NULL REFERENCES teams(team_id) ON DELETE RESTRICT,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    submitted_by INT REFERENCES users(user_id) ON DELETE SET NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_by INT REFERENCES users(user_id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    rejection_reason VARCHAR(500),
    cancelled_by INT REFERENCES users(user_id) ON DELETE SET NULL,
    cancelled_at TIMESTAMPTZ,
    CONSTRAINT uq_registration_tournament_team UNIQUE (tournament_id, team_id),
    CONSTRAINT ck_registration_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
    CONSTRAINT ck_registration_reason CHECK (status IN ('REJECTED', 'CANCELLED') OR rejection_reason IS NULL),
    CONSTRAINT ck_registration_timestamps CHECK (
        (status = 'PENDING' AND reviewed_at IS NULL AND cancelled_at IS NULL)
        OR (status IN ('APPROVED', 'REJECTED') AND reviewed_at IS NOT NULL AND cancelled_at IS NULL)
        OR (status = 'CANCELLED' AND cancelled_at IS NOT NULL))
);
CREATE INDEX ix_tournament_registrations_team_id ON tournament_registrations (team_id);
CREATE TABLE stages (
    stage_id SERIAL PRIMARY KEY,
    tournament_id INT NOT NULL REFERENCES tournaments(tournament_id) ON DELETE CASCADE,
    name VARCHAR(80) NOT NULL,
    sequence_order INT NOT NULL,
    CONSTRAINT uq_stages_tournament_order UNIQUE (tournament_id, sequence_order),
    CONSTRAINT ck_stages_positive_order CHECK (sequence_order > 0),
    CONSTRAINT uq_stages_id_tournament UNIQUE (stage_id, tournament_id),
    CONSTRAINT ck_stages_name CHECK (length(trim(name)) BETWEEN 1 AND 80)
);
CREATE TABLE matches (
    match_id SERIAL PRIMARY KEY,
    tournament_id INT NOT NULL REFERENCES tournaments(tournament_id) ON DELETE CASCADE,
    stage_id INT NOT NULL CONSTRAINT fk_matches_stage REFERENCES stages(stage_id) ON DELETE RESTRICT,
    round_no INT NOT NULL,
    team1_id INT REFERENCES teams(team_id),
    team2_id INT REFERENCES teams(team_id),
    winner_id INT REFERENCES teams(team_id),
    score_team1 INT NOT NULL,
    score_team2 INT NOT NULL,
    next_match_id INT REFERENCES matches(match_id),
    status VARCHAR(20) NOT NULL,
    scheduled_at TIMESTAMPTZ,
    CONSTRAINT fk_matches_stage_tournament FOREIGN KEY (stage_id, tournament_id)
        REFERENCES stages(stage_id, tournament_id) ON DELETE RESTRICT,
    CONSTRAINT ck_matches_status CHECK (status IN ('PENDING', 'ONGOING', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT ck_matches_round CHECK (round_no > 0),
    CONSTRAINT ck_matches_scores CHECK (score_team1 >= 0 AND score_team2 >= 0),
    CONSTRAINT ck_matches_distinct_teams CHECK (team1_id IS NULL OR team2_id IS NULL OR team1_id <> team2_id),
    CONSTRAINT ck_matches_winner_team CHECK (winner_id IS NULL OR (team1_id IS NOT NULL AND team2_id IS NOT NULL AND winner_id IN (team1_id, team2_id))),
    CONSTRAINT ck_matches_result CHECK ((status = 'COMPLETED' AND winner_id IS NOT NULL)
                                        OR (status <> 'COMPLETED' AND winner_id IS NULL))
);
CREATE INDEX ix_matches_tournament_stage ON matches (tournament_id, stage_id, round_no, match_id);
CREATE INDEX ix_matches_team1 ON matches (team1_id);
CREATE INDEX ix_matches_team2 ON matches (team2_id);
CREATE INDEX ix_matches_status_scheduled_id ON matches (status, scheduled_at, match_id);
CREATE TABLE tournament_rosters (
    roster_id SERIAL PRIMARY KEY,
    tournament_id INT NOT NULL REFERENCES tournaments(tournament_id) ON DELETE CASCADE,
    team_id INT NOT NULL CONSTRAINT fk_rosters_team REFERENCES teams(team_id) ON DELETE RESTRICT,
    user_id INT NOT NULL CONSTRAINT fk_rosters_user REFERENCES users(user_id) ON DELETE RESTRICT,
    role_in_team VARCHAR(30) NOT NULL,
    display_name VARCHAR(100),
    CONSTRAINT uq_rosters_tournament_user UNIQUE (tournament_id, user_id),
    CONSTRAINT ck_rosters_role CHECK (role_in_team IN ('PLAYER', 'SUBSTITUTE')),
    CONSTRAINT ck_rosters_display_name CHECK (display_name IS NULL OR length(trim(display_name)) > 0)
);
CREATE INDEX ix_rosters_tournament_team ON tournament_rosters(tournament_id, team_id);
CREATE TABLE tournament_standings (
    tournament_id INT NOT NULL REFERENCES tournaments(tournament_id) ON DELETE CASCADE,
    team_id INT NOT NULL REFERENCES teams(team_id) ON DELETE CASCADE,
    final_rank INT NOT NULL,
    matches_played INT NOT NULL,
    wins INT NOT NULL,
    losses INT NOT NULL,
    points INT NOT NULL,
    prize_money NUMERIC(12,2) NOT NULL,
    PRIMARY KEY (tournament_id, team_id)
);

-- W46-01 managed bracket metadata; legacy matches are not adopted.
ALTER TABLE matches ADD CONSTRAINT uq_matches_bracket_identity UNIQUE (match_id, tournament_id, stage_id);
CREATE TABLE tournament_brackets (
    bracket_id SERIAL NOT NULL,
    tournament_id INTEGER NOT NULL,
    stage_id INTEGER NOT NULL,
    team_count INTEGER NOT NULL,
    round_count INTEGER NOT NULL,
    team_order JSON NOT NULL,
    created_by INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    PRIMARY KEY (bracket_id),
    CONSTRAINT uq_bracket_tournament UNIQUE (tournament_id),
    CONSTRAINT uq_bracket_stage UNIQUE (stage_id),
    CONSTRAINT uq_bracket_identity UNIQUE (bracket_id, tournament_id, stage_id, round_count),
    CONSTRAINT ck_bracket_size CHECK (team_count IN (2,4,8,16,32,64) AND team_count = (1 << round_count) AND round_count BETWEEN 1 AND 6),
    FOREIGN KEY(tournament_id) REFERENCES tournaments (tournament_id) ON DELETE RESTRICT,
    FOREIGN KEY(stage_id) REFERENCES stages (stage_id) ON DELETE RESTRICT,
    FOREIGN KEY(created_by) REFERENCES users (user_id) ON DELETE RESTRICT
);
CREATE TABLE bracket_matches (
    match_id INTEGER NOT NULL,
    bracket_id INTEGER NOT NULL,
    tournament_id INTEGER NOT NULL,
    stage_id INTEGER NOT NULL,
    round_count INTEGER NOT NULL,
    round_index INTEGER NOT NULL,
    position INTEGER NOT NULL,
    next_round INTEGER,
    next_position INTEGER,
    next_slot INTEGER,
    PRIMARY KEY (match_id),
    CONSTRAINT fk_bracket_match_identity FOREIGN KEY(match_id, tournament_id, stage_id) REFERENCES matches (match_id, tournament_id, stage_id) ON DELETE RESTRICT,
    CONSTRAINT fk_bracket_match_bracket FOREIGN KEY(bracket_id, tournament_id, stage_id, round_count) REFERENCES tournament_brackets (bracket_id, tournament_id, stage_id, round_count) ON DELETE RESTRICT,
    CONSTRAINT uq_bracket_match_position UNIQUE (bracket_id, round_index, position),
    CONSTRAINT fk_bracket_match_destination FOREIGN KEY(bracket_id, next_round, next_position) REFERENCES bracket_matches (bracket_id, round_index, position) ON DELETE RESTRICT,
    CONSTRAINT ck_bracket_match_position CHECK (round_count BETWEEN 1 AND 6 AND round_index BETWEEN 1 AND round_count AND position BETWEEN 1 AND (1 << (round_count-round_index))),
    CONSTRAINT ck_bracket_match_destination CHECK ((round_index = round_count AND next_round IS NULL AND next_position IS NULL AND next_slot IS NULL) OR (round_index < round_count AND next_round IS NOT NULL AND next_position IS NOT NULL AND next_slot IS NOT NULL AND next_round = round_index+1 AND next_position = (position+1)/2 AND next_slot = 1+((position-1)%2)))
);

-- W49-01: history of the read-only chatbot (ADR-002); no user id, IP or token is stored.
CREATE TABLE chat_messages (
    message_id SERIAL PRIMARY KEY,
    session_id VARCHAR(64) NOT NULL,
    question TEXT NOT NULL,
    answer TEXT,
    status VARCHAR(20) NOT NULL,
    tools_used JSON NOT NULL,
    model VARCHAR(100) NOT NULL,
    latency_ms INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_chat_messages_status CHECK (status IN ('ANSWERED', 'FAILED')),
    CONSTRAINT ck_chat_messages_latency CHECK (latency_ms >= 0),
    CONSTRAINT ck_chat_messages_answer CHECK (status = 'FAILED' OR answer IS NOT NULL)
);
CREATE INDEX ix_chat_messages_session_message ON chat_messages (session_id, message_id);
CREATE INDEX ix_chat_messages_created_at ON chat_messages (created_at);

-- W49-05: per-game scores of a best-of series, written once with the match result (optional detail).
CREATE TABLE match_games (
    game_id SERIAL PRIMARY KEY,
    match_id INTEGER NOT NULL,
    game_no INTEGER NOT NULL,
    score_team1 INTEGER NOT NULL,
    score_team2 INTEGER NOT NULL,
    winner_id INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_match_games_match FOREIGN KEY (match_id) REFERENCES matches (match_id) ON DELETE CASCADE,
    CONSTRAINT fk_match_games_winner FOREIGN KEY (winner_id) REFERENCES teams (team_id) ON DELETE RESTRICT,
    CONSTRAINT uq_match_games_match_game UNIQUE (match_id, game_no),
    CONSTRAINT ck_match_games_game_no CHECK (game_no BETWEEN 1 AND 7),
    CONSTRAINT ck_match_games_scores CHECK (score_team1 >= 0 AND score_team2 >= 0),
    CONSTRAINT ck_match_games_no_draw CHECK (score_team1 <> score_team2)
);

-- Redundant single-column indexes on primary keys, created by the initial migration (model index=True).
-- Mirrored here so the file matches `alembic upgrade head`; candidate for a cleanup migration.
CREATE INDEX ix_roles_role_id ON roles (role_id);
CREATE INDEX ix_permissions_permission_id ON permissions (permission_id);
CREATE INDEX ix_users_user_id ON users (user_id);
CREATE INDEX ix_role_assignments_assignment_id ON role_assignments (assignment_id);
CREATE INDEX ix_audit_logs_log_id ON audit_logs (log_id);
