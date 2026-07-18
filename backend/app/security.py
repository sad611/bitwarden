"""Primitivas de segurança do SERVIDOR.

Regra: o servidor nunca vê a master password, a master key nem a symmetric key
em claro. Aqui só tratamos do `auth_hash` que o cliente envia (guardado sob o
Argon2id do servidor), da emissão/validação de JWT, e de detalhes anti-timing.
"""
import base64
import binascii
import datetime as dt
import functools
import hashlib
import hmac

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error, VerifyMismatchError
from flask import current_app, g, jsonify, request


# ---------------------------------------------------------------- Argon2 (auth)
def get_hasher() -> PasswordHasher:
    cfg = current_app.config
    return PasswordHasher(
        time_cost=cfg["ARGON2_TIME_COST"],
        memory_cost=cfg["ARGON2_MEMORY_COST"],
        parallelism=cfg["ARGON2_PARALLELISM"],
    )


# Hash "isca" com parâmetros fixos para normalizar o tempo de verificação quando
# a conta não existe (evita distinguir "senha errada" de "conta inexistente").
_DUMMY_HASH = (
    "$argon2id$v=19$m=65536,t=3,p=4$"
    "c29tZS1maXhlZC1zYWx0LXZhbA$"
    "5r2eV1m0m4a0Xg8m8n8b1n2m3n4o5p6q7r8s9t0u1v2"
)


def verify_auth_hash(stored: str, provided_b64: str) -> bool:
    """Comparação em tempo (aproximadamente) constante via Argon2id."""
    ph = get_hasher()
    try:
        ph.verify(stored, provided_b64)
        return True
    except VerifyMismatchError:
        return False
    except Argon2Error:
        return False


def dummy_verify(provided_b64: str) -> None:
    """Queima ~o mesmo tempo de um verify real, para contas inexistentes."""
    try:
        get_hasher().verify(_DUMMY_HASH, provided_b64 or "")
    except Argon2Error:
        pass


# ------------------------------------------------------------------------- JWT
def issue_jwt(user_id: int, email: str) -> str:
    cfg = current_app.config
    now = dt.datetime.now(dt.timezone.utc)
    payload = {
        "sub": str(user_id),
        "email": email,
        "iat": now,
        "exp": now + dt.timedelta(minutes=cfg["JWT_EXP_MINUTES"]),
    }
    return jwt.encode(payload, cfg["JWT_SECRET"], algorithm=cfg["JWT_ALG"])


def decode_jwt(token: str) -> dict:
    cfg = current_app.config
    return jwt.decode(token, cfg["JWT_SECRET"], algorithms=[cfg["JWT_ALG"]])


def auth_required(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return (
                jsonify(error="missing_token", message="Sessão ausente. Faça login."),
                401,
            )
        token = header[len("Bearer ") :].strip()
        try:
            payload = decode_jwt(token)
        except jwt.PyJWTError:
            return (
                jsonify(error="invalid_token", message="Sessão inválida ou expirada."),
                401,
            )
        g.user_id = int(payload["sub"])
        g.user_email = payload.get("email")
        return fn(*args, **kwargs)

    return wrapper


# --------------------------------------------------------------- anti-enumeração
def deterministic_salt(email: str) -> str:
    """Salt falso porém estável para prelogin de conta inexistente.

    Determinístico por e-mail (via HMAC de um segredo do servidor) para que a
    resposta do prelogin seja idêntica a cada chamada — um atacante não consegue
    distinguir "conta existe" de "conta não existe" pela variação do salt.
    """
    secret = current_app.config["ENUM_SALT_SECRET"].encode()
    mac = hmac.new(secret, b"prelogin-salt:" + email.lower().encode(), hashlib.sha256)
    return base64.b64encode(mac.digest()[:16]).decode()


# ----------------------------------------------------------------- base64 utils
class Base64Error(ValueError):
    pass


def b64decode_strict(value: str, field: str) -> bytes:
    if not isinstance(value, str) or not value:
        raise Base64Error(f"Campo '{field}' ausente ou vazio.")
    try:
        return base64.b64decode(value, validate=True)
    except (binascii.Error, ValueError):
        raise Base64Error(f"Campo '{field}' não é base64 válido.")


def b64encode_str(raw: bytes) -> str:
    return base64.b64encode(bytes(raw)).decode()


def pg_bytea_hex(raw: bytes) -> str:
    """Representação hex igual à que o psql mostra para bytea: \\x...."""
    return "\\x" + bytes(raw).hex()
