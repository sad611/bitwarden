"""Testes do backend que NÃO exigem Postgres.

Cobrem a fronteira de autorização (endpoints exigem JWT antes de tocar o banco),
o round-trip do JWT e a estabilidade do salt anti-enumeração. O teste ponta-a-
ponta de verdade (cadastro→cofre→auditoria) é feito via docker-compose + o
proof do frontend (ver README).
"""
import pytest

from app import create_app
from app.security import decode_jwt, issue_jwt


@pytest.fixture()
def app():
    # DATABASE_URL inválido de propósito: estes testes nunca devem chegar ao banco.
    return create_app({"DATABASE_URL": "postgresql://invalid:invalid@127.0.0.1:1/none"})


@pytest.fixture()
def client(app):
    return app.test_client()


def test_health(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.get_json()["status"] == "ok"


@pytest.mark.parametrize(
    "method,path",
    [
        ("get", "/api/vault"),
        ("post", "/api/vault"),
        ("get", "/api/audit/server-view"),
        ("get", "/api/auth/me"),
        ("get", "/api/shares/incoming"),
        ("get", "/api/shares/outgoing"),
        ("post", "/api/shares"),
        ("get", "/api/users/alguem@example.com/public-keys"),
    ],
)
def test_protected_endpoints_require_jwt(client, method, path):
    resp = getattr(client, method)(path)
    assert resp.status_code == 401
    assert resp.get_json()["error"] in {"missing_token", "invalid_token"}


def test_protected_endpoint_rejects_garbage_token(client):
    resp = client.get("/api/auth/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert resp.status_code == 401
    assert resp.get_json()["error"] == "invalid_token"


def test_jwt_roundtrip(app):
    with app.app_context():
        token = issue_jwt(42, "alice@example.com")
        payload = decode_jwt(token)
        assert payload["sub"] == "42"
        assert payload["email"] == "alice@example.com"


def test_deterministic_salt_is_stable_and_email_specific(app):
    from app.security import deterministic_salt

    with app.app_context():
        a1 = deterministic_salt("bob@example.com")
        a2 = deterministic_salt("BOB@example.com")  # case-insensitive
        b = deterministic_salt("carol@example.com")
        assert a1 == a2  # estável → não vaza existência de conta
        assert a1 != b  # específico por e-mail


def test_register_rejects_invalid_email(client):
    resp = client.post("/api/auth/register", json={"email": "not-an-email"})
    assert resp.status_code == 400
    assert resp.get_json()["error"] == "invalid_request"


def test_register_rejects_missing_crypto_fields(client):
    # E-mail e kdf_params ok, mas sem auth_hash/blobs → 400 antes de tocar o banco.
    resp = client.post(
        "/api/auth/register",
        json={"email": "eve@example.com", "kdf_params": {"type": "argon2id"}},
    )
    assert resp.status_code == 400
