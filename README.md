# Cofre — prévia de um gerenciador de senhas zero-knowledge

Fatia vertical mínima que **prova a fronteira criptográfica** de um gerenciador de senhas
estilo Bitwarden: toda a cripto sensível acontece no **cliente** (browser), e o servidor/banco
**nunca** veem plaintext nem a master key. Projeto acadêmico de Segurança Computacional.

> Escopo desta prévia = **Prompt 1 (Etapas 0–6)**. Os módulos de ataque (dump formalizado,
> clipboard sniffer) e o polimento de banca do Prompt 2 estão registrados como **futuro** em
> [PROGRESS.md](PROGRESS.md) e não fazem parte desta entrega.

## As três camadas e a fronteira zero-knowledge

```
   ┌─────────────────────── BROWSER (confiável) ───────────────────────┐
   │  master password  ──Argon2id──►  MASTER KEY (32B)                  │
   │        │                              │                            │
   │        │            ┌────────HKDF─────┴───────HKDF────────┐        │
   │        ▼            ▼                                      ▼        │
   │   [nunca sai]   STRETCH KEY ──wrap AES-GCM──► SYMMETRIC   AUTH KEY  │
   │                     │                          KEY (32B)    │      │
   │                     │                            │          │      │
   │                     │                   AES-256-GCM por item │      │
   └─────────────────────┼────────────────────────────┼─────────┼──────┘
                         │  protected_symmetric_key    │ blobs   │ auth_hash
   ═══════════ FRONTEIRA │ ═══════════ só cifrado ═════ │ ════════ │ ═══════════
                         ▼                              ▼         ▼
   ┌──────────────────────── SERVIDOR (não confiável p/ segredos) ──────┐
   │  Flask "burro": valida Argon2id(auth_hash), emite JWT, guarda/serve │
   │  blobs cifrados. NUNCA decifra nada.                                │
   └───────────────────────────────┬────────────────────────────────────┘
                                    ▼
   ┌──────────────────────────── PostgreSQL ────────────────────────────┐
   │  usuarios(auth_hash, protected_symmetric_key, ...) + vault_items    │
   │  Tudo opaco: Argon2id one-way + blobs AES-GCM. Zero plaintext.      │
   └────────────────────────────────────────────────────────────────────┘
```

Detalhes completos da derivação de chaves em **[CRYPTO.md](CRYPTO.md)**; a identidade visual e
os tokens de design em **[DESIGN.md](DESIGN.md)**.

## Stack

| Camada    | Tecnologia                                                              |
|-----------|-------------------------------------------------------------------------|
| Frontend  | Angular 20 (standalone + signals). Web Crypto API + Argon2id via WASM (`hash-wasm`). |
| Backend   | Flask (Python). API "burra": `auth_hash` + JWT + blobs. `argon2-cffi`, `PyJWT`. |
| Banco     | PostgreSQL 16. Blobs cifrados como `bytea`.                             |

## Como subir tudo (Docker)

Pré-requisito: Docker + Docker Compose.

```bash
docker compose up --build
```

Depois abra **http://localhost:8080**. Serviços expostos:

| Serviço  | URL / porta                | Papel                                         |
|----------|----------------------------|-----------------------------------------------|
| frontend | http://localhost:8080      | App Angular (nginx) + proxy `/api` → backend  |
| backend  | http://localhost:5000/api  | API Flask                                     |
| db       | `localhost:5432` (cofre/cofre) | Postgres — exposto p/ inspecionar bytea cru na demo |

Para derrubar e limpar o volume do banco: `docker compose down -v`.

## Desenvolvimento local (sem Docker)

Backend:
```bash
cd backend
python -m venv .venv && ./.venv/Scripts/activate   # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
# suba um Postgres (ex.: docker compose up db) e aponte DATABASE_URL
python wsgi.py            # http://localhost:5000
pytest                   # testes que não exigem banco
```

Frontend:
```bash
cd frontend
npm install
npm start                # http://localhost:4200 (proxy /api -> localhost:5000)
npm test                 # testes unitários (inclui ida-e-volta da cripto)
```

## Rotas do app

| Rota          | O que é                                                            |
|---------------|-------------------------------------------------------------------|
| `/`           | Redireciona para o cofre (ou login).                              |
| `/entrar`     | Login zero-knowledge (prelogin → deriva → auth hash → destrava).  |
| `/criar-conta`| Cadastro (gera e protege a symmetric key no cliente).            |
| `/cofre`      | Lista de itens; transição **cifrado→decifrado** (elemento-assinatura). |
| `/prova`      | Painel **visão do servidor × visão do cliente** (a prova, Etapa 6). |
| `/styleguide` | Amostra dos tokens de design (efêmera).                          |

## Como demonstrar a prévia em 5 minutos

> O roteiro detalhado da demo ao vivo é finalizado na Etapa 6 (ver seção
> "Roteiro de demonstração" mais abaixo, adicionada ao concluir o painel de prova).

## Estrutura

```
/backend      Flask (app factory, blueprints auth/vault/audit, testes)
/frontend     Angular 20 (CryptoService, telas, design system)
/db           schema.sql (aplicado no primeiro boot do Postgres)
docker-compose.yml
PROGRESS.md   plano vivo + escopo futuro
CRYPTO.md     decisões criptográficas
DESIGN.md     sistema de design / tokens
```
