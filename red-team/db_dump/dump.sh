#!/bin/sh
# ============================================================================
# PoC — dump do banco (cenário: atacante obteve LEITURA do PostgreSQL).
#
# ÉTICA/ESCOPO: roda SOMENTE contra o Postgres da própria aplicação, local.
# É a materialização do cenário "invasão de servidor": mostrar que, mesmo com
# acesso total de leitura ao banco, o atacante não extrai nenhum segredo em claro.
#
# Uso (com o docker-compose no ar):
#     sh dump.sh
# Ou apontando para outro Postgres (sem docker):
#     PSQL="psql postgresql://cofre:cofre@localhost:5432/cofre" sh dump.sh
# ============================================================================
set -e

# Por padrão usa o serviço `db` do compose. `-x` = saída expandida (legível).
PSQL="${PSQL:-docker compose exec -T db psql -U cofre -d cofre}"

echo "=================== usuarios (o que o servidor guarda de VOCÊ) ==================="
$PSQL -x -c "SELECT id, email, \
       encode(kdf_salt,'hex')                AS kdf_salt, \
       kdf_params, \
       auth_hash, \
       encode(protected_symmetric_key,'hex') AS protected_symmetric_key, \
       encode(symmetric_key_iv,'hex')        AS symmetric_key_iv, \
       created_at \
  FROM usuarios;"

echo ""
echo "=================== vault_items (os itens do cofre) ==================="
$PSQL -x -c "SELECT id, user_id, tipo, \
       encode(encrypted_blob,'hex') AS encrypted_blob, \
       encode(iv,'hex')             AS iv, \
       created_at, updated_at \
  FROM vault_items;"

echo ""
echo "== Fim do dump. Nada acima é plaintext: auth_hash é Argon2id (mão única),"
echo "== protected_symmetric_key/encrypted_blob são AES-256-GCM sem a chave. =="
