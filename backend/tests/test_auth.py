import pytest
from types import SimpleNamespace
from unittest.mock import patch

from app.core.rate_limit import reset_in_memory_limits
from app.core.security import hash_password
from app.models.user import User


@pytest.fixture(autouse=True)
def clear_rate_limits():
    reset_in_memory_limits()
    yield
    reset_in_memory_limits()


def _fake_settings(google_client_id: str = "test-google-client-id.apps.googleusercontent.com"):
    return SimpleNamespace(
        GOOGLE_CLIENT_ID=google_client_id,
        REDIS_URL="",
        TRUSTED_PROXY_HEADER="",
    )


def _mock_claims(
    sub: str,
    email: str,
    name: str = "Google User",
    email_verified: bool = True,
    iss: str = "https://accounts.google.com",
):
    return {
        "sub": sub,
        "email": email,
        "name": name,
        "email_verified": email_verified,
        "iss": iss,
    }


def _login_headers(client, email: str, password: str = "TestPass123!") -> dict[str, str]:
    resp = client.post("/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_wrong_password_and_login_rate_limit(client):
    # First 5 failed attempts return 401 with Bangla error
    for i in range(5):
        resp = client.post(
            "/auth/login",
            json={"email": "family@test.org", "password": f"WrongPass{i}!"},
        )
        assert resp.status_code == 401, resp.text
        detail = resp.json()["detail"]
        assert "ইমেইল" in detail or "পাসওয়ার্ড" in detail

    # 6th attempt (even with correct password) is blocked with 429 + Retry-After + Bangla message
    blocked = client.post(
        "/auth/login",
        json={"email": "family@test.org", "password": "TestPass123!"},
    )
    assert blocked.status_code == 429, blocked.text
    assert "Retry-After" in blocked.headers
    assert int(blocked.headers["Retry-After"]) >= 1
    assert "১৫ মিনিট" in blocked.json()["detail"] or "ভুল" in blocked.json()["detail"]


def test_register_rate_limit(client):
    for i in range(3):
        resp = client.post(
            "/auth/register",
            json={
                "email": f"newuser{i}@test.org",
                "password": "Password123!",
                "full_name": f"New User {i}",
                "role": "family",
            },
        )
        assert resp.status_code == 201, resp.text

    blocked = client.post(
        "/auth/register",
        json={
            "email": "newuser3@test.org",
            "password": "Password123!",
            "full_name": "New User 3",
            "role": "family",
        },
    )
    assert blocked.status_code == 429, blocked.text
    assert "Retry-After" in blocked.headers
    assert "ঘণ্টায়" in blocked.json()["detail"]


def test_invalid_google_token_rejected(client):
    with (
        patch("app.services.auth_service.get_settings", return_value=_fake_settings()),
        patch(
            "app.services.auth_service.google_id_token.verify_oauth2_token",
            side_effect=ValueError("bad token"),
        ),
    ):
        resp = client.post("/auth/google", json={"id_token": "invalid.token.here"})
    assert resp.status_code == 401, resp.text
    assert "গুগল" in resp.json()["detail"]


def test_google_unverified_email_and_bad_issuer_rejected(client):
    with (
        patch("app.services.auth_service.get_settings", return_value=_fake_settings()),
        patch(
            "app.services.auth_service.google_id_token.verify_oauth2_token",
            return_value=_mock_claims("sub-unv", "unv@test.org", email_verified=False),
        ),
    ):
        resp = client.post("/auth/google", json={"id_token": "valid-sig-unverified"})
    assert resp.status_code == 401, resp.text

    with (
        patch("app.services.auth_service.get_settings", return_value=_fake_settings()),
        patch(
            "app.services.auth_service.google_id_token.verify_oauth2_token",
            return_value=_mock_claims("sub-iss", "iss@test.org", iss="https://evil.example"),
        ),
    ):
        resp = client.post("/auth/google", json={"id_token": "valid-sig-bad-iss"})
    assert resp.status_code == 401, resp.text


def test_google_admin_blocked(client):
    with (
        patch("app.services.auth_service.get_settings", return_value=_fake_settings()),
        patch(
            "app.services.auth_service.google_id_token.verify_oauth2_token",
            return_value=_mock_claims("sub-admin", "admin@test.org", name="Admin"),
        ),
    ):
        resp = client.post("/auth/google", json={"id_token": "admin-google-token"})
    assert resp.status_code == 403, resp.text
    assert "অ্যাডমিন" in resp.json()["detail"]


def test_google_new_user_role_flow(client):
    claims = _mock_claims("sub-new-google-1", "google.new@test.org", name="Google New User")
    with (
        patch("app.services.auth_service.get_settings", return_value=_fake_settings()),
        patch(
            "app.services.auth_service.google_id_token.verify_oauth2_token",
            return_value=claims,
        ),
    ):
        # Step 1: no role yet -> needs_role
        r1 = client.post("/auth/google", json={"id_token": "new-google-tok"})
        assert r1.status_code == 200, r1.text
        assert r1.json()["status"] == "needs_role"
        assert r1.json()["access_token"] is None

        # Step 2: choose role=family -> creates pending user and returns JWT
        r2 = client.post("/auth/google", json={"id_token": "new-google-tok", "role": "family"})
        assert r2.status_code == 200, r2.text
        body2 = r2.json()
        assert body2["status"] == "authenticated"
        assert body2["access_token"]
        assert body2["user"]["role"] == "family"
        assert body2["user"]["status"] == "pending"

        # Step 3: subsequent login matches by sub directly
        r3 = client.post("/auth/google", json={"id_token": "new-google-tok"})
        assert r3.status_code == 200, r3.text
        assert r3.json()["status"] == "authenticated"
        assert r3.json()["user"]["email"] == "google.new@test.org"


def test_google_existing_password_account_requires_password_to_link(client, db_session):
    email = "linkme@test.org"
    user = User(
        email=email,
        password_hash=hash_password("LinkSecret123!"),
        full_name="Link Me",
        role="supporter",
        status="verified",
        is_demo=False,
    )
    db_session.add(user)
    db_session.commit()

    claims = _mock_claims("sub-link-123", email, name="Link Me Google")
    with (
        patch("app.services.auth_service.get_settings", return_value=_fake_settings()),
        patch(
            "app.services.auth_service.google_id_token.verify_oauth2_token",
            return_value=claims,
        ),
    ):
        # No password -> needs_password
        r1 = client.post("/auth/google", json={"id_token": "link-token-12345"})
        assert r1.status_code == 200, r1.text
        assert r1.json()["status"] == "needs_password"

        # Wrong password -> 401
        r2 = client.post("/auth/google", json={"id_token": "link-token-12345", "password": "WrongPassword!"})
        assert r2.status_code == 401, r2.text

        # Correct password -> links google_sub and authenticates
        r3 = client.post("/auth/google", json={"id_token": "link-token-12345", "password": "LinkSecret123!"})
        assert r3.status_code == 200, r3.text
        assert r3.json()["status"] == "authenticated"
        assert r3.json()["access_token"]

        # Next Google login succeeds by sub without password
        r4 = client.post("/auth/google", json={"id_token": "link-token-12345"})
        assert r4.status_code == 200, r4.text
        assert r4.json()["status"] == "authenticated"
        assert r4.json()["user"]["email"] == email


def test_google_rate_limit(client):
    with (
        patch("app.services.auth_service.get_settings", return_value=_fake_settings()),
        patch(
            "app.services.auth_service.google_id_token.verify_oauth2_token",
            side_effect=ValueError("invalid"),
        ),
    ):
        for _ in range(10):
            resp = client.post("/auth/google", json={"id_token": "bad-google-token-123"})
            assert resp.status_code == 401

        blocked = client.post("/auth/google", json={"id_token": "bad-google-token-123"})
        assert blocked.status_code == 429, blocked.text
        assert "Retry-After" in blocked.headers
        assert "গুগল" in blocked.json()["detail"]


def test_demo_login_rate_limit(client):
    for _ in range(30):
        resp = client.post("/auth/demo-login", json={"role": "family"})
        assert resp.status_code == 200, resp.text

    blocked = client.post("/auth/demo-login", json={"role": "family"})
    assert blocked.status_code == 429, blocked.text
    assert "Retry-After" in blocked.headers
    assert "ডেমো" in blocked.json()["detail"]


def test_auth_me_logout_and_role_access(client):
    # Unauthenticated /auth/me -> 401
    assert client.get("/auth/me").status_code == 401

    # Logout endpoint returns ok
    logout_resp = client.post("/auth/logout")
    assert logout_resp.status_code == 200
    assert logout_resp.json() == {"ok": True}

    family_headers = _login_headers(client, "family@test.org")
    supporter_headers = _login_headers(client, "supporter@test.org")
    admin_headers = _login_headers(client, "admin@test.org")

    # /auth/me works for valid token
    me = client.get("/auth/me", headers=family_headers)
    assert me.status_code == 200
    assert me.json()["email"] == "family@test.org"

    # Admin endpoint enforces role access
    assert client.get("/admin/users", headers=family_headers).status_code == 403
    assert client.get("/admin/users", headers=supporter_headers).status_code == 403
    assert client.get("/admin/users", headers=admin_headers).status_code == 200
