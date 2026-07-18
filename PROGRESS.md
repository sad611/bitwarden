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
- [x] Prova (teste/log) de que o payload de rede não contém plaintext nem master key
- [x] UI: telas intencionais, medidor zxcvbn, estado honesto de "derivando chave", erros com direção
- **Gate:** cadastro+login funcionam ponta-a-ponta. Commit: `etapa 4`.

### Etapa 5 — Cofre + item (com elemento-assinatura)
- [x] Backend: criar/listar item; blob cifrado no cliente
- [x] Tela do cofre com hierarquia clara
- [x] ELEMENTO-ASSINATURA: item aparece como blob cifrado real e transiciona cifrado→decifrado ao destravar
- [x] Estado "copiado" bem-feito; estado vazio como convite; form de novo item com validação inline
- **Gate:** ida-e-volta de item funciona. Commit: `etapa 5`.

### Etapa 6 — A PROVA visual
- [x] Endpoint de auditoria retorna o `encrypted_blob` cru (visão do servidor)
- [x] Painel lado-a-lado: à esquerda a visão do servidor/banco; à direita o item decifrado no cliente
- [x] README documenta como reproduzir o contraste ao vivo
- **Gate:** painel renderiza com dados reais. Commit: `etapa 6`.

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
