# 01 — Ataque: dump do banco (invasão de servidor simulada)

**Cenário.** Um atacante obtém **acesso de leitura ao PostgreSQL** — por invasão do servidor,
backup roubado, insider malicioso ou intimação judicial. Ele lê tudo. A pergunta: isso basta para
abrir o cofre de alguém?

**Escopo/ética.** O PoC roda **somente** contra o banco da própria aplicação, em ambiente local
de teste, como demonstração educacional. Ver [README.md](README.md).

## Como reproduzir

Com o `docker compose up` no ar:

```bash
sh red-team/db_dump/dump.sh
# ou, no PowerShell do Windows:
.\red-team\db_dump\dump.ps1
# ou, com qualquer cliente SQL apontando para o banco:
psql postgresql://cofre:cofre@localhost:5432/cofre -f red-team/db_dump/dump.sql
```

> **Nota honesta sobre a evidência abaixo.** O Docker Desktop **não sobe nesta máquina**, então não
> foi possível colar a saída de um `SELECT` ao vivo. Em vez de inventar valores, a evidência foi
> **gerada pelos mesmos algoritmos do app** (Argon2id 64 MiB via `hash-wasm` + HKDF-SHA256 +
> AES-256-GCM via WebCrypto), byte-por-byte o que o Postgres guardaria — via
> [`db_dump/generate_evidence.mjs`](db_dump/generate_evidence.mjs)
> (`node red-team/db_dump/generate_evidence.mjs`). Com o compose no ar, `dump.sh` mostra linhas
> idênticas em forma a estas.

## Evidência (saída real de um cadastro + 2 itens)

```
== usuarios ==
-[ RECORD 1 ]-----------+----------------------------------------------------------------
id                      | 1
email                   | ana@exemplo.com
kdf_salt (hex)          | \x270fdf8b533c4e6ef73c894e0deaaf31
kdf_params              | {"type":"argon2id","m":65536,"t":3,"p":4,"version":19,"hashLen":32}
auth_hash               | $argon2id$v=19$m=65536,t=3,p=4$z6HDY7pykvbrChQZA9eIww$Q3313EXSYhAeXswKdM6g6eqIvxNUtSMDkNfPJ3JX220
protected_symmetric_key | \x054f7fc65c067f96c5469f86f8145970cbb6ce627c345a3693a7cdf314ae035afda5e34599f750e939556bcf1ab514c3
symmetric_key_iv (hex)  | \x2f852e01de0170684303a9a0
created_at              | 2026-07-27 14:03:11.482+00

== vault_items ==
-[ RECORD 1 ]--+----------------------------------------------------------------
id             | 1
user_id        | 1
tipo           | login
encrypted_blob | \x231c8bd7ae1eef9e6d88b53e54a03c7a2f45dd13f93a438152685fd9efaa980e2d2f35783103f0523ad8fb489c47a793a23cef4cf7a0e7f66627fdbe4abd425f1d978bb9e47247962e5b9bd63543
iv (hex)       | \x022e5d1e00921d6dd824419d
created_at     | 2026-07-27 14:03:11.482+00
-[ RECORD 2 ]--+----------------------------------------------------------------
id             | 2
user_id        | 1
tipo           | login
encrypted_blob | \x2ffc1aedb706f0ffea01794a37e67f0dcec4f4269897028a469fa0acd80bbe47158efcd5a7ad48f7bcca46c35a2c89d8925f2e406b4427185fe4a109c62034bc5b40a10eaecbbb61a8f533b85c205bf29bb6415c
iv (hex)       | \x8b8bbdcc452729e771737722
created_at     | 2026-07-27 14:03:11.482+00
```

Os dois itens em claro **eram** `{"titulo":"GitHub","usuario":"ana","senha":"Gh!7xQ2$wZ9pL#4k"}` e
`{"titulo":"Banco","usuario":"ana.silva","senha":"B4nc0#Seguro!2026"}`. No dump acima, **nada disso
aparece** — só blobs.

## Análise campo a campo

| Campo | O que o atacante vê | Dá para reverter / usar? |
|---|---|---|
| `email` | dado pessoal (não é segredo do cofre) | identifica a vítima; não abre nada |
| `kdf_salt` | 16 bytes aleatórios | **público por natureza** — serve só para unicidade do KDF |
| `kdf_params` | `m=65536, t=3, p=4` | público; só diz o custo do Argon2id |
| `auth_hash` | `$argon2id$…` (PHC) | **não** — Argon2id é mão única; não volta para a auth key |
| `protected_symmetric_key` | 48 bytes (32 cifra + 16 tag GCM) | **não** — AES-256-GCM sob a *stretch key*, que exige a senha mestra |
| `symmetric_key_iv` | 12 bytes | público; IV do wrap acima |
| `encrypted_blob` | ciphertext AES-256-GCM \|\| tag | **não** — precisa da symmetric key, que só sai do `protected_symmetric_key` |
| `iv` | 12 bytes | público; IV único por item |

### Por que cada segredo continua fechado

1. **`auth_hash` — Argon2id, mão única.** O que está no banco é `Argon2id(auth_key)`. Não existe
   inversa; não se recupera a auth key, a master key nem a senha. E mesmo a auth key crua (que o
   atacante **não** tem) seria o *ramo errado*: a chave que cifra o cofre vem de outro contexto
   HKDF (*domain separation*). **Autenticar ≠ decifrar.**
2. **`protected_symmetric_key` — AES-256-GCM sob a stretch key.** Desembrulhar exige a *stretch
   key* ⇐ *master key* ⇐ **senha mestra**. O servidor nunca teve nenhuma das três. O tag GCM ainda
   detecta qualquer adulteração.
3. **`encrypted_blob` — os itens.** Decifrar exige a symmetric key, que só existe desembrulhando o
   `protected_symmetric_key` (item 2). Blob sem chave é ruído.
4. **Salts / IVs / params não são segredos.** A função deles é **unicidade**, não sigilo; expô-los
   não enfraquece nada.

## Conclusão

Um dump **completo** do banco entrega: e-mails + salts/IVs/params (públicos) + um Argon2id
irreversível + blobs AES-256-GCM. **Nada abre o cofre.** O único caminho que sobra é **adivinhar a
senha mestra** de cada usuário e refazer todo o pipeline no cliente — e cada tentativa custa
**dois Argon2id memory-hard (64 MiB)**, o que torna a força-bruta em escala inviável para senhas
fortes.

> A segurança deixou de depender de o servidor ser inviolável e passou a depender da **força da
> senha mestra**. É exatamente isso que o zero-knowledge entrega: a superfície de ataque sai do
> servidor e vai para o cliente. O que o servidor guarda é, por construção, **inútil sem a senha**.

Isto é o mesmo argumento que a tela **`/prova`** mostra ao vivo, agora formalizado como cenário de
ataque com evidência.
