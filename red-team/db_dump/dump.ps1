$ErrorActionPreference = 'Stop'

$usuariosSql = @'
SELECT id, email,
       encode(kdf_salt, 'hex')                AS kdf_salt,
       kdf_params,
       auth_hash,
       encode(protected_symmetric_key, 'hex') AS protected_symmetric_key,
       encode(symmetric_key_iv, 'hex')        AS symmetric_key_iv,
       created_at
  FROM usuarios;
'@

$vaultItemsSql = @'
SELECT id, user_id, tipo,
       encode(encrypted_blob, 'hex') AS encrypted_blob,
       encode(iv, 'hex')             AS iv,
       created_at, updated_at
  FROM vault_items;
'@

Write-Host '=================== usuarios (o que o servidor guarda de VOCÊ) ==================='
docker compose exec -T db psql -U cofre -d cofre -x -c $usuariosSql

Write-Host ''
Write-Host '=================== vault_items (os itens do cofre) ==================='
docker compose exec -T db psql -U cofre -d cofre -x -c $vaultItemsSql

Write-Host ''
Write-Host '== Fim do dump. Nada acima é plaintext: auth_hash é Argon2id (mão única),'
Write-Host '== protected_symmetric_key/encrypted_blob são AES-256-GCM sem a chave. =='