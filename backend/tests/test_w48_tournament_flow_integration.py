"""W48-07: End-to-end API integration test for the full tournament lifecycle.

Covers the complete flow through real HTTP endpoints on both SQLite and PostgreSQL:
  create teams & players -> create tournament -> register & approve teams ->
  edit & lock roster -> create stage -> preview & create bracket ->
  open tournament (ONGOING) & assign referee -> start matches & submit results ->
  verify provisional & final standings (plus tournament_standings persistence) ->
  complete tournament & verify audit trail.
"""

from datetime import date, timedelta

import pytest
from sqlalchemy import select

from modules.identity.models import AuditLog, Role, User
from modules.tournaments.models import TournamentStanding
from test_catalog_api import session_factory
from test_permissions import access

__all__ = ["access", "session_factory"]
pytestmark = pytest.mark.postgres


def _create_team_with_player(
    client,
    headers,
    session_factory,
    roles,
    *,
    manager_name: str,
    player_name: str,
    team_name: str,
    tag: str,
    game_id: int = 1,
) -> tuple[int, int]:
    """Create a TEAM_MANAGER + PLAYER in DB, then create team and add player via API."""
    with session_factory.begin() as db:
        mgr = User(
            username=manager_name,
            email=f"{manager_name}@example.com",
            password_hash="unused",
            role_id=roles["TEAM_MANAGER"],
        )
        plr = User(
            username=player_name,
            email=f"{player_name}@example.com",
            password_hash="unused",
            role_id=roles["PLAYER"],
        )
        db.add_all([mgr, plr])
        db.flush()
        mgr_id = mgr.user_id
        plr_id = plr.user_id

    from core.security import create_access_token

    mgr_headers = {"Authorization": "Bearer " + create_access_token({"sub": str(mgr_id)})}
    team_res = client.post(
        "/api/v1/teams",
        headers=mgr_headers,
        json={"name": team_name, "tag": tag, "game_id": game_id},
    )
    assert team_res.status_code == 201, team_res.text
    team_id = team_res.json()["team_id"]

    mem_res = client.post(
        f"/api/v1/teams/{team_id}/members",
        headers=mgr_headers,
        json={"username": player_name, "role_in_team": "PLAYER"},
    )
    assert mem_res.status_code == 201, mem_res.text
    return team_id, plr_id


def test_full_tournament_lifecycle_api_end_to_end(access, session_factory):
    """Full API lifecycle:
    create -> register/approve -> roster -> stage -> bracket -> ONGOING ->
    referee -> matches/results -> COMPLETED -> FINAL standings + audit log.
    """
    client, headers, users, teams, roles = access
    org_headers = headers("organizer")
    ref_headers = headers("referee")

    # 1. Create 4 teams with active players via API
    team_specs = [
        ("mgr_w48_1", "plr_w48_1", "Flow Alpha", "FA1"),
        ("mgr_w48_2", "plr_w48_2", "Flow Beta", "FB2"),
        ("mgr_w48_3", "plr_w48_3", "Flow Gamma", "FG3"),
        ("mgr_w48_4", "plr_w48_4", "Flow Delta", "FD4"),
    ]
    team_ids: list[int] = []
    team_players: dict[int, int] = {}
    mgr_headers_by_team: dict[int, dict[str, str]] = {}

    from core.security import create_access_token

    for mgr_name, plr_name, tname, tag in team_specs:
        tid_team, pid = _create_team_with_player(
            client,
            headers,
            session_factory,
            roles,
            manager_name=mgr_name,
            player_name=plr_name,
            team_name=tname,
            tag=tag,
        )
        team_ids.append(tid_team)
        team_players[tid_team] = pid
        with session_factory.begin() as db:
            uid = db.scalar(select(User.user_id).where(User.username == mgr_name))
        mgr_headers_by_team[tid_team] = {
            "Authorization": "Bearer " + create_access_token({"sub": str(uid)})
        }

    # 2. Organizer creates a SINGLE_ELIM tournament
    create_t = client.post(
        "/api/v1/tournaments",
        headers=org_headers,
        json={
            "name": "W48 Flow Integration Cup",
            "game_id": 1,
            "format": "SINGLE_ELIM",
            "start_date": (date.today() + timedelta(days=3)).isoformat(),
        },
    )
    assert create_t.status_code == 201, create_t.text
    tid = create_t.json()["tournament_id"]
    assert create_t.json()["status"] == "UPCOMING"

    # 3. Register all 4 teams & approve them
    for team_id in team_ids:
        reg_res = client.post(
            f"/api/v1/tournaments/{tid}/registrations",
            headers=mgr_headers_by_team[team_id],
            json={"team_id": team_id},
        )
        assert reg_res.status_code == 201, reg_res.text
        reg_id = reg_res.json()["registration_id"]

        dec_res = client.post(
            f"/api/v1/tournaments/{tid}/registrations/{reg_id}/decision",
            headers=org_headers,
            json={"status": "APPROVED"},
        )
        assert dec_res.status_code == 200, dec_res.text
        assert dec_res.json()["status"] == "APPROVED"

    # 4. Set tournament roster for all 4 approved teams before locking
    for team_id in team_ids:
        roster_put = client.put(
            f"/api/v1/tournaments/{tid}/teams/{team_id}/roster",
            headers=mgr_headers_by_team[team_id],
            json={"members": [{"user_id": team_players[team_id], "role_in_team": "PLAYER"}]},
        )
        assert roster_put.status_code == 200, roster_put.text

    first_team = team_ids[0]

    lock_res = client.post(f"/api/v1/tournaments/{tid}/roster-lock", headers=org_headers)
    assert lock_res.status_code == 200, lock_res.text
    assert lock_res.json()["locked"] is True

    # Editing roster after lock must fail with 409
    locked_put = client.put(
        f"/api/v1/tournaments/{tid}/teams/{first_team}/roster",
        headers=mgr_headers_by_team[first_team],
        json={"members": [{"user_id": team_players[first_team], "role_in_team": "SUBSTITUTE"}]},
    )
    assert locked_put.status_code == 409

    # 5. Create stage
    stage_res = client.post(
        f"/api/v1/tournaments/{tid}/stages",
        headers=org_headers,
        json={"name": "Playoffs", "sequence_order": 1},
    )
    assert stage_res.status_code == 201, stage_res.text
    stage_id = stage_res.json()["stage_id"]

    # 6. Preview & create 4-team bracket
    preview_res = client.post(
        f"/api/v1/tournaments/{tid}/bracket/preview",
        headers=org_headers,
        json={"stage_id": stage_id, "team_ids": team_ids},
    )
    assert preview_res.status_code == 200, preview_res.text
    preview_token = preview_res.json()["preview_token"]

    bracket_res = client.post(
        f"/api/v1/tournaments/{tid}/bracket",
        headers=org_headers,
        json={"stage_id": stage_id, "team_ids": team_ids, "preview_token": preview_token},
    )
    assert bracket_res.status_code == 201, bracket_res.text
    nodes = bracket_res.json()["matches"]
    assert len(nodes) == 3

    semi1 = next(n for n in nodes if n["round_index"] == 1 and n["position"] == 1)
    semi2 = next(n for n in nodes if n["round_index"] == 1 and n["position"] == 2)
    final = next(n for n in nodes if n["round_index"] == 2 and n["position"] == 1)
    semi1_id = semi1["match"]["match_id"]
    semi2_id = semi2["match"]["match_id"]
    final_id = final["match"]["match_id"]

    # 7. Open tournament (ONGOING) & grant scoped referee
    ongoing_res = client.post(
        f"/api/v1/tournaments/{tid}/status",
        headers=org_headers,
        json={"status": "ONGOING"},
    )
    assert ongoing_res.status_code == 200, ongoing_res.text
    assert ongoing_res.json()["status"] == "ONGOING"

    grant_ref = client.post(
        f"/api/v1/tournaments/{tid}/referees",
        headers=org_headers,
        json={"user_id": users["referee"]},
    )
    assert grant_ref.status_code == 201, grant_ref.text

    # 8. Play semifinals (referee starts & submits results)
    for mid, s1, s2 in [(semi1_id, 2, 0), (semi2_id, 1, 2)]:
        st = client.post(
            f"/api/v1/tournaments/{tid}/matches/{mid}/status",
            headers=ref_headers,
            json={"status": "ONGOING"},
        )
        assert st.status_code == 200, st.text
        res = client.put(
            f"/api/v1/tournaments/{tid}/matches/{mid}/result",
            headers=ref_headers,
            json={"score_team1": s1, "score_team2": s2},
        )
        assert res.status_code == 200, res.text
        assert res.json()["status"] == "COMPLETED"

    # Provisional standings before final
    prov_res = client.get(f"/api/v1/tournaments/{tid}/bracket/standings")
    assert prov_res.status_code == 200, prov_res.text
    assert prov_res.json()["status"] == "PROVISIONAL"

    # 9. Play final (winner of semi1 vs winner of semi2 -> team_ids[0] vs team_ids[3])
    st_final = client.post(
        f"/api/v1/tournaments/{tid}/matches/{final_id}/status",
        headers=ref_headers,
        json={"status": "ONGOING"},
    )
    assert st_final.status_code == 200, st_final.text
    res_final = client.put(
        f"/api/v1/tournaments/{tid}/matches/{final_id}/result",
        headers=ref_headers,
        json={"score_team1": 2, "score_team2": 1},
    )
    assert res_final.status_code == 200, res_final.text
    assert res_final.json()["result"]["winner_id"] == team_ids[0]

    # 10. Complete tournament & verify FINAL standings + DB persistence + audit log
    comp_res = client.post(
        f"/api/v1/tournaments/{tid}/status",
        headers=org_headers,
        json={"status": "COMPLETED"},
    )
    assert comp_res.status_code == 200, comp_res.text
    assert comp_res.json()["status"] == "COMPLETED"

    final_standings = client.get(f"/api/v1/tournaments/{tid}/bracket/standings")
    assert final_standings.status_code == 200, final_standings.text
    standings_body = final_standings.json()
    assert standings_body["status"] == "FINAL"
    ranks = {row["team"]["team_id"]: row["rank"] for row in standings_body["items"]}
    assert ranks == {
        team_ids[0]: 1,
        team_ids[3]: 2,
        team_ids[1]: 3,
        team_ids[2]: 3,
    }

    with session_factory() as db:
        persisted = db.scalars(
            select(TournamentStanding).where(TournamentStanding.tournament_id == tid)
        ).all()
        assert len(persisted) == 4
        audit_actions = set(
            db.scalars(
                select(AuditLog.action).where(AuditLog.tournament_id == tid)
            ).all()
        )
        assert {
            "TOURNAMENT_CREATED",
            "TOURNAMENT_REGISTRATION_APPROVED",
            "TOURNAMENT_ROSTER_LOCKED",
            "BRACKET_CREATED",
            "ROLE_ASSIGNMENT_GRANTED",
            "MATCH_STARTED",
            "MATCH_RESULT_SUBMITTED",
        }.issubset(audit_actions)
