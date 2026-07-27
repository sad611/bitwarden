-- PoC — dump do banco via qualquer cliente SQL (cenário: leitura do PostgreSQL).
-- Escopo: só contra o banco da própria aplicação, local. Demonstração educacional.
--
-- Uso:  psql postgresql://cofre:cofre@localhost:5432/cofre -f dump.sql
--   ou:  docker compose exec -T db psql -U cofre -d cofre -f - < dump.sql
--
-- bytea é mostrado em hex (\x…) — proposital: é a "cara" que o atacante vê.

\echo '=================== usuarios ==================='
SELECT id,
       email,
       encode(kdf_salt, 'hex')                AS kdf_salt,
       kdf_params,
       auth_hash,
       encode(protected_symmetric_key, 'hex') AS protected_symmetric_key,
       encode(symmetric_key_iv, 'hex')        AS symmetric_key_iv,
       created_at
  FROM usuarios;

\echo '=================== vault_items ==================='
SELECT id,
       user_id,
       tipo,
       encode(encrypted_blob, 'hex') AS encrypted_blob,
       encode(iv, 'hex')             AS iv,
       created_at,
       updated_at
  FROM vault_items;
