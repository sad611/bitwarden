"""Configuração via ambiente. Nada de segredo hardcoded fora de defaults de dev."""
import os


def _int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except (TypeError, ValueError):
        return default


class Config:
    # Conexão com o Postgres. Em docker-compose vem do serviço `db`.
    DATABASE_URL = os.environ.get(
        "DATABASE_URL", "postgresql://cofre:cofre@localhost:5432/cofre"
    )

    # Segredo de assinatura do JWT. TROQUE em qualquer ambiente que não seja dev.
    JWT_SECRET = os.environ.get("JWT_SECRET", "dev-insecure-change-me")
    JWT_ALG = "HS256"
    JWT_EXP_MINUTES = _int("JWT_EXP_MINUTES", 60)

    # Origens permitidas para CORS (frontend em dev/prod).
    CORS_ORIGINS = os.environ.get(
        "CORS_ORIGINS", "http://localhost:4200,http://localhost:8080"
    )

    # Parâmetros do Argon2id do SERVIDOR — usados só para guardar/verificar o auth_hash
    # que o cliente envia. (A derivação cara da master key acontece no BROWSER.)
    ARGON2_TIME_COST = _int("ARGON2_TIME_COST", 3)
    ARGON2_MEMORY_COST = _int("ARGON2_MEMORY_COST", 65536)  # KiB = 64 MiB
    ARGON2_PARALLELISM = _int("ARGON2_PARALLELISM", 4)

    # Segredo para gerar um salt determinístico e falso no prelogin de contas
    # inexistentes (anti-enumeração). Deriva do JWT_SECRET por padrão.
    ENUM_SALT_SECRET = os.environ.get("ENUM_SALT_SECRET") or os.environ.get(
        "JWT_SECRET", "dev-insecure-change-me"
    )

    # Parâmetros de KDF que o cliente deve usar por padrão (contas novas ou
    # prelogin de contas inexistentes). Documentados em CRYPTO.md.
    DEFAULT_KDF_PARAMS = {
        "type": "argon2id",
        "m": 65536,
        "t": 3,
        "p": 4,
        "version": 19,
        "hashLen": 32,
    }
