import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from config.database import get_db
from config.settings import get_settings
from core.security import create_access_token, decode_access_token, hash_password, verify_password
from middleware.auth import get_current_user, oauth2_scheme
from modules.identity.models import RevokedAccessToken, Role, User

NO_STORE = {"Cache-Control": "no-store"}
logger = logging.getLogger("uvicorn.error.auth")
DUMMY_PASSWORD_HASH = hash_password("invalid-account-password-placeholder")


class AuthRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def handle(request: Request):
            try:
                response = await handler(request)
            except RequestValidationError as exc:
                # Pydantic's default error payload can echo credentials under input.
                detail = [{key: error[key] for key in ("loc", "msg", "type")} for error in exc.errors()]
                return JSONResponse({"detail": detail}, status_code=422, headers=NO_STORE)
            except HTTPException as exc:
                exc.headers = {**(exc.headers or {}), **NO_STORE}
                raise
            response.headers.update(NO_STORE)
            return response

        return handle


router = APIRouter(prefix="/api/v1/auth", tags=["Identity"], route_class=AuthRoute)


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    real_name: str = Field(default="", max_length=100)


class LoginRequest(BaseModel):
    username: str = Field(max_length=50)
    password: str = Field(max_length=128)


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    wait = request.app.state.registration_limiter.check(client_ip, get_settings().REGISTER_RATE_LIMIT_PER_MINUTE)
    if wait is not None:
        logger.info("Registration rate limit reached")
        raise HTTPException(status_code=429, detail="Bạn đăng ký quá nhanh, vui lòng thử lại sau",
                            headers={"Retry-After": str(wait)})
    exists = db.scalar(select(User).where((User.username == data.username) | (User.email == data.email)))
    if exists:
        raise HTTPException(status_code=409, detail="Username hoặc email đã tồn tại")
    role = db.scalar(select(Role).where(Role.role_name == "VIEWER"))
    if role is None:
        role = Role(role_name="VIEWER")
        db.add(role)
        db.flush()
    user = User(
        username=data.username,
        email=data.email,
        real_name=data.real_name,
        password_hash=hash_password(data.password),
        role_id=role.role_id,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Username hoặc email đã tồn tại") from None
    logger.info("Registration succeeded for user_id=%s", user.user_id)
    return {"message": "Đăng ký thành công", "user_id": user.user_id}


@router.post("/login")
def login(data: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    wait = request.app.state.login_limiter.check(client_ip, get_settings().LOGIN_RATE_LIMIT_PER_MINUTE)
    if wait is not None:
        logger.info("Login rate limit reached")
        raise HTTPException(status_code=429, detail="Bạn đăng nhập quá nhanh, vui lòng thử lại sau",
                            headers={**NO_STORE, "Retry-After": str(wait)})
    user = db.scalar(select(User).where(User.username == data.username))
    if not verify_password(data.password, user.password_hash if user else DUMMY_PASSWORD_HASH) or user is None:
        logger.info("Login rejected")
        raise HTTPException(status_code=401, detail="Sai tài khoản hoặc mật khẩu", headers=NO_STORE)
    response.headers.update(NO_STORE)
    logger.info("Login succeeded for user_id=%s", user.user_id)
    return {
        "access_token": create_access_token({"sub": str(user.user_id)}),
        "token_type": "bearer",
        "user": {"id": user.user_id, "username": user.username, "role": user.role.role_name},
    }


@router.post("/logout", status_code=204)
def logout(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    payload = decode_access_token(token)
    token_id = payload["jti"]
    if len(token_id) != 36:
        raise HTTPException(status_code=401, detail="Invalid session", headers={"WWW-Authenticate": "Bearer"})
    expires_at = datetime.fromtimestamp(payload["exp"], tz=timezone.utc)
    db.execute(delete(RevokedAccessToken).where(RevokedAccessToken.expires_at <= datetime.now(timezone.utc)))
    if db.get(RevokedAccessToken, token_id) is None:
        try:
            with db.begin_nested():
                db.add(RevokedAccessToken(token_id=token_id, expires_at=expires_at))
        except IntegrityError:
            # A concurrent logout of the same session also revokes it.
            if db.get(RevokedAccessToken, token_id) is None:
                raise
    db.commit()
    logger.info("Access token revoked")
    return Response(status_code=204)


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return {"id": user.user_id, "username": user.username, "email": user.email, "role": user.role.role_name}
