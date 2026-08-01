# SLIDES — Cofre (prévia zero-knowledge)

Outline curto da apresentação (um bloco = um slide). O roteiro falado, detalhado, está em
[ROTEIRO_APRESENTACAO.md](ROTEIRO_APRESENTACAO.md).

---

## 1 · Título

**Cofre — um gerenciador de senhas zero-knowledge**
Prévia · Segurança Computacional

> Nem o próprio servidor consegue abrir o seu cofre.

---

## 2 · O problema

- Gerenciador comum: o servidor consegue devolver suas senhas → em algum ponto ele **vê o
  plaintext**.
- Isso faz do servidor um **alvo**: invasão, insider ou intimação = senhas de todo mundo.
- Pergunta: dá para construir um cofre em que **nem o servidor** consegue abrir?

---

## 3 · A ideia: zero-knowledge

- Em vez de proteger o servidor, **tirar o segredo** dele.
- Toda cifra e derivação de chave acontecem **no cliente** (navegador).
- Servidor "burro": valida um hash de login, emite token, guarda **blobs cifrados**. Nunca decifra.
- A fronteira de confiança vira **navegador + força da senha mestra**.

---

## 4 · Arquitetura de chaves

```
senha mestra ─Argon2id(64MiB)→ MASTER KEY
     ├─ HKDF "stretch" → STRETCH KEY ─wrap AES-GCM→ SYMMETRIC KEY ─AES-256-GCM→ itens
     └─ HKDF "auth"    → AUTH KEY ──────────────► servidor guarda Argon2id(auth_hash)
```

- **Dois derivados distintos** (domain separation): a chave que **cifra** ≠ a que **autentica**.
- Vazar o `auth_hash` **não abre** o cofre.

---

## 5 · Demo: cifrado → decifrado

- No cofre, cada item aparece primeiro como o **blob cifrado real**.
- "Desclassificar" revela o plaintext **no cliente**, coluna a coluna.
- Reforça: a decifragem é um ato local e autorizado — nunca aconteceu no servidor.

---

## 6 · A prova (tela `/prova`)

- Lado a lado: **o que o servidor vê** (opaco) × **o que você vê** (decifrado).
- Clique desclassifica **só** o lado do cliente; o do servidor **nunca muda**.
- Porque lá o plaintext nunca existiu.

---

## 7 · Ataque 1 — dump do banco

- Cenário: atacante lê **todo** o PostgreSQL.
- Entrega: e-mails + salts/IVs/params (públicos) + `auth_hash` (Argon2id **mão única**) +
  blobs **AES-256-GCM**.
- **Nada abre o cofre.** Único caminho: adivinhar a senha — 2× Argon2id memory-hard por tentativa.
- Evidência real: `red-team/01-db-dump.md`.

---

## 8 · Ataque 2 — clipboard sniffer (o contraponto honesto)

- Zero-knowledge protege servidor e rede; **não** protege um cliente já comprometido.
- Sniffer local captura a senha copiada.
- **Mitigação:** o app avisa e **limpa** o clipboard após 15 s.
- Honestidade: encolhe a **janela de exposição** (histórico de clipboard, colar tardio); **não**
  detém um sniffer ativo em tempo real. → o cliente é o elo a endurecer.
- Evidência: `red-team/02-clipboard.md`.

---

## 9 · Modelo de ameaças

- `THREAT_MODEL.md`: ativo × ameaça × mitigação (T1–T12) + STRIDE.
- Mitigado por construção: dump, servidor/insider, sniff de rede, adulteração (GCM), IDOR, SQLi.
- Parcial/futuro: clipboard, cliente comprometido, brute-force online, DoS.
- **A superfície de ataque saiu do servidor e foi para o cliente + a senha mestra.**

---

## 10 · O que vem na versão completa

- 2FA/TOTP · rate-limiting/anti-brute-force · Have I Been Pwned.
- Hardening do cliente: CSP + SRI contra XSS; auto-lock; idealmente cliente nativo.
- Sharing assimétrico · recuperação/rotação de senha · MITM/pinning.

---

## 11 · Fechamento

> Um vazamento total do banco entrega só material cifrado ou hasheado — **inútil sem a senha
> mestra**, que nunca sai do dispositivo. É isso que o zero-knowledge compra: o servidor deixa de
> ser um alvo que vale a pena.
