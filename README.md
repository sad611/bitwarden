# Cofre — prévia de um gerenciador de senhas zero-knowledge

Fatia vertical mínima que **prova a fronteira criptográfica** de um gerenciador de senhas
estilo Bitwarden: toda a cripto sensível acontece no **cliente** (browser), e o servidor/banco
**nunca** veem plaintext nem a master key. Projeto acadêmico de Segurança Computacional.

> Esta entrega cobre o **núcleo cripto** (Etapas 0–6) **e** o gancho de ataque/defesa +
> polimento (Etapas 7–10): dois PoCs em [/red-team](red-team/) (dump do banco e clipboard
> sniffer) e o [THREAT_MODEL.md](THREAT_MODEL.md). O que fica para uma versão completa está
> honestamente listado em [PROGRESS.md](PROGRESS.md).

**Documentos:** [CRYPTO.md](CRYPTO.md) (chaves) · [DESIGN.md](DESIGN.md) (identidade visual) ·
[THREAT_MODEL.md](THREAT_MODEL.md) (ameaças) · [SLIDES.md](SLIDES.md) (narrativa) ·
[ROTEIRO_APRESENTACAO.md](ROTEIRO_APRESENTACAO.md) (roteiro da defesa) ·
[/red-team](red-team/) (PoCs de ataque).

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

1. **Suba tudo.** `docker compose up --build` e abra http://localhost:8080.
2. **Crie uma conta** (`/criar-conta`). Digite uma senha mestra e veja o medidor de
   força; ao enviar, aparece o estado honesto de "derivando chave" (Argon2id no
   navegador). As chaves são derivadas e a symmetric key é gerada e protegida —
   tudo no cliente.
3. **Adicione um item** no cofre (título + senha, ou clique em *gerar*). Ele já sobe
   cifrado. Na lista, o item aparece como **blob cifrado**; clique em **Desclassificar**
   para vê-lo revelar coluna a coluna (o momento cifrado→decifrado).
4. **Mostre a prova** em `/prova`: à esquerda o que o servidor/banco vê (blobs,
   `auth_hash`, `protected_symmetric_key`); à direita o mesmo item. Clique em
   **Desclassificar no cliente** — só a coluna do cliente revela; a do servidor
   continua opaca, porque lá o plaintext nunca existiu.
5. **Contraste ao vivo no banco** (opcional, o argumento mais forte). Com um leitor
   direto do Postgres, veja que não há plaintext:
   ```bash
   docker compose exec db psql -U cofre -d cofre \
     -c "SELECT id, tipo, encrypted_blob FROM vault_items;"
   docker compose exec db psql -U cofre -d cofre \
     -c "SELECT email, auth_hash, protected_symmetric_key FROM usuarios;"
   ```
   `encrypted_blob` sai como `bytea` ilegível; `auth_hash` é um Argon2id one-way;
   `protected_symmetric_key` é inútil sem a master password. É exatamente a coluna
   da esquerda de `/prova`, agora direto do banco. (Formalizado em
   [red-team/01-db-dump.md](red-team/01-db-dump.md).)
6. **Gancho de ataque ao cliente — clipboard sniffer** (o contraponto honesto). Mostre que o
   zero-knowledge protege o servidor, mas o **cliente** é o elo a endurecer:
   ```bash
   # terminal 1 — o "atacante" observando a área de transferência
   python red-team/clipboard_sniffer/sniffer.py --duration 20
   # terminal 2 — copie uma senha no /cofre (ou simule):
   python red-team/clipboard_sniffer/simulate_copy.py --label SEM --clear 0    # sem mitigação: fica lá
   python red-team/clipboard_sniffer/simulate_copy.py --label COM --clear 4    # com mitigação: some
   ```
   No app, o botão **Copiar senha** avisa e **limpa** o clipboard após 15 s. Detalhe e evidência
   em [red-team/02-clipboard.md](red-team/02-clipboard.md); análise completa em
   [THREAT_MODEL.md](THREAT_MODEL.md).

## Estrutura

```
/backend      Flask (app factory, blueprints auth/vault/audit, testes)
/frontend     Angular 20 (CryptoService, telas, design system)
/db           schema.sql (aplicado no primeiro boot do Postgres)
/red-team     PoCs de ataque (dump do banco, clipboard sniffer) + evidências
docker-compose.yml
PROGRESS.md              plano vivo + escopo futuro
CRYPTO.md                decisões criptográficas
DESIGN.md                sistema de design / tokens
THREAT_MODEL.md          ativo × ameaça × mitigação + STRIDE
SLIDES.md                narrativa da apresentação
ROTEIRO_APRESENTACAO.md  roteiro detalhado da defesa
```
