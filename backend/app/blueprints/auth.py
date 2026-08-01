"""Cadastro e login zero-knowledge.

O servidor é deliberadamente "burro": recebe só o payload zero-knowledge, guarda
o auth_hash sob seu próprio Argon2id, emite JWT e devolve o material cifrado para
o cliente destravar LOCALMENTE. Nunca decifra nada.
"""
import re

from flask import Blueprint, current_app, g, jsonify, request
from psycopg.errors import UniqueViolation
from psycopg.types.json import Json

from ..db import get_db
from ..security import (
    Base64Error,
    auth_required,
    b64decode_strict,
    b64encode_str,
    deterministic_salt,
    dummy_verify,
    get_hasher,
    issue_jwt,
    verify_auth_hash,
)

bp = Blueprint("auth", __name__)

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

# Campos que o cliente PODE enviar no cadastro. Qualquer coisa fora disto é
# ignorada — e nenhum deles é plaintext ou master key (ver CRYPTO.md).
REGISTER_FIELDS = (
    "email",
    "kdf_salt",
    "kdf_params",
    "auth_hash",
    "protected_symmetric_key",
    "symmetric_key_iv",
    "public_enc_key",
    "public_sig_key",
    "protected_private_bundle",
    "private_bundle_iv",
)


def _bad(message: str, code: int = 400, error: str = "invalid_request"):
    return jsonify(error=error, message=message), code


@bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()

    if not _EMAIL_RE.match(email):
        return _bad("Informe um e-mail válido.")

    kdf_params = data.get("kdf_params")
    if not isinstance(kdf_params, dict) or kdf_params.get("type") != "argon2id":
        return _bad("Parâmetros de KDF ausentes ou inválidos.")

    auth_hash_client = data.get("auth_hash")
    if not isinstance(auth_hash_client, str) or not auth_hash_client:
        return _bad("Campo 'auth_hash' ausente.")

    try:
        salt = b64decode_strict(data.get("kdf_salt"), "kdf_salt")
        psk = b64decode_strict(
            data.get("protected_symmetric_key"), "protected_symmetric_key"
        )
        psk_iv = b64decode_strict(data.get("symmetric_key_iv"), "symmetric_key_iv")
        pub_enc = b64decode_strict(data.get("public_enc_key"), "public_enc_key")
        pub_sig = b64decode_strict(data.get("public_sig_key"), "public_sig_key")
        ppb = b64decode_strict(
            data.get("protected_private_bundle"), "protected_private_bundle"
        )
        ppb_iv = b64decode_strict(data.get("private_bundle_iv"), "private_bundle_iv")
    except Base64Error as e:
        return _bad(str(e))

    # O servidor guarda Argon2id(auth_hash_do_cliente), nunca o valor cru.
    stored = get_hasher().hash(auth_hash_client)

    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO usuarios
                    (email, kdf_salt, kdf_params, auth_hash,
                     protected_symmetric_key, symmetric_key_iv,
                     public_enc_key, public_sig_key,
                     protected_private_bundle, private_bundle_iv)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id, created_at
                """,
                (
                    email, salt, Json(kdf_params), stored, psk, psk_iv,
                    pub_enc, pub_sig, ppb, ppb_iv,
                ),
            )
            row = cur.fetchone()
        conn.commit()
    except UniqueViolation:
        conn.rollback()
        return _bad("Já existe uma conta com este e-mail.", 409, "email_taken")

    user_id, created_at = row
    token = issue_jwt(user_id, email)
    return (
        jsonify(
            token=token,
            user={"id": user_id, "email": email, "created_at": created_at.isoformat()},
        ),
        201,
    )


@bp.post("/prelogin")
def prelogin():
    """Devolve kdf_salt + kdf_params para o cliente derivar a master key.

    Salt e params não são segredo. Para conta inexistente devolvemos um salt
    determinístico falso e os params padrão — resposta indistinguível de uma
    conta real (anti-enumeração).
    """
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    if not email:
        return _bad("Informe o e-mail.")

    conn = get_db()
    with conn.cursor() as cur:
        cur.execute("SELECT kdf_salt, kdf_params FROM usuarios WHERE email = %s", (email,))
        row = cur.fetchone()

    if row is not None:
        salt, kdf_params = row
        return jsonify(kdf_salt=b64encode_str(salt), kdf_params=kdf_params)

    return jsonify(
        kdf_salt=deterministic_salt(email),
        kdf_params=current_app.config["DEFAULT_KDF_PARAMS"],
    )


@bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    auth_hash_client = data.get("auth_hash")

    if not email or not isinstance(auth_hash_client, str) or not auth_hash_client:
        return _bad("E-mail e auth_hash são obrigatórios.")

    conn = get_db()
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, auth_hash, protected_symmetric_key, symmetric_key_iv,
                   kdf_salt, kdf_params, protected_private_bundle, private_bundle_iv
            FROM usuarios WHERE email = %s
            """,
            (email,),
        )
        row = cur.fetchone()

    generic_401 = (
        jsonify(
            error="invalid_credentials",
            message="E-mail ou senha mestra incorretos.",
        ),
        401,
    )

    if row is None:
        dummy_verify(auth_hash_client)  # normaliza timing
        return generic_401

    user_id, stored, psk, psk_iv, salt, kdf_params, ppb, ppb_iv = row

    if not verify_auth_hash(stored, auth_hash_client):
        return generic_401

    # Rehash oportunístico se os parâmetros do servidor mudaram.
    ph = get_hasher()
    if ph.check_needs_rehash(stored):
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE usuarios SET auth_hash = %s WHERE id = %s",
                (ph.hash(auth_hash_client), user_id),
            )
        conn.commit()

    token = issue_jwt(user_id, email)
    return jsonify(
        token=token,
        protected_symmetric_key=b64encode_str(psk),
        symmetric_key_iv=b64encode_str(psk_iv),
        protected_private_bundle=b64encode_str(ppb),
        private_bundle_iv=b64encode_str(ppb_iv),
        kdf_salt=b64encode_str(salt),
        kdf_params=kdf_params,
    )


@bp.get("/me")
@auth_required
def me():
    return jsonify(user_id=g.user_id, email=g.user_email)
