"""Cofre: criar e listar itens. O servidor só guarda/serve blobs já cifrados.

O `encrypted_blob` é AES-256-GCM produzido no cliente. O servidor não tem a
symmetric key e portanto não consegue decifrar nada aqui.
"""
from flask import Blueprint, g, jsonify, request

from ..db import get_db
from ..security import Base64Error, auth_required, b64decode_strict, b64encode_str

bp = Blueprint("vault", __name__)

ALLOWED_TIPOS = {"login", "nota", "cartao", "outro"}


def _item_json(row) -> dict:
    item_id, tipo, blob, iv, created_at, updated_at = row
    return {
        "id": item_id,
        "tipo": tipo,
        "encrypted_blob": b64encode_str(blob),
        "iv": b64encode_str(iv),
        "created_at": created_at.isoformat(),
        "updated_at": updated_at.isoformat(),
    }


@bp.post("/vault")
@auth_required
def create_item():
    data = request.get_json(silent=True) or {}
    tipo = (data.get("tipo") or "login").strip().lower()
    if tipo not in ALLOWED_TIPOS:
        return jsonify(error="invalid_request", message="Tipo de item inválido."), 400

    try:
        blob = b64decode_strict(data.get("encrypted_blob"), "encrypted_blob")
        iv = b64decode_strict(data.get("iv"), "iv")
    except Base64Error as e:
        return jsonify(error="invalid_request", message=str(e)), 400

    if len(iv) != 12:
        return jsonify(error="invalid_request", message="IV deve ter 12 bytes."), 400

    conn = get_db()
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO vault_items (user_id, tipo, encrypted_blob, iv)
            VALUES (%s, %s, %s, %s)
            RETURNING id, tipo, encrypted_blob, iv, created_at, updated_at
            """,
            (g.user_id, tipo, blob, iv),
        )
        row = cur.fetchone()
    conn.commit()
    return jsonify(item=_item_json(row)), 201


@bp.get("/vault")
@auth_required
def list_items():
    conn = get_db()
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, tipo, encrypted_blob, iv, created_at, updated_at
            FROM vault_items
            WHERE user_id = %s
            ORDER BY created_at DESC
            """,
            (g.user_id,),
        )
        rows = cur.fetchall()
    return jsonify(items=[_item_json(r) for r in rows])
