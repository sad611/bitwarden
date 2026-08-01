# Mudanças da Fase 2 (Prompt 2 — Etapas 7 a 10)

Registro dedicado de **tudo** que mudou na Fase 2: o gancho de ataque/defesa e o polimento de
apresentação, sobre o núcleo cripto já pronto da Fase 1. Um commit por etapa; build e testes
verdes ao fim.

- **Escopo:** Etapas 7–10 do Prompt 2.
- **Total:** 13 arquivos, **+847 / −14** linhas.
- **Regra de ética mantida:** todos os PoCs em [/red-team](red-team/) rodam **somente** contra a
  própria aplicação, local, como demonstração educacional.
- **Extensão posterior:** o **compartilhamento de senhas entre contas** (Etapas 11–12) foi
  adicionado depois e está documentado **em detalhe** na seção
  [Compartilhamento de senhas](#extensão--compartilhamento-de-senhas-entre-contas-etapas-1112).

## Commits (um por etapa)

| Commit | Etapa | Resumo |
|---|---|---|
| `65009c5` | 7 | Módulo de ataque: dump do banco (invasão de servidor simulada) |
| `e10cb2d` | 8 | Clipboard sniffer (PoC) + mitigação de auto-limpeza |
| `0b5b4b2` | 9 | THREAT_MODEL.md (ativo × ameaça × mitigação + STRIDE) |
| `34e6120` | 10 | Polimento de apresentação (README + SLIDES) |

## Arquivos NOVOS

| Arquivo | Linhas | O que é |
|---|---|---|
| `red-team/README.md` | +45 | Front page da pasta: ética/escopo + índice dos PoCs |
| `red-team/01-db-dump.md` | +103 | Cenário "atacante lê o Postgres": evidência real + análise campo a campo |
| `red-team/db_dump/dump.sh` | +39 | Ferramenta de dump via `psql` (contra o banco do compose) |
| `red-team/db_dump/dump.sql` | +28 | Mesmo dump para qualquer cliente SQL |
| `red-team/db_dump/generate_evidence.mjs` | +97 | Gera os **bytes reais** que o banco guardaria (mesmos algoritmos do app) |
| `red-team/02-clipboard.md` | +102 | Cenário "sniffer de clipboard": ataque + mitigação + evidência antes/depois |
| `red-team/clipboard_sniffer/sniffer.py` | +63 | PoC do sniffer (Python stdlib, tkinter) |
| `red-team/clipboard_sniffer/simulate_copy.py` | +74 | Simula "copiar senha" via API nativa do Windows (para a demo sem Docker) |
| `THREAT_MODEL.md` | +84 | Ativo × ameaça × mitigação (T1–T12) + passada STRIDE |
| `SLIDES.md` | +106 | Narrativa da apresentação em 11 blocos |

## Arquivos MODIFICADOS

| Arquivo | Δ | O que mudou |
|---|---|---|
| `frontend/src/app/features/vault/vault-item-card.ts` | 48 linhas | **Única mudança de código**: mitigação de clipboard (auto-limpeza) |
| `README.md` | +37 | Nota de escopo (Fase 1+2 entregues), índice de docs, demo estendida com o sniffer, árvore de estrutura |
| `PROGRESS.md` | +35 | Plano das Etapas 7–10, marcações, e lista de "futuro" revisada (remoção da linha "módulos de ataque", agora feitos) |

---

## Detalhe por etapa

### Etapa 7 — Ataque: dump do banco (`65009c5`)

Formaliza a prova da Etapa 6 como **cenário de ataque documentado**.

- **`db_dump/dump.sh` + `dump.sql`** — a ferramenta do atacante: `SELECT` em `usuarios` +
  `vault_items`, com `bytea` em hex. Roda contra o Postgres do `docker compose`.
- **`db_dump/generate_evidence.mjs`** — produz os bytes **reais** que estariam no banco usando os
  **mesmos algoritmos do app** (Argon2id 64 MiB via `hash-wasm` + HKDF-SHA256 + AES-256-GCM via
  WebCrypto). Existe porque o Docker não sobe nesta máquina para um `SELECT` ao vivo — então a
  evidência é criptográfica real, não inventada.
- **`01-db-dump.md`** — cenário, saída real colada, análise campo a campo e conclusão: `auth_hash`
  é Argon2id (mão única); `protected_symmetric_key` é AES-GCM inútil sem a senha; itens são blobs;
  salts/IVs/params não são segredo. Superfície de ataque → força da senha mestra.

### Etapa 8 — Clipboard sniffer + mitigação (`e10cb2d`)

Ataque ao **cliente** (não ao servidor) + defesa honesta.

- **`clipboard_sniffer/sniffer.py`** — PoC (~40 linhas, stdlib) que lê o clipboard e sinaliza o que
  "parece senha". Modela um malware/keylogger já rodando na máquina.
- **`clipboard_sniffer/simulate_copy.py`** — reproduz o "Copiar senha" via API nativa do Windows
  (persistente, como um navegador), com/sem mitigação — para a demo sem o app completo.
- **Mitigação no frontend** (ver mudança de código abaixo).
- **`02-clipboard.md`** — evidência real (antes: capturada e **fica**; depois: capturada na janela
  mas **apagada**, clipboard vazio ao final) + análise honesta: auto-limpeza encolhe a **janela de
  exposição** (histórico de clipboard, colar tardio); **não** detém um sniffer ativo em tempo real.

### Etapa 9 — Modelo de ameaças (`0b5b4b2`)

- **`THREAT_MODEL.md`** — ativos, fronteiras de confiança, tabela **T1–T12** (dump, servidor/insider,
  sniff/MITM, clipboard, cliente comprometido/XSS/keylogger, brute-force, adulteração GCM, JWT,
  IDOR, SQLi, enumeração, DoS) com status honesto, uma passada **STRIDE**, e a tese "zero-knowledge
  move a superfície do servidor para o cliente + senha". Cada ameaça amarrada a uma decisão da
  arquitetura.

### Etapa 10 — Polimento de apresentação (`34e6120`)

- **`README.md`** — nota de escopo atualizada, **índice de documentos**, roteiro de demo estendido
  (login → item → dump → **sniffer antes/depois**), árvore de estrutura com `/red-team` e docs.
- **`SLIDES.md`** — narrativa: problema → zero-knowledge → prova → dois ataques → modelo de ameaças
  → futuro → fechamento.
- **`PROGRESS.md`** — lista de "futuro" revisada e completa (2FA/TOTP, HIBP, sharing, rate-limit,
  MITM/pinning, timing, keylogger, XSS/CSP, auto-lock, paginação/edição).

---

## A mudança de código — mitigação de clipboard

Único arquivo de produção alterado: **`frontend/src/app/features/vault/vault-item-card.ts`**.

Antes, o botão "Copiar senha" só copiava e mostrava "Copiado ✓". Agora:

1. Constante configurável `CLIPBOARD_CLEAR_SECONDS = 15`.
2. Ao copiar, o app **avisa**: "Copiada. Será apagada da área de transferência em 15s."
3. Um timer chama `clearClipboard()`, que faz `navigator.clipboard.writeText('')` e mostra
   "Área de transferência limpa" (sinal `wiped`).
4. Timers são resetados a cada nova cópia e **limpos no `DestroyRef.onDestroy`** (sem vazamento).

Nenhuma mudança no backend, no schema, na cripto ou no fluxo zero-knowledge — a Fase 2 é aditiva.

---

## Verificação

- **`ng build`**: compila (chunk `vault` ok).
- **Testes**: **13 frontend** (cripto, headless Chrome) + **10 backend** (pytest) = **23 verdes**.
- **PoC do dump**: `generate_evidence.mjs` roda e imprime bytes reais.
- **PoC do clipboard**: `sniffer.py` + `simulate_copy.py` capturam a evidência antes/depois (real,
  no clipboard do Windows).

## Ressalvas honestas (para a banca)

1. **Evidência do dump gerada, não SELECTada ao vivo.** Docker não sobe nesta máquina; os bytes
   são reais (mesmos algoritmos do app), e `dump.sh` mostra linhas idênticas com o compose no ar.
2. **A mitigação de clipboard tem limite explícito.** Um sniffer ativo em tempo real captura a
   senha na janela (visto na evidência). O ganho é a senha **não ficar parada** — defesa em
   profundidade, não bala de prata. O cliente comprometido é o elo fraco reconhecido no
   `THREAT_MODEL.md`.
3. **Verificação ponta-a-ponta ao vivo (HTTP+Postgres) segue pendente** — os scripts estão prontos
   para quando o Docker voltar.


# Extensão — Compartilhamento de senhas entre contas (Etapas 11–12)

Feature adicionada **depois** do Prompt 2, a pedido. Commits: `171bf67` (fundação cripto + schema
+ backend) e `c062c63` (UI). Aqui está, **em detalhe**, como o compartilhamento funciona sem
quebrar o zero-knowledge.

## 1. O desafio

No cofre normal, cada usuário tem **uma symmetric key** que só ele destrava (a partir da própria
senha mestra). Se a Ana quer mandar um item para o Bob, ela não pode:
- mandar o **plaintext** para o servidor (violaria o zero-knowledge); nem
- mandar a **symmetric key** dela (abriria o cofre inteiro dela); e
- a symmetric key do **Bob** é outra, e só o Bob a destrava.

Então: como o Bob decifra algo que a Ana tem, com o servidor no meio sem ver nada em claro?

## 2. A solução: um par de chaves assimétrico por usuário

No **cadastro**, além da symmetric key, cada usuário gera **dois pares de chaves** (Web Crypto):

| Par | Algoritmo | Para quê |
|---|---|---|
| **Encriptação** | RSA-OAEP-2048 (SHA-256) | embrulhar/desembrulhar a chave de um item compartilhado |
| **Assinatura** | RSA-PSS-2048 (SHA-256) | assinar o que envio / verificar quem me enviou |

Onde cada chave mora:
- **Chaves públicas** (`public_enc_key`, `public_sig_key`) → guardadas **em claro** no banco. Não
  são segredo — são feitas para serem distribuídas.
- **Chaves privadas** → exportadas (pkcs8), empacotadas num JSON e **cifradas com a symmetric key**
  (AES-GCM) → coluna `protected_private_bundle` (+ `private_bundle_iv`). Ou seja: as privadas só
  abrem com a **master password**, igual ao resto do cofre. O servidor nunca as vê em claro.
- Na sessão, as privadas ficam **em memória** como `CryptoKey` **não-extraíveis** (o próprio JS não
  consegue ler os bytes crus).

## 3. Cadastro — as chaves nascem aqui

Dentro do `CryptoService.buildRegistration` (no cliente):
1. Gera o par RSA-OAEP e o par RSA-PSS (`crypto.subtle.generateKey`).
2. Exporta as públicas (spki) e as privadas (pkcs8).
3. `protected_private_bundle = AES-256-GCM(symmetricKey, { enc: privEncPkcs8, sig: privSigPkcs8 })`.
4. Envia ao servidor, junto do payload zero-knowledge já existente:
   `public_enc_key`, `public_sig_key`, `protected_private_bundle`, `private_bundle_iv`.
5. Re-importa as privadas como não-extraíveis para a sessão.

## 4. Login — as privadas destravam

Depois de destravar a symmetric key (fluxo já existente), o cliente baixa o
`protected_private_bundle` (devolvido pelo `/login`) e chama `decryptPrivateKeys`: decifra o bundle
com a symmetric key e importa as duas privadas em memória. Refresh apaga tudo (só em RAM).

## 5. Enviar um compartilhamento (Ana → Bob)

```
ANA (cliente)                                   SERVIDOR            BOB (cliente)
─────────────                                   ────────            ─────────────
1. destrava o item (tem o plaintext)
2. GET pubkeys do Bob + calcula FINGERPRINT ◄── guarda pubkeys
   (confere o fingerprint fora de banda)
3. itemKey = 32 bytes aleatórios
   blob = AES-256-GCM(itemKey, item)
   wrapped_key = RSA-OAEP(pub_enc_bob, itemKey)
   signature   = RSA-PSS(sig_priv_ana,
                 {blob, iv, wrapped_key, from, to})
4. POST /shares {to, blob, iv,               ──► guarda em          ──► 6. GET /shares/incoming
   wrapped_key, signature}                       shared_items            7. verifica signature (pub_sig_ana)
                                                  (só relay)              8. itemKey = RSA-OAEP_dec(enc_priv_bob, wrapped_key)
                                                                          9. item = AES-256-GCM_dec(itemKey, blob)
                                                                         10. Aceitar (entra no cofre) ou Recusar
```

Detalhe de cada passo (no `CryptoService.createShare`):
- **itemKey por share:** cada compartilhamento usa uma chave AES nova e aleatória. Assim não se
  reutiliza a symmetric key da Ana nem se expõe nada dela.
- **`wrapped_key`:** a itemKey é embrulhada com a **chave pública de encriptação do Bob**. Só a
  privada do Bob desembrulha — nem a Ana nem o servidor conseguem depois.
- **`signature`:** a Ana assina, com a **própria chave de assinatura**, um blob canônico que liga
  `{encrypted_blob, iv, wrapped_key, from, to}`. Isso prova que **foi a Ana** e que ninguém trocou
  o destinatário ou o conteúdo.

## 6. Receber e abrir (Bob)

No `CryptoService.openShare` + `ShareService.listIncoming`:
1. `GET /shares/incoming` devolve, para cada share pendente: o e-mail do remetente, **as duas
   chaves públicas do remetente**, e os campos do cryptograma.
2. **Verifica a assinatura** com a `public_sig_key` do remetente. Se falhar → a UI marca
   **"assinatura inválida — pode ser forjado"** (o servidor pode ter injetado um share falso).
3. **Desembrulha a itemKey** com a **própria** chave privada de encriptação (RSA-OAEP).
4. **Decifra o item** com a itemKey (AES-256-GCM).
5. **Aceitar** ou **Recusar** (ver §8).

## 7. O que o servidor vê (zero-knowledge preservado)

| Campo em `shared_items` | O que o servidor tem | Consegue usar? |
|---|---|---|
| `encrypted_blob` | AES-256-GCM(itemKey, item) | **Não** — não tem a itemKey |
| `wrapped_key` | itemKey embrulhada p/ o Bob (RSA-OAEP) | **Não** — não tem a privada do Bob |
| `signature` | assinatura RSA-PSS da Ana | só serve para o Bob **verificar** |
| chaves públicas | `public_enc_key`, `public_sig_key` | públicas por natureza |

O servidor **faz relay** de blobs: **não decifra** (não tem a privada do destinatário) e **não
forja** (não tem a chave de assinatura do remetente). Zero-knowledge mantido.

## 8. Aceitar / recusar

- **Aceitar:** o cliente re-cifra o plaintext com a **própria** symmetric key e o salva como um
  item normal do cofre (`vault.addItem`); depois marca o share como `accepted`. A partir daí é uma
  **cópia independente** do Bob — a Ana mudar o item dela não muda a cópia dele.
- **Recusar:** marca o share como `rejected`.
- **Autorização:** só o **destinatário** pode aceitar/recusar, e só enquanto estiver `pending`
  (garantido por `UPDATE ... WHERE to_user_id = <jwt> AND status='pending'` no backend).

## 9. Autenticidade e o fingerprint (por que existe)

O servidor **distribui** as chaves públicas — então um servidor malicioso poderia entregar à Ana a
chave pública **do atacante** no lugar da do Bob (substituição de chave) e interceptar o share.
Mitigação: o app mostra o **fingerprint** (`SHA-256(public_enc_key || public_sig_key)`, em hex) do
destinatário no diálogo de compartilhar e do remetente na tela de recebidos. A Ana e o Bob conferem
esse código por **outro canal** (pessoalmente, ligação). É o mesmo problema clássico de
distribuição de chave pública — resolvido por verificação fora de banda.

## 10. Limites honestos (também em CRYPTO.md §8 e THREAT_MODEL.md)

- **Confiança na distribuição de pubkey:** mitigada pelo fingerprint, não eliminada.
- **Autenticidade do remetente:** resolvida pela assinatura RSA-PSS (servidor não forja).
- **Replay:** um share válido poderia ser reenviado (sem nonce/timestamp) — registrado como futuro.
- **Revogação:** depois que o Bob decifrou, não dá para "des-ver" — inerente a compartilhar.
- **Rotação de chaves / forward secrecy:** fora do escopo desta prévia.

## 11. Arquivos e testes

**Etapa 11 — fundação (`171bf67`):**

| Arquivo | Δ | Papel |
|---|---|---|
| `frontend/.../core/crypto.service.ts` | +235 | geração de par de chaves, `createShare`, `openShare`, `decryptPrivateKeys`, `fingerprint` |
| `frontend/.../core/crypto.service.spec.ts` | +104 | 4 testes novos (ida-e-volta, destinatário errado, anti-forja, login recupera chaves) |
| `frontend/.../core/{session,auth,api}.service.ts`, `models.ts` | +119 | propagam privadas + novos endpoints |
| `db/schema.sql` | ~80 | colunas de chave em `usuarios` + tabela `shared_items` |
| `backend/app/blueprints/shares.py` | +160 | pubkeys, `POST /shares`, incoming/outgoing, accept/reject |
| `backend/app/blueprints/auth.py`, `__init__.py`, `tests/` | +33 | register/login guardam+devolvem o material; blueprint registrado; testes de auth |

**Etapa 12 — UI (`c062c63`):**

| Arquivo | Δ | Papel |
|---|---|---|
| `frontend/.../features/share/share.service.ts` | +118 | orquestra lookup, envio, listagem, aceitar/recusar |
| `frontend/.../features/share/share-dialog.ts` | +201 | diálogo de compartilhar (e-mail → fingerprint → confirmar) |
| `frontend/.../features/share/shared-with-me.ts` | +249 | tela `/compartilhados` (verifica, mostra, aceita/recusa) |
| `frontend/.../features/vault/vault-item-card.ts`, `layout/shell.ts`, `app.routes.ts` | +19 | botão "Compartilhar", nav e rota |
| `backend/app/blueprints/shares.py` | +17 | incoming devolve também a pubkey de encriptação do remetente (fingerprint completo) |

**Verificação:** **17 testes de cripto** (13 + 4 de sharing) + **14 backend** verdes; `ng build`
limpo; app inicializa (smoke headless). Fluxo HTTP+Postgres ao vivo depende do Docker (recriar o
volume com o schema novo — ver nota de migrations).


## Como reproduzir os PoCs

```bash
# Dump do banco (com o compose no ar):
sh red-team/db_dump/dump.sh
# ...ou a evidência equivalente, sem Docker:
node red-team/db_dump/generate_evidence.mjs

# Clipboard sniffer:
python red-team/clipboard_sniffer/sniffer.py --duration 20     # terminal 1 (atacante)
python red-team/clipboard_sniffer/simulate_copy.py --clear 0   # sem mitigação: fica no clipboard
python red-team/clipboard_sniffer/simulate_copy.py --clear 4   # com mitigação: some após 4s
```

## Documentos relacionados

[README.md](README.md) · [CRYPTO.md](CRYPTO.md) · [DESIGN.md](DESIGN.md) ·
[THREAT_MODEL.md](THREAT_MODEL.md) · [SLIDES.md](SLIDES.md) ·
[ROTEIRO_APRESENTACAO.md](ROTEIRO_APRESENTACAO.md) · [red-team/](red-team/)
