"""Acesso ao Postgres. Uma conexão por request (Flask `g`).

O schema é aplicado pelo próprio Postgres via /docker-entrypoint-initdb.d na
primeira subida (ver docker-compose.yml e db/schema.sql). Aqui só conectamos.
"""
import time

import psycopg
from flask import current_app, g


def get_db() -> psycopg.Connection:
    if "db" not in g:
        g.db = psycopg.connect(current_app.config["DATABASE_URL"], autocommit=False)
    return g.db


def close_db(exc=None) -> None:
    db = g.pop("db", None)
    if db is None:
        return
    try:
        if exc is not None:
            db.rollback()
    finally:
        # Fechar uma conexão com transação aberta faz rollback do que não foi
        # committed — os endpoints de escrita chamam commit() explicitamente.
        db.close()


def wait_for_db(url: str, retries: int = 40, delay: float = 1.5) -> None:
    """Espera o Postgres aceitar conexões (usado no entrypoint do container)."""
    last = None
    for attempt in range(1, retries + 1):
        try:
            with psycopg.connect(url, connect_timeout=3) as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT 1")
            print(f"[db] pronto (tentativa {attempt}).", flush=True)
            return
        except Exception as e:  # noqa: BLE001 - queremos qualquer falha de conexão
            last = e
            print(f"[db] indisponível (tentativa {attempt}/{retries}): {e}", flush=True)
            time.sleep(delay)
    raise RuntimeError(f"Postgres não respondeu: {last}")


def init_app(app) -> None:
    app.teardown_appcontext(close_db)
