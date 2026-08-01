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

## Prompt 2 — gancho de ataque/defesa + polimento (Etapas 7–10)

Ética/escopo: todos os PoCs em `/red-team` rodam **somente** contra a própria aplicação, em
ambiente local de teste, como demonstração educacional. Nunca contra terceiros.

### Etapa 7 — Ataque: dump do banco (invasão de servidor simulada)
- [x] `/red-team/db_dump`: `dump.sh` + `dump.sql` que dumpam `usuarios` + `vault_items` (contra o Postgres do compose)
- [x] Evidência **real** dos bytes que o banco guarda — `generate_evidence.mjs` (mesmos algoritmos
  do app), já que o Docker não sobe nesta máquina para um `SELECT` ao vivo
- [x] `/red-team/01-db-dump.md`: cenário, saída colada como evidência, conclusão (auth_hash Argon2id
  one-way; protected_symmetric_key inútil sem a senha; itens são blobs AES-GCM)
- [x] `/red-team/README.md` com ética/escopo explícitos
- **Gate:** scripts prontos e rodando; build intacto. Commit: `etapa 7`.

### Etapa 8 — Ataque: clipboard sniffer + mitigação
- [x] `/red-team/clipboard_sniffer/sniffer.py`: PoC (Python stdlib) que lê o clipboard e captura a senha
- [x] Mitigação no frontend (`vault-item-card.ts`): limpa o clipboard após N s (`CLIPBOARD_CLEAR_SECONDS=15`) + avisa
- [x] Demo antes/depois com evidência real (`simulate_copy.py` via API nativa do Windows) + nota
  honesta (auto-clear encolhe a janela; não para um sniffer ativo em tempo real — cliente = elo fraco)
- [x] `/red-team/02-clipboard.md`
- **Gate:** `ng build` compila (vault chunk ok). Commit: `etapa 8`.

### Etapa 9 — Modelo de ameaças
- [x] `THREAT_MODEL.md`: tabela ativo × ameaça × mitigação (T1–T12) + passada STRIDE, amarrando
  cada ameaça a uma decisão de arquitetura; cobre dump, servidor/insider, clipboard e cliente (elo fraco)
- **Gate:** documento completo. Commit: `etapa 9`.

### Etapa 10 — Polimento de apresentação
- [x] README principal atualizado: visão geral, diagrama das 3 camadas + fronteira, como subir,
  roteiro de demo (login → item → dump → sniffer antes/depois) e índice de documentos
- [x] `SLIDES.md` (narrativa: problema → arquitetura zero-knowledge → prova → ataque → futuro)
- [x] Lista de "futuro" honesta e completa (revisada abaixo)
- **Gate:** `ng build` compila. Commit: `etapa 10`.

## Extensão — compartilhamento assimétrico (Etapas 11–12)

Sai da lista de "futuro" e vira feature. Zero-knowledge preservado via criptografia de chave
pública: cada usuário tem um par RSA-OAEP (embrulhar) + RSA-PSS (assinar); o servidor só faz
relay de blobs cifrados/assinados.

### Etapa 11 — Fundação: cripto + schema + backend
- [x] `CryptoService`: gera par de chaves no cadastro; `createShare` (cifra item + embrulha a
  itemKey com a pubkey do destinatário + assina), `openShare` (verifica assinatura + desembrulha +
  decifra), `decryptPrivateKeys`, `fingerprint`
- [x] Chaves privadas cifradas com a symmetric key (bundle); só em memória na sessão (não-extraíveis)
- [x] Schema: colunas de chave pública/privada em `usuarios` + tabela `shared_items`
- [x] Backend: register/login guardam+devolvem o material; `GET /users/<email>/public-keys`,
  `POST /shares`, `GET /shares/incoming|outgoing`, `POST /shares/<id>/accept|reject`
- [x] Testes: 4 novos specs de cripto (share ida-e-volta, destinatário errado, anti-forja, login
  recupera chaves) — **17 frontend** + **14 backend** verdes
- **Gate:** `ng build` + `ng test` + `pytest` verdes. Commit: `etapa 11`.

### Etapa 12 — UI de compartilhamento
- [x] `ShareService` + `ShareDialog`: ação "Compartilhar" no item revelado → digitar e-mail →
  buscar pubkeys + **fingerprint** (conferência fora de banda) → confirmar → cifrar+assinar+enviar
- [x] Tela `/compartilhados`: verifica a assinatura, mostra remetente + fingerprint, badge de
  verificado/forjado, **aceitar** (re-cifra no próprio cofre) / **recusar**
- [x] Nav do trilho ("Compartilhados") + rota
- **Gate:** `ng build` compila; app inicializa (smoke headless); 14 backend + 17 cripto verdes. Commit: `etapa 12`.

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
- Recuperação de conta / rotação de master password
- Rate-limiting / proteção a brute-force no login
- MITM / certificate pinning
- Timing attacks além da comparação constante do auth hash
- Cliente como elo fraco: keylogger, XSS/CSP hardening, subresource integrity
- Auto-lock por inatividade / expiração de sessão robusta
- Paginação e busca no cofre; edição/exclusão de itens
