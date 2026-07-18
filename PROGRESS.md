# PROGRESS — Prévia do gerenciador zero-knowledge (Cofre)

Registro vivo do plano e do estado real. Atualizado ao fim de cada etapa.
Escopo desta sessão: **Prompt 1 (Etapas 0–6)**. O Prompt 2 (módulos de ataque) fica
registrado como futuro e **não** é implementado aqui.

## Legenda
- [x] concluído e verificado (build/run passou)
- [~] em andamento
- [ ] pendente

## Plano e estado

### Etapa 0 — Scaffold
- [x] Monorepo `/backend` (Flask), `/frontend` (Angular), `/db` (schema.sql)
- [x] `PROGRESS.md` e `CRYPTO.md` na raiz
- [x] `docker-compose` sobe PostgreSQL + backend + frontend
- [x] `README.md` com "como subir tudo"
- **Gate:** `docker compose build` compila os três serviços. Commit: `etapa 0`.

### Etapa 1 — Schema do banco
- [x] Tabela `usuarios` (id, email, kdf_salt, kdf_params jsonb, auth_hash, protected_symmetric_key, symmetric_key_iv, created_at)
- [x] Tabela `vault_items` (id, user_id fk, tipo, encrypted_blob bytea, iv, created_at, updated_at)
- [x] Zero colunas de plaintext; cada campo comentado em `schema.sql`
- **Gate:** schema aplica limpo no Postgres do compose. Commit: `etapa 1`.

### Etapa 2 — Sistema de design (GATE de design antes de qualquer componente)
- [x] `DESIGN.md` com tokens: paleta (hex nomeados), tipografia (display+corpo+mono reais), layout, elemento-assinatura
- [x] Revisão contra os "tells" de UI genérica documentada no DESIGN.md
- [x] Tokens implementados como CSS custom properties num único lugar (`styles.css`)
- [x] Rota `/styleguide` efêmera validando a identidade
- **Gate:** `ng build` compila; `/styleguide` renderiza. Commit: `etapa 2`.

### Etapa 3 — Cripto do cliente
- [x] `CryptoService`: deriveMasterKey (Argon2id/WASM), deriveStretchKey (HKDF), deriveAuthHash, generateSymmetricKey, wrap/unwrap, encryptItem/decryptItem (AES-GCM)
- [x] Testes unitários de ida-e-volta de cifra
- **Gate:** testes passam; `ng build` compila. Commit: `etapa 3`.

### Etapa 4 — Cadastro + login zero-knowledge (com UI real)
- [x] Cadastro no cliente: deriva chaves, gera+protege a symmetric key, envia só o payload zero-knowledge
- [x] Login: prelogin → rederiva → auth hash → JWT → destrava symmetric key local
- [x] Prova (teste) de que o payload de rede não contém plaintext nem master key (spec da Etapa 3)
- [x] UI: telas intencionais (dossiê de duas colunas), medidor zxcvbn, estado honesto de "derivando chave", erros com direção
- [x] Shell autenticado (trilho-instrumento + LED de sessão + logout) e guard
- **Gate:** `ng build` compila; 13 specs de cripto passam. Verificação ponta-a-ponta
  ao vivo (HTTP+Postgres) fica **pendente** — Docker Desktop não sobe nesta máquina
  (ver nota no fim). Commit: `etapa 4`.

### Etapa 5 — Cofre + item (com elemento-assinatura)
- [x] Backend: criar/listar item; blob cifrado no cliente (endpoints prontos desde a Etapa 0)
- [x] Tela do cofre com hierarquia clara
- [x] ELEMENTO-ASSINATURA: item aparece como blob cifrado real e transiciona cifrado→decifrado ao destravar
- [x] Estado "copiado" bem-feito; estado vazio como convite; form de novo item (com gerador) e validação inline
- **Gate:** `ng build` compila; render conferido em Chrome headless. Commit: `etapa 5`.

### Etapa 6 — A PROVA visual
- [x] Endpoint de auditoria retorna o `encrypted_blob` cru (endpoint pronto desde a Etapa 0)
- [x] Painel `/prova` lado-a-lado: servidor (opaco, sempre) × cliente (decifra ao autorizar)
- [x] README documenta como reproduzir o contraste ao vivo (inclui dump via psql)
- **Gate:** `ng build` compila. Commit: `etapa 6`.

### Ajuste de UX (pós-Etapa 4, a pedido)
- [x] Login e cadastro simplificados: menos texto, linguagem plana (sem prosa temática pesada).

### Pendência de ambiente — verificação ao vivo via Docker
Docker Desktop não inicia o engine nesta máquina ("Docker Desktop is unable to
start"). O projeto **está** docker-deployável (Dockerfiles + docker-compose +
nginx prontos), mas o `docker compose up` ao vivo e o teste ponta-a-ponta
HTTP+Postgres ficam para quando o Docker voltar. Enquanto isso, a verificação é
por `ng build`, `ng test` (Chrome) e `pytest` (backend sem banco).

## Fora de escopo desta prévia — registrado como FUTURO (não implementado)
Registro honesto de tudo que uma versão completa exigiria e que **não** está nesta prévia:
- 2FA / TOTP
- Have I Been Pwned (checagem de vazamento de senhas)
- Sharing assimétrico (compartilhamento entre usuários)
- Recuperação de conta / rotação de master password
- **Módulos de ataque (Prompt 2):** dump de banco formalizado, clipboard sniffer + mitigação, THREAT_MODEL.md, SLIDES.md
- Rate-limiting / proteção a brute-force no login
- MITM / certificate pinning
- Timing attacks além da comparação constante do auth hash
- Cliente como elo fraco: keylogger, XSS/CSP hardening, subresource integrity
- Auto-lock por inatividade / expiração de sessão robusta
- Paginação e busca no cofre; edição/exclusão de itens
