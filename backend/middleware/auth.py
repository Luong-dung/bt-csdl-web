from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, object_session

from config.database import get_db
from core.security import decode_access_token
from modules.identity.models import Permission, RevokedAccessToken, Role, RoleAssignment, User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/v1/auth/login")
optional_oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/v1/auth/login", auto_error=False)


def get_current_user(
    token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)
) -> User:
    payload = decode_access_token(token)
    user_id = payload.get("sub")
    if (
        not isinstance(user_id, str) or not user_id.isascii()
        or not user_id.isdecimal() or len(user_id) > 10
        or not 0 < int(user_id) <= 2147483647
    ):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token không hợp lệ", headers={"WWW-Authenticate": "Bearer"})
    token_id = payload["jti"]
    if len(token_id) != 36 or db.get(RevokedAccessToken, token_id) is not None:
        raise HTTPException(status_code=401, detail="Session expired", headers={"WWW-Authenticate": "Bearer"})
    user = db.get(User, int(user_id))
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Tài khoản không tồn tại", headers={"WWW-Authenticate": "Bearer"})
    return user


def get_optional_user(
    token: str | None = Depends(optional_oauth2_scheme), db: Session = Depends(get_db)
) -> User | None:
    """Anonymous callers get None; a token that is sent must still be valid."""
    return None if token is None else get_current_user(token, db)


def active_assignments(user: User):
    return select(RoleAssignment).where(
        RoleAssignment.user_id == user.user_id, RoleAssignment.revoked_at.is_(None)
    )


def has_scoped_role(user: User, role_name: str, scope_type: str, scope_id: int) -> bool:
    db = object_session(user)
    query = active_assignments(user).join(Role).where(
        Role.role_name == role_name,
        RoleAssignment.scope_type == scope_type,
        RoleAssignment.scope_id == scope_id,
    )
    return bool(db.scalar(select(query.exists())))


def has_role(user: User, *role_names: str, scope_type: str = "GLOBAL", scope_id: int | None = None) -> bool:
    """Global roles apply everywhere; scoped assignments match only their resource."""
    if user.role and user.role.role_name in role_names:
        return True
    scope = and_(RoleAssignment.scope_type == "GLOBAL", RoleAssignment.scope_id.is_(None))
    if scope_type != "GLOBAL" and scope_id is not None:
        scope = or_(scope, and_(RoleAssignment.scope_type == scope_type, RoleAssignment.scope_id == scope_id))
    query = active_assignments(user).join(Role).where(Role.role_name.in_(role_names), scope)
    return bool(object_session(user).scalar(select(query.exists())))


def has_permission(user: User, permission_name: str) -> bool:
    """Check the primary role and active global assignments."""
    if user.role and any(p.permission_name == permission_name for p in user.role.permissions):
        return True
    query = active_assignments(user).join(Role).join(Role.permissions).where(
        RoleAssignment.scope_type == "GLOBAL", RoleAssignment.scope_id.is_(None),
        Permission.permission_name == permission_name,
    )
    return bool(object_session(user).scalar(select(query.exists())))


def require_permission(permission_name: str):
    def checker(user: User = Depends(get_current_user)) -> User:
        if not has_permission(user, permission_name):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Bạn không có quyền thực hiện thao tác này")
        return user

    return checker


def require_role(*role_names: str):
    def checker(user: User = Depends(get_current_user)) -> User:
        if not has_role(user, *role_names):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Bạn không có quyền thực hiện thao tác này")
        return user

    return checker


def managed_teams_query(user: User):
    """One policy for team writes, capability reads and the managed-team picker."""
    from modules.teams.models import Team, TeamMembership

    if has_role(user, "ADMIN"):
        return select(Team)
    membership = select(TeamMembership.membership_id).where(
        TeamMembership.team_id == Team.team_id,
        TeamMembership.user_id == user.user_id,
        TeamMembership.role_in_team == "MANAGER",
        TeamMembership.status == "ACTIVE",
        TeamMembership.left_date.is_(None),
    ).exists()
    assigned = active_assignments(user).join(Role).where(Role.role_name == 'TEAM_MANAGER')
    return select(Team).where(or_(
        membership,
        Team.team_id.in_(assigned.with_only_columns(RoleAssignment.scope_id).where(RoleAssignment.scope_type == 'TEAM')),
        Team.organization_id.in_(assigned.with_only_columns(RoleAssignment.scope_id).where(
            RoleAssignment.scope_type == 'ORGANIZATION')),
    ))


def can_manage_team(db: Session, team_id: int, user: User) -> bool:
    from modules.teams.models import Team

    # Existence remains the caller's responsibility, as in the original checker.
    if has_role(user, 'ADMIN'):
        return True
    return db.scalar(managed_teams_query(user).where(Team.team_id == team_id)) is not None


def managed_organization_ids(user: User) -> set[int]:
    """Organizations the user manages through an active TEAM_MANAGER assignment (not ADMIN)."""
    query = active_assignments(user).join(Role).with_only_columns(RoleAssignment.scope_id).where(
        Role.role_name == 'TEAM_MANAGER', RoleAssignment.scope_type == 'ORGANIZATION',
        RoleAssignment.scope_id.is_not(None),
    )
    return set(object_session(user).scalars(query))


def can_manage_organization(organization_id: int, user: User) -> bool:
    return has_role(user, 'ADMIN') or organization_id in managed_organization_ids(user)


def can_manage_tournament(tournament, user: User) -> bool:
    """ADMIN, the ORGANIZER who created the tournament, or ORGANIZER assigned to it.

    Tournaments without a recorded creator are ADMIN-only.
    """
    if has_role(user, "ADMIN"):
        return True
    if tournament.created_by is None:
        return False
    if tournament.created_by == user.user_id and has_role(user, "ORGANIZER"):
        return True
    return has_scoped_role(user, "ORGANIZER", "TOURNAMENT", tournament.tournament_id)


def ensure_team_manager(db: Session, team_id: int, user: User) -> None:
    if not can_manage_team(db, team_id, user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Bạn không có quyền quản lý đội này")
