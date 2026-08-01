# CRYPTO — decisões criptográficas

Documento vivo. Descreve **exatamente** o que acontece com cada segredo, onde acontece, e
por que o servidor nunca consegue ler o cofre. A regra de ouro:

> A **master password**, a **master key** e a **symmetric key** em claro **JAMAIS** saem do
> browser. O servidor só vê: um `auth_hash` (derivado que não abre o cofre), a `symmetric key`
> **cifrada**, e blobs de itens **cifrados**.

## 1. Os dois derivados distintos da master password

Este é o ponto que mais dá errado em gerenciadores zero-knowledge. Existem **dois** caminhos
de derivação a partir da mesma master password, e eles **não podem se confundir**:

```
                          master password  +  kdf_salt (por usuário)
                                     │
                                Argon2id  (m=65536 KiB, t=3, p=4, 32 bytes)
                                     │
                                     ▼
                              MASTER KEY (32 bytes)  ── nunca sai do browser
                                     │
              ┌──────────────────────┴───────────────────────┐
              │ HKDF-SHA256 Expand                            │ HKDF-SHA256 Expand
              │ info = "zkvault|v1|stretch-key"               │ info = "zkvault|v1|auth-hash"
              ▼                                                ▼
        STRETCH KEY (32 bytes)                           AUTH KEY (32 bytes)
              │                                                │
   AES-256-GCM wrap/unwrap                            base64  →  enviado ao servidor
              │                                                │  (o servidor guarda
              ▼                                                ▼   Argon2id(AUTH KEY))
     PROTECTED SYMMETRIC KEY  ◄── cifra ──  SYMMETRIC KEY (32 bytes, aleatória)
     (fica no banco)                                │
                                          AES-256-GCM (IV único por item)
                                                     │
                                                     ▼
                                        ENCRYPTED BLOB de cada item do cofre
```

- **MASTER KEY** = `Argon2id(masterPassword, salt=kdf_salt)` → 32 bytes. Cara de propósito
  (custo de memória/tempo) para resistir a brute-force offline.
- **STRETCH KEY** = `HKDF-SHA256-Expand(MASTER KEY, info="zkvault|v1|stretch-key")` → 32 bytes.
  Usada **só** para embrulhar/desembrulhar a symmetric key (AES-256-GCM).
- **AUTH KEY** = `HKDF-SHA256-Expand(MASTER KEY, info="zkvault|v1|auth-hash")` → 32 bytes.
  É o **único** derivado que vai para o servidor (em base64, como `auth_hash`).
- **SYMMETRIC KEY** = 32 bytes aleatórios gerados **no cadastro**. Cifra os itens do cofre.
  Nunca vai ao servidor em claro — só a versão cifrada (`protected_symmetric_key`).

### Por que dois `info` de HKDF diferentes?
Domain separation. STRETCH KEY e AUTH KEY são derivadas da mesma MASTER KEY mas com contextos
(`info`) diferentes; como HKDF-Expand é um PRF, conhecer uma **não revela** a outra nem a MASTER
KEY. Consequência prática forte: mesmo que o `auth_hash` vaze (ex.: sniff antes do Argon2id do
servidor), ele **não** ajuda a abrir o cofre — abrir o cofre exige a STRETCH KEY, que exige a
MASTER KEY, que exige a master password. O `auth_hash` só serve para provar "eu sei a senha".

## 2. Cifra dos itens do cofre
- Algoritmo: **AES-256-GCM** (autenticado — confidencialidade + integridade).
- Chave: SYMMETRIC KEY (32 bytes).
- **IV único por item**, 12 bytes de `crypto.getRandomValues`. Nunca reutilizado.
- Plaintext = JSON do item (`{ "titulo": ..., "senha": ..., ... }`).
- O `encrypted_blob` guardado é `ciphertext || tag` (formato do WebCrypto AES-GCM). O `tag`
  (128 bits) detecta qualquer adulteração do blob no banco.

## 3. O que trafega e o que é armazenado

Payload que o **cliente envia no cadastro** (e só isto):
```json
{
  "email": "...",
  "kdf_salt": "<base64>",
  "kdf_params": { "type": "argon2id", "m": 65536, "t": 3, "p": 4, "version": 19 },
  "auth_hash": "<base64 da AUTH KEY>",
  "protected_symmetric_key": "<base64: symmetric key cifrada com a stretch key>",
  "symmetric_key_iv": "<base64 do IV do wrap>"
}
```
Repare: **não há** master password, master key, stretch key nem symmetric key em claro.

O servidor então guarda `auth_hash` **sob seu próprio Argon2id** (`m=65536, t=3, p=4`) — ou
seja, o banco guarda `Argon2id(AUTH KEY)`, não a AUTH KEY. Login usa **comparação em tempo
constante** (`argon2.verify`).

## 4. Fluxo de login (prelogin → login)
1. `POST /api/auth/prelogin { email }` → servidor devolve `kdf_salt` + `kdf_params`
   (não é segredo; é preciso para o cliente derivar). Resposta é a mesma para e-mail
   inexistente (salt determinístico falso) para não vazar existência de conta.
2. Cliente re-deriva MASTER KEY → AUTH KEY e chama
   `POST /api/auth/login { email, auth_hash }`.
3. Servidor verifica `Argon2id(auth_hash)` em tempo constante; se ok, emite **JWT** e devolve
   `protected_symmetric_key` + `symmetric_key_iv`.
4. Cliente desembrulha a SYMMETRIC KEY **localmente** com a STRETCH KEY e a mantém **em memória**
   (nunca em `localStorage`/disco). Recarregar a página exige destravar de novo.

## 5. Fronteira de confiança (o que o servidor NÃO consegue fazer)
- Não decifra item nenhum: não tem a SYMMETRIC KEY em claro.
- Não desembrulha a SYMMETRIC KEY: não tem a STRETCH KEY (nem a MASTER KEY).
- Não recupera a master password a partir do `auth_hash` (Argon2id one-way) nem do
  `protected_symmetric_key` (AES-GCM sem a chave).
- Um dump completo do banco entrega só: e-mails, salts/params (públicos por natureza),
  `Argon2id(auth_hash)`, `protected_symmetric_key` e blobs AES-GCM — tudo inútil sem a master
  password. É exatamente isto que a **Etapa 6** demonstra visualmente.

## 6. Escolhas de biblioteca
- **Cliente:** `hash-wasm` (Argon2id em WASM, roda no browser sem chamada externa) para a MASTER
  KEY; **Web Crypto API** nativa para HKDF (`deriveBits` com `HKDF`) e AES-GCM
  (`encrypt`/`decrypt`, `importKey`). Nada de cripto "caseira".
- **Servidor:** `argon2-cffi` para guardar/verificar o `auth_hash`; `PyJWT` para o JWT.

## 7. Parâmetros e versionamento
- Argon2id (MASTER KEY, cliente): `m=65536` KiB (64 MiB), `t=3`, `p=4`, `hashLen=32`,
  `version=19` (0x13). Guardados em `kdf_params` por usuário → permite migrar custo no futuro
  sem quebrar contas antigas.
- Argon2id (servidor, sobre o auth_hash): `m=65536, t=3, p=4` (parâmetros da biblioteca).
- Rótulo de versão `v1` nos `info` do HKDF permite girar o esquema de derivação depois.

## 8. Compartilhamento assimétrico (Etapas 11–12)

Para compartilhar um item entre contas **sem** o servidor ver o plaintext, cada usuário ganha, no
cadastro, **dois pares de chaves** (Web Crypto):

- **RSA-OAEP 2048** (`public_enc_key` / privada) — embrulhar/desembrulhar chaves de item.
- **RSA-PSS 2048** (`public_sig_key` / privada) — assinar/verificar autenticidade do remetente.

As **públicas** ficam no banco em claro (não são segredo). As **privadas** são exportadas (pkcs8),
empacotadas e **cifradas com a symmetric key** (AES-GCM) → `protected_private_bundle` — ou seja,
só abrem com a master password, igual ao resto do cofre. Na sessão, ficam em memória como
`CryptoKey` não-extraíveis.

### Fluxo de um share (Ana → Bob)
1. Ana decifra o item localmente (tem o plaintext).
2. Ana busca a `public_enc_key` do Bob no servidor.
3. Ana gera uma **itemKey** aleatória (32 B); `encrypted_blob = AES-256-GCM(itemKey, item)`.
4. `wrapped_key = RSA-OAEP(pub_enc_bob, itemKey)`.
5. `signature = RSA-PSS(sig_priv_ana, {blob, iv, wrapped_key, from, to})` — liga conteúdo +
   remetente + destinatário (impede troca/forja).
6. Envia `{to, blob, iv, wrapped_key, signature}`. O servidor só **guarda e faz relay**.
7. Bob verifica a assinatura com a `public_sig_key` da Ana, desembrulha a itemKey com a **própria
   privada** e decifra o item. Pode **aceitar** (re-cifra com a própria symmetric key → vira item
   do cofre) ou **recusar**.

O servidor vê: chaves públicas, uma itemKey **embrulhada para o Bob** (que ele não abre — não tem
a privada do Bob) e um blob AES-GCM. **Não decifra nem forja.**

### Limites honestos (no `THREAT_MODEL.md`)
- **Distribuição de chave pública = confiança no servidor.** Um servidor malicioso poderia
  entregar a pubkey errada (substituição de chave). Mitigação: a UI mostra o **fingerprint**
  (SHA-256 das públicas) para verificação fora de banda.
- **Autenticidade do remetente:** resolvida pela assinatura RSA-PSS (o servidor não consegue forjar
  um share "da Ana").
- **Replay/revogação:** um share válido poderia ser reenviado; revogar não desfaz o que o
  destinatário já decifrou. Registrados como futuro.

## 9. Limitações honestas (fora do escopo desta prévia)
Registradas em `PROGRESS.md` como futuro: sem rate-limit/anti-brute-force no login, sem
auto-lock por inatividade robusto, sem hardening de XSS/CSP (um XSS no cliente veria a symmetric
key em memória — o cliente é o elo forte **e** o elo a proteger num produto real), sem rotação de
master password nem recuperação de conta.
