import pytest
from fastapi.testclient import TestClient

from config.database import get_db
from config.settings import get_settings
from core.rate_limit import RateLimiter
from main import create_app


@pytest.fixture
def client(base_session_factory, monkeypatch):
    monkeypatch.setattr(get_settings(), "CORS_ORIGINS", ["https://client.example"])
    app = create_app()

    def override_db():
        db = base_session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    with TestClient(app) as test_client:
        yield test_client


pytestmark = pytest.mark.postgres


def test_register_login_and_get_current_user(client):
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "username": "smoke-user",
            "email": "smoke-user@example.com",
            "password": "Smoke-test-password-1",
            "real_name": "Smoke User",
        },
    )
    assert registration.status_code == 201
    assert registration.json()["user_id"] > 0

    duplicate = client.post(
        "/api/v1/auth/register",
        json={
            "username": "smoke-user",
            "email": "another@example.com",
            "password": "Smoke-test-password-1",
        },
    )
    assert duplicate.status_code == 409

    login = client.post(
        "/api/v1/auth/login",
        json={"username": "smoke-user", "password": "Smoke-test-password-1"},
    )
    assert login.status_code == 200
    assert login.headers["cache-control"] == "no-store"
    token = login.json()["access_token"]
    assert login.json()["token_type"] == "bearer"
    assert login.json()["user"]["role"] == "VIEWER"

    current_user = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"}
    )
    assert current_user.status_code == 200
    assert current_user.json() == {
        "id": registration.json()["user_id"],
        "username": "smoke-user",
        "email": "smoke-user@example.com",
        "role": "VIEWER",
    }

    invalid_login = client.post(
        "/api/v1/auth/login",
        json={"username": "smoke-user", "password": "incorrect-password"},
    )
    assert invalid_login.status_code == 401
    assert client.get("/api/v1/auth/me").status_code == 401


def test_registration_rejects_invalid_payload(client):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "username": "ab",
            "email": "not-an-email",
            "password": "short",
        },
    )
    assert response.status_code == 422


def test_login_rate_limit_closes_and_reopens_the_window(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "LOGIN_RATE_LIMIT_PER_MINUTE", 2)
    now = [0.0]
    client.app.state.login_limiter = RateLimiter(clock=lambda: now[0])
    data = {"username": "fixture-user", "password": "fixture-password"}
    origin = "https://client.example"
    for _ in range(2):
        response = client.post("/api/v1/auth/login", json=data)
        assert response.status_code == 401
        assert response.headers["cache-control"] == "no-store"

    response = client.post("/api/v1/auth/login", json=data, headers={"Origin": origin})
    assert response.status_code == 429
    assert int(response.headers["retry-after"]) > 0
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "retry-after" in response.headers["access-control-expose-headers"].lower()

    now[0] += 60
    assert client.post("/api/v1/auth/login", json=data).status_code == 401


def test_security_headers_on_health_docs_and_errors(client):
    for path, code in (("/health", 200), ("/docs", 200), ("/api/v1/auth/me", 401), ("/not-found", 404)):
        response = client.get(path)
        assert response.status_code == code
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["x-frame-options"] == "DENY"
        assert response.headers["content-security-policy"] == "frame-ancestors 'none'"
        assert response.headers["referrer-policy"] == "strict-origin-when-cross-origin"


def test_production_disables_openapi_docs(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "PRODUCTION", True)
    monkeypatch.setattr(settings, "JWT_SECRET", "a" * 32)
    monkeypatch.setattr(settings, "CORS_ORIGINS", ["https://client.example"])

    with TestClient(create_app()) as prod_client:
        for path in ("/docs", "/redoc", "/openapi.json"):
            assert prod_client.get(path).status_code == 404
