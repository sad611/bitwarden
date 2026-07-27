# THREAT_MODEL — Cofre (prévia zero-knowledge)

Modelo de ameaças da prévia. Objetivo: deixar explícito **o que** protegemos, **contra quem**, e
**por qual decisão de arquitetura** — e ser honesto sobre o que **não** está protegido nesta
prévia. Metodologia: uma tabela **ativo × ameaça × mitigação** + uma passada de **STRIDE**.

Referências: [CRYPTO.md](CRYPTO.md) (derivação de chaves), [red-team/01-db-dump.md](red-team/01-db-dump.md),
[red-team/02-clipboard.md](red-team/02-clipboard.md).

## 1. Ativos (o que protegemos, em ordem de importância)

| Ativo | Onde vive | Se vazar… |
|---|---|---|
| **Master password** | cabeça do usuário; RAM do browser por instantes | game over: abre tudo |
| **Master key / stretch key** | RAM do browser (efêmeras) | abre o cofre |
| **Symmetric key** (em claro) | RAM do browser (CryptoKey não-extraível) | decifra todos os itens |
| **Itens do cofre** (plaintext) | só na tela, após decifrar | vazam as senhas |
| **auth_hash** (Argon2id) | banco | credencial de login (não decifra) |
| **JWT de sessão** | RAM do browser | sessão da vítima até expirar |
| **Disponibilidade** | servidor/banco | indisponibilidade (não é vazamento) |

## 2. Fronteiras de confiança

```
[ Usuário + Browser ]  ──TLS──  [ Servidor Flask ]  ──  [ PostgreSQL ]
     CONFIÁVEL                    NÃO confiável p/         NÃO confiável
  (onde vive o segredo)              segredos              p/ segredos
```
Decisão-mãe: **mover o segredo para o browser** (zero-knowledge). Tudo abaixo decorre disso.

## 3. Tabela ativo × ameaça × mitigação

| # | Ameaça | Ativo | Mitigação (e a decisão de arquitetura) | Status |
|---|---|---|---|---|
| T1 | **Dump do banco** (invasão, backup, insider, intimação) | itens, symmetric key | Nada em claro no banco: `auth_hash`=Argon2id one-way; `protected_symmetric_key`=AES-GCM sob a stretch key (que exige a senha, nunca vista pelo servidor); itens=AES-256-GCM. → **zero-knowledge** | **Mitigado** · PoC [01](red-team/01-db-dump.md) |
| T2 | **Servidor/insider comprometido** lê requests/DB | itens, master password | Servidor "burro": recebe só `auth_hash` + blobs; **nunca** recebe senha/master key/symmetric key em claro; não tem rotina de decifragem | **Mitigado** (dados em repouso e no servidor) |
| T3 | **Sniff de rede / MITM passivo** | auth_hash, blobs | HTTPS; e mesmo o `auth_hash` capturado **não decifra** (ramo HKDF distinto — *domain separation*) | **Mitigado** p/ confidencialidade; replay/pinning = futuro |
| T4 | **Clipboard sniffer** (malware local) rouba senha copiada | 1 senha copiada | Auto-limpeza do clipboard após N s + aviso. Reduz a **janela**; não detém sniffer ativo | **Parcial** · PoC [02](red-team/02-clipboard.md) |
| T5 | **Cliente comprometido**: XSS, JS malicioso servido, keylogger | master password, tudo | Analisado; a symmetric key é `CryptoKey` **não-extraível** e nada sensível vai a disco. Hardening real (CSP/SRI, cliente nativo) = futuro | **Analisado, mitigação futura** |
| T6 | **Brute-force da senha** (offline via dump, ou online) | master password | Offline: 2× Argon2id **memory-hard** (64 MiB) por tentativa + medidor zxcvbn no cadastro. Online: rate-limit = futuro | **Parcial** |
| T7 | **Adulteração** de blob/protected key no banco | integridade | Tag **AES-256-GCM** (128 bits) detecta qualquer alteração → decifragem falha | **Mitigado** |
| T8 | **Roubo/forja de sessão** (JWT) | sessão | JWT assinado (HS256, segredo do servidor); sessão só em memória (some no refresh). Expiração curta | **Mitigado** (básico) |
| T9 | **Acesso cruzado entre usuários** (IDOR) | itens de outrem | Toda query filtra por `user_id` extraído do JWT; auditoria só do próprio usuário | **Mitigado** |
| T10 | **SQL injection** | banco | Queries parametrizadas (psycopg, `%s`); sem concatenação de SQL | **Mitigado** |
| T11 | **Enumeração de contas** no login | privacidade | `prelogin` devolve salt determinístico falso p/ conta inexistente; login com verify constante + hash isca | **Mitigado** |
| T12 | **DoS** (sem rate-limit; Argon2id caro) | disponibilidade | — | **Futuro** |

## 4. STRIDE (resumo)

- **S — Spoofing:** autenticação por `auth_hash` verificado com Argon2id em tempo constante (T8, T11);
  fraqueza = senha fraca (T6) → zxcvbn + Argon2id caro. Futuro: 2FA/TOTP.
- **T — Tampering:** AES-256-GCM nos itens e no wrap da symmetric key (tag de integridade, T7); JWT
  assinado. Adulteração no banco é **detectada** na decifragem no cliente.
- **R — Repudiation:** fora de escopo (sem log de auditoria assinado). Futuro.
- **I — Information Disclosure:** o eixo central. Mitigado no servidor/banco/rede por
  zero-knowledge (T1–T3); parcial no clipboard (T4); **não** mitigado no cliente comprometido (T5).
- **D — Denial of Service:** sem rate-limit nesta prévia (T12). Futuro.
- **E — Elevation of Privilege:** escopo por `user_id` do JWT (T9), queries parametrizadas (T10).
  Sem superfície de admin.

## 5. Por que zero-knowledge move a superfície de ataque para o cliente

Num gerenciador clássico, o servidor consegue ver/devolver as senhas → ele é o **alvo central**:
uma invasão, um insider ou uma intimação comprometem todos os usuários de uma vez. Ao derivar as
chaves no cliente e só enviar ao servidor um `auth_hash` one-way e blobs cifrados, o servidor deixa
de ter o que vazar. As ameaças **de alto impacto e baixa fricção** (T1, T2, T3) caem para o servidor
e são neutralizadas por construção.

O custo dessa troca é que a superfície remanescente concentra-se no **cliente** (T4, T5) e na
**força da senha mestra** (T6). É uma troca deliberada e favorável: em vez de um alvo único e
gordo (o servidor), o atacante precisa comprometer **cada cliente** individualmente ou adivinhar
cada senha contra um KDF memory-hard.

## 6. Trabalho futuro (mitigações analisadas, não implementadas nesta prévia)

Consistente com `PROGRESS.md`:
- **Cliente (T5):** CSP estrita + Subresource Integrity contra XSS/JS malicioso; idealmente cliente
  nativo/extensão com código auditável; auto-lock por inatividade.
- **Autenticação (T6/T8):** 2FA/TOTP; rate-limiting e proteção a replay do `auth_hash`; rotação de
  master password; recuperação de conta.
- **Rede (T3):** certificate pinning; HSTS.
- **Higiene de senhas:** checagem Have I Been Pwned (k-anonymity).
- **Repudiation/DoS (T12):** log de auditoria; rate-limit; limites de tamanho de request.
- **Timing:** revisão de canais laterais além da comparação constante já usada no auth.
