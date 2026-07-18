"""ETAPA 6 — A PROVA.

Endpoint de auditoria que devolve EXATAMENTE o que o servidor/banco enxerga do
usuário autenticado: nada é decifrado. É a matéria-prima do painel lado-a-lado
"visão do servidor × visão do cliente" no frontend.

Escopo: retorna só os dados do PRÓPRIO usuário (via JWT). Mesmo assim já prova o
argumento — o dono da conta não consegue extrair plaintext do lado do servidor,
porque o plaintext simplesmente não existe lá.
"""
from flask import Blueprint, g, jsonify

from ..db import get_db
from ..security import auth_required, b64encode_str, pg_bytea_hex

bp = Blueprint("audit", __name__)


@bp.get("/server-view")
@auth_required
def server_view():
    conn = get_db()
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT email, kdf_salt, kdf_params, auth_hash,
                   protected_symmetric_key, symmetric_key_iv, created_at
            FROM usuarios WHERE id = %s
            """,
            (g.user_id,),
        )
        u = cur.fetchone()

        cur.execute(
            """
            SELECT id, tipo, encrypted_blob, iv, created_at, updated_at
            FROM vault_items
            WHERE user_id = %s
            ORDER BY created_at DESC
            """,
            (g.user_id,),
        )
        items = cur.fetchall()

    (email, kdf_salt, kdf_params, auth_hash, psk, psk_iv, created_at) = u

    user_view = {
        "email": email,
        "kdf_salt": b64encode_str(kdf_salt),
        "kdf_params": kdf_params,
        # PHC string do Argon2id do servidor — one-way, inútil para abrir o cofre.
        "auth_hash": auth_hash,
        "protected_symmetric_key": b64encode_str(psk),
        "protected_symmetric_key_hex": pg_bytea_hex(psk),
        "symmetric_key_iv": b64encode_str(psk_iv),
        "created_at": created_at.isoformat(),
    }

    vault_view = []
    for (item_id, tipo, blob, iv, c_at, u_at) in items:
        raw = bytes(blob)
        vault_view.append(
            {
                "id": item_id,
                "tipo": tipo,
                "encrypted_blob": b64encode_str(raw),
                # Igual ao que `SELECT encrypted_blob FROM vault_items` mostra no psql.
                "encrypted_blob_hex": pg_bytea_hex(raw),
                "byte_length": len(raw),
                "iv": b64encode_str(iv),
                "iv_hex": pg_bytea_hex(iv),
                "created_at": c_at.isoformat(),
                "updated_at": u_at.isoformat(),
            }
        )

    return jsonify(
        note=(
            "Isto é TUDO que o servidor e o banco enxergam. Nenhum campo é "
            "plaintext. auth_hash é Argon2id (one-way); protected_symmetric_key "
            "é AES-GCM e é inútil sem a master password; cada encrypted_blob é "
            "AES-256-GCM. O plaintext só existe no browser, em memória."
        ),
        user=user_view,
        vault_items=vault_view,
    )
