"""Compartilhamento assimétrico. O servidor só faz RELAY de blobs.

Nunca vê o item em claro nem a itemKey: recebe o item cifrado, a itemKey já
embrulhada com a chave pública do destinatário, e a assinatura do remetente.
Não consegue abrir (não tem a privada do destinatário) nem forjar (não tem a
chave de assinatura do remetente). Ver THREAT_MODEL.md.
"""
from flask import Blueprint, g, jsonify, request

from ..db import get_db
from ..security import Base64Error, auth_required, b64decode_strict, b64encode_str

bp = Blueprint("shares", __name__)


@bp.get("/users/<email>/public-keys")
@auth_required
def public_keys(email: str):
    email = (email or "").strip().lower()
    conn = get_db()
    with conn.cursor() as cur:
        cur.execute(
            "SELECT public_enc_key, public_sig_key FROM usuarios WHERE email = %s",
            (email,),
        )
        row = cur.fetchone()
    if row is None:
        return jsonify(error="not_found", message="Usuário não encontrado."), 404
    pub_enc, pub_sig = row
    return jsonify(
        email=email,
        public_enc_key=b64encode_str(pub_enc),
        public_sig_key=b64encode_str(pub_sig),
    )


@bp.post("/shares")
@auth_required
def create_share():
    data = request.get_json(silent=True) or {}
    to_email = (data.get("to_email") or "").strip().lower()
    if not to_email:
        return jsonify(error="invalid_request", message="Destinatário ausente."), 400

    try:
        blob = b64decode_strict(data.get("encrypted_blob"), "encrypted_blob")
        iv = b64decode_strict(data.get("iv"), "iv")
        wrapped_key = b64decode_strict(data.get("wrapped_key"), "wrapped_key")
        signature = b64decode_strict(data.get("signature"), "signature")
    except Base64Error as e:
        return jsonify(error="invalid_request", message=str(e)), 400

    conn = get_db()
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM usuarios WHERE email = %s", (to_email,))
        recipient = cur.fetchone()
        if recipient is None:
            return (
                jsonify(error="recipient_not_found", message="Destinatário não encontrado."),
                404,
            )
        cur.execute(
            """
            INSERT INTO shared_items
                (from_user_id, to_user_id, encrypted_blob, iv, wrapped_key, signature)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (g.user_id, recipient[0], blob, iv, wrapped_key, signature),
        )
        share_id = cur.fetchone()[0]
    conn.commit()
    return jsonify(id=share_id), 201


@bp.get("/shares/incoming")
@auth_required
def incoming():
    conn = get_db()
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT s.id, u.email, u.public_sig_key, u.public_enc_key, s.encrypted_blob,
                   s.iv, s.wrapped_key, s.signature, s.status, s.created_at
            FROM shared_items s
            JOIN usuarios u ON u.id = s.from_user_id
            WHERE s.to_user_id = %s AND s.status = 'pending'
            ORDER BY s.created_at DESC
            """,
            (g.user_id,),
        )
        rows = cur.fetchall()
    shares = [
        {
            "id": r[0],
            "from_email": r[1],
            "from_public_sig_key": b64encode_str(r[2]),
            "from_public_enc_key": b64encode_str(r[3]),
            "encrypted_blob": b64encode_str(r[4]),
            "iv": b64encode_str(r[5]),
            "wrapped_key": b64encode_str(r[6]),
            "signature": b64encode_str(r[7]),
            "status": r[8],
            "created_at": r[9].isoformat(),
        }
        for r in rows
    ]
    return jsonify(shares=shares)


@bp.get("/shares/outgoing")
@auth_required
def outgoing():
    conn = get_db()
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT s.id, u.email, s.status, s.created_at
            FROM shared_items s
            JOIN usuarios u ON u.id = s.to_user_id
            WHERE s.from_user_id = %s
            ORDER BY s.created_at DESC
            """,
            (g.user_id,),
        )
        rows = cur.fetchall()
    shares = [
        {"id": r[0], "to_email": r[1], "status": r[2], "created_at": r[3].isoformat()}
        for r in rows
    ]
    return jsonify(shares=shares)


def _set_status(share_id: int, status: str):
    conn = get_db()
    with conn.cursor() as cur:
        # só o DESTINATÁRIO pode aceitar/recusar, e só se ainda estiver pendente.
        cur.execute(
            """
            UPDATE shared_items SET status = %s
            WHERE id = %s AND to_user_id = %s AND status = 'pending'
            """,
            (status, share_id, g.user_id),
        )
        updated = cur.rowcount
    conn.commit()
    if updated == 0:
        return jsonify(error="not_found", message="Compartilhamento não encontrado."), 404
    return jsonify(id=share_id, status=status)


@bp.post("/shares/<int:share_id>/accept")
@auth_required
def accept(share_id: int):
    return _set_status(share_id, "accepted")


@bp.post("/shares/<int:share_id>/reject")
@auth_required
def reject(share_id: int):
    return _set_status(share_id, "rejected")
