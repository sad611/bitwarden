# Roteiro de apresentação — Cofre (prévia zero-knowledge)

Roteiro para a defesa. Cada seção traz **o que mostrar**, **o que dizer** (falas curtas que você
pode adaptar) e **detalhe de reserva** para responder à banca. O núcleo é a Seção 5 — a prova de
que um dump do banco é material inútil sem a senha mestra.

> Tempo-alvo: ~8–10 min de fala + demo. Se tiver 5 min, foque nas Seções 4 e 5.

---

## 0. Tese em uma frase

> **O servidor nunca vê a senha mestra nem os dados em claro. Toda a cripto sensível acontece no
> navegador. Um vazamento total do banco entrega só material cifrado ou hasheado — inútil sem a
> senha mestra, que nunca sai do dispositivo do usuário.**

Abra e feche a apresentação com essa frase.

---

## 1. O problema (30s)

**Falar:** "Num gerenciador de senhas comum, o servidor precisa conseguir devolver suas senhas —
então, em algum momento, ele tem como chegar ao plaintext. Isso faz do servidor um alvo: quem
invade o banco, quem tem acesso interno, ou quem recebe uma intimação, chega às senhas de todo
mundo. A pergunta é: dá pra construir um cofre em que **nem o servidor** consegue abrir?"

---

## 2. A ideia: zero-knowledge move a fronteira de confiança (1 min)

**Falar:** "A resposta é sim, e a técnica é *zero-knowledge*. Em vez de proteger o servidor, a
gente tira o segredo dele. Toda a cifra e a derivação de chave acontecem **no cliente** — no
navegador. O servidor vira uma peça 'burra': ele só valida um hash de autenticação, emite um
token e guarda/serve blobs já cifrados. Ele **nunca decifra nada**, porque não tem como."

**Mostrar (slide/diagrama):**

```
   BROWSER (confiável)                     │        SERVIDOR + BANCO (não confiável p/ segredos)
   ─────────────────────────────────────  │  ───────────────────────────────────────────────
   senha mestra ─Argon2id→ MASTER KEY      │
        ├─HKDF→ STRETCH KEY ─cifra→ ┐      │
        └─HKDF→ AUTH KEY            │      │
   SYMMETRIC KEY ─AES-256-GCM→ itens│      │
                                    ▼      ▼
        auth_hash ───────────────────────►  guarda Argon2id(auth_hash)
        protected_symmetric_key ─────────►  guarda o blob cifrado
        blobs dos itens ─────────────────►  guarda os blobs cifrados
   ═══════════════════ FRONTEIRA ZERO-KNOWLEDGE (só cruza dado cifrado/hasheado) ═══════════
```

**Frase de efeito:** "A fronteira de confiança deixa de ser o servidor e passa a ser o navegador
mais a força da senha mestra."

---

## 3. Arquitetura de chaves — o coração (1–2 min)

Isto é o que a banca mais gosta de cutucar. Vale decorar. (Referência no repositório:
`CRYPTO.md` e `frontend/src/app/core/crypto.service.ts`.)

Existem **dois derivados distintos** da senha mestra — não confundir:

1. **senha mestra + salt** → **Argon2id** (m=64 MiB, t=3, p=4) → **MASTER KEY** (32 bytes).
   Cara de propósito. Nunca sai do navegador.
2. **MASTER KEY** → **HKDF-SHA256** com o contexto `"…stretch-key"` → **STRETCH KEY** →
   cifra/decifra a **SYMMETRIC KEY**.
3. **MASTER KEY** → **HKDF-SHA256** com o contexto `"…auth-hash"` → **AUTH KEY** → é o **único**
   derivado que vai para o servidor (como `auth_hash`).
4. **SYMMETRIC KEY** (32 bytes aleatórios, criada no cadastro) → **AES-256-GCM**, IV único por
   item → cifra os itens do cofre.

**Ponto-chave para a banca — *domain separation*:** a chave que **cifra o cofre** (stretch key) e
a chave que **autentica** (auth key) saem da mesma master key, mas por **contextos HKDF
diferentes**. Como HKDF é uma função pseudoaleatória, conhecer uma **não revela** a outra nem a
master key. Consequência: mesmo que o `auth_hash` vaze, ele **não abre o cofre**.

---

## 3.1 · Deixando os termos claros (senha × chave mestra × symmetric key)

Esta seção resolve as confusões mais comuns. Vale ler antes da demo.

### Glossário (os nomes que se parecem, mas são coisas diferentes)

| Nome | O que é | Vem de quê | É guardado? |
|---|---|---|---|
| **Senha mestra** | O texto que você digita | Da sua cabeça | **Nunca** guardada |
| **Chave mestra** (master key) | 32 bytes **calculados** da senha | `Argon2id(senha, salt)` | **Nunca** guardada |
| **Stretch key** / **Auth key** | Derivadas da chave mestra | `HKDF(chave mestra)` | Efêmeras (só na RAM) |
| **Symmetric key** | 32 bytes **aleatórios** que cifram os itens | Sorteada no cadastro | Guardada **cifrada** no servidor |

> A confusão mais comum: **"chave mestra" não é a senha**. A senha é a *entrada*; a chave mestra é
> o *resultado* de passar a senha pelo Argon2id. Nenhuma das duas fica armazenada.

### As perguntas, direto ao ponto

**1. A chave mestra é a senha?**
Não. A senha é o que você digita. A chave mestra são 32 bytes = `Argon2id(senha, salt)`. Uma gera
a outra, mas não são a mesma coisa.

**2. A senha (ou a chave mestra) é armazenada no banco?**
Não — nenhuma das duas, em lugar nenhum. O banco guarda só o `auth_hash`, que é
`Argon2id(auth key)`: um hash de **mão única**, derivado da chave mestra. Ele serve para o servidor
**conferir** a senha sem nunca saber qual é.

**3. Se nada da senha é guardado, como funciona o login?**
Igual a um login normal — guardar hash, conferir hash — só que o "que" conferido é um valor
*derivado*, e a senha nunca trafega:
  1. O cliente pede ao servidor o `salt` + `kdf_params` (não são segredo).
  2. Você digita a senha → `Argon2id(senha, salt)` → **chave mestra** → `HKDF` → **auth key**.
  3. O cliente envia essa auth key (o `auth_hash`) ao servidor.
  4. O servidor compara `Argon2id(auth_hash recebido)` com o que guardou, em **tempo constante**.
     Bateu → senha correta → emite um **JWT** (token da sessão).
  5. No mesmo login, o servidor devolve o `protected_symmetric_key` para o cliente destravar o
     cofre (ver pergunta 5).

**4. Como a symmetric key é gerada?**
No **cadastro**, dentro do navegador: 32 bytes **aleatórios** do gerador seguro do browser
(`crypto.getRandomValues`). Repare: ela **não** vem da senha — é sorteada. Em seguida o cliente a
**cifra** (embrulha) com a stretch key e envia ao servidor **só a versão cifrada**
(`protected_symmetric_key`). *(Por que aleatória e não derivada da senha? Assim dá para trocar a
senha no futuro sem re-cifrar o cofre inteiro: basta re-embrulhar a mesma symmetric key com a nova
stretch key.)*

**5. Para decifrar no front, uso a symmetric key ou a senha mestra?**
A **symmetric key**. A senha mestra serve só para **destravar** a symmetric key, uma vez por
sessão. Quem decifra item por item é a symmetric key. A cadeia é:

```
senha mestra ─Argon2id→ chave mestra ─HKDF→ stretch key ─(desembrulha)→ SYMMETRIC KEY ─decifra→ itens
```

### As DUAS Argon2id — não confundir (pergunta clássica de banca)

Tem **duas** Argon2id no sistema, e elas **não são a mesma**. Só uma é "sempre igual".

- **Argon2id nº 1 — no cliente:** `Argon2id(senha, salt do usuário)` → **chave mestra**. É
  **determinística** — sempre a mesma para a mesma senha + salt. *Tem* que ser, senão você não
  conseguiria re-derivar a chave e reabrir o cofre. O salt é **fixo por conta** (guardado no banco,
  buscado no prelogin). Essa chave mestra **nunca vai ao servidor**.
- **Argon2id nº 2 — no servidor:** o cliente manda o `auth_hash` (que é o **HKDF** da chave mestra,
  não a Argon2id nº 1 crua). O servidor roda **outra** Argon2id por cima, com **salt aleatório
  próprio**, e guarda isso na coluna `auth_hash`. É **não determinística** (salt aleatório muda a
  cada vez); o login usa `argon2.verify`, que extrai o salt de dentro do hash guardado.

| | Argon2id nº 1 (cliente) | Argon2id nº 2 (servidor) |
|---|---|---|
| Entrada | senha + **salt do usuário** | `auth_hash` recebido + **salt aleatório** |
| Salt | fixo por conta | aleatório por hash |
| Saída | **chave mestra** (32 bytes) | string PHC na coluna `auth_hash` |
| Sempre a mesma? | **Sim** | **Não** |
| Vai pro banco? | **Nunca** | Sim |
| Papel | derivar a chave do cofre (cara) | guardar a credencial com segurança |

```
senha ─Argon2id nº1 (salt fixo)→ chave mestra ─HKDF→ auth key (= auth_hash enviado)
                                                         │
                                    servidor: Argon2id nº2 (salt aleatório) → guardado no banco
```

**Então o Argon2id do banco é o mesmo gerado no cliente?** Não. O banco guarda a nº 2 (servidor,
salt aleatório, sobre o `auth_hash`) — um valor diferente, **duas derivações depois** da nº 1.
**Por que duas?** A nº 1 encarece adivinhar a senha para chegar à chave do cofre. A nº 2 é higiene
de armazenamento: o `auth_hash` é uma credencial, então nem ele fica exposto num dump.

### Os dois fluxos, lado a lado

**Cadastro — é aqui que a symmetric key nasce:**
1. Você escolhe a senha; o navegador sorteia um `salt`.
2. `Argon2id(senha, salt)` → **chave mestra**.
3. `HKDF(chave mestra)` → **stretch key** e **auth key**.
4. Navegador **sorteia** a **symmetric key** (32 bytes aleatórios).
5. Embrulha a symmetric key com a stretch key → `protected_symmetric_key`.
6. Envia ao servidor **só**: email, salt, params, `auth_hash`, `protected_symmetric_key`, iv.
   (Sem senha, sem chave mestra, sem symmetric key em claro.)
7. Servidor guarda `Argon2id(auth_hash)` e o blob cifrado.

**Login — a senha não está guardada, então o servidor "confere" assim:**
1. Cliente pega `salt`+`params` no servidor (prelogin).
2. Re-deriva no navegador: senha → chave mestra → auth key.
3. Envia o `auth_hash`; servidor confere contra o `Argon2id` guardado (tempo constante) → JWT.
4. Servidor devolve `protected_symmetric_key`; cliente **desembrulha** com a stretch key →
   **symmetric key na RAM** → decifra os itens conforme você abre.

### Quem faz o quê (mapa rápido)

| Peça | Papel |
|---|---|
| **Argon2id** | senha → chave mestra (caro, memory-hard) |
| **HKDF** | chave mestra → stretch key + auth key (contextos distintos) |
| **auth key / `auth_hash`** | **autenticar** (login) — nunca decifra |
| **stretch key** | **desembrulhar** a symmetric key |
| **symmetric key** | **cifrar/decifrar os itens** do cofre |

---

## 4. Demo ao vivo (2–3 min)

Roteiro passo a passo (detalhe em `README.md`, seção "Como demonstrar a prévia em 5 minutos"):

1. **Criar conta.** Mostre o medidor de força e o estado "derivando chave". **Falar:** "Essa
   espera é o Argon2id rodando no meu navegador. É lento de propósito — encarece a força-bruta."
2. **Adicionar um item** no cofre (ou clicar em *gerar* senha). **Falar:** "Ele já subiu cifrado."
3. **Mostrar o item cifrado → decifrado.** Na lista, o item aparece como um blob. Clique em
   **Desclassificar**: ele revela coluna a coluna. **Falar:** "Isto que vocês veem virar texto
   legível só aconteceu **agora**, **aqui**, no cliente."
4. **Abrir `/prova`.** É a Seção 5 abaixo — o clímax.

---

## 5. A PROVA — "o que isto significa" (o núcleo · 2–3 min)

Abra a tela **`/prova`**. Ela mostra, lado a lado, **o que o servidor vê** (esquerda, opaco e
imutável) e **o que você vê no cliente** (direita). Clique em **Desclassificar no cliente**: só a
coluna da direita revela; a da esquerda **nunca muda** — porque lá o plaintext nunca existiu.

**Falar (a fala central):**
> "Tudo à esquerda é **exatamente** o que está no banco. Nada aqui é plaintext. O `auth_hash` é
> um Argon2id — função de mão única, não volta pra senha. O `protected_symmetric_key` só abre com
> a senha mestra, que nunca chegou ao servidor. E cada item é um blob AES-256-GCM. Um dump
> completo do banco entrega **exatamente isto**: material inútil sem a senha."

Agora o detalhe — destrinche o dump campo a campo.

### 5.1 O que um dump do banco realmente entrega

Cenário de ataque: **o atacante conseguiu leitura total do PostgreSQL** (invasão, backup roubado,
insider, intimação). Ele roda dois `SELECT`. Exemplo representativo do resultado:

```
-- SELECT * FROM usuarios;
 email            | kdf_salt (bytea)   | kdf_params                       | auth_hash                                              | protected_symmetric_key (bytea)         | symmetric_key_iv
------------------+--------------------+----------------------------------+--------------------------------------------------------+-----------------------------------------+------------------
 ana@exemplo.com  | \x9f2a…c41d (16B)  | {"m":65536,"t":3,"p":4,"v":19}   | $argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$Rk9…9tZ2s    | \x7e08b6…a1c4 (48B: 32 cifra + 16 tag)  | \x1a2b…7c (12B)

-- SELECT id, tipo, encrypted_blob, iv FROM vault_items;
 id | tipo  | encrypted_blob (bytea)                          | iv (bytea)
----+-------+-------------------------------------------------+-------------------
  1 | login | \x83c1e0…14f7  (ciphertext AES-256-GCM || tag)  | \x4d9a…02 (12B)
```

> Os valores acima são ilustrativos. Na demo, o dump **real** sai dos comandos `psql` do README ou
> da própria coluna esquerda de `/prova` — bate exatamente com isto.

Agora, campo por campo — **é isso que você vai explicar em detalhe**:

| Campo no banco | O que é | É segredo? | Serve pra abrir o cofre? |
|---|---|---|---|
| `email` | Identificador de login | Não (dado pessoal) | Não |
| `kdf_salt` | Salt do Argon2id do usuário | **Não** — salt é público por natureza | Não |
| `kdf_params` | Parâmetros do KDF (m, t, p) | Não | Não |
| `auth_hash` | **Argon2id** sobre a auth key derivada | Irreversível | **Não** |
| `protected_symmetric_key` | Symmetric key **cifrada** (AES-256-GCM) sob a stretch key | Cifrado | **Não, sem a senha mestra** |
| `symmetric_key_iv` | IV do wrap acima | Não | Não |
| `encrypted_blob` | O item **cifrado** (AES-256-GCM) | Cifrado | **Não, sem a symmetric key** |
| `iv` | IV único por item | Não | Não |

### 5.2 `auth_hash` — Argon2id, mão única

**O que é:** o cliente deriva uma **auth key** (`HKDF(master key, "auth-hash")`) e envia isso ao
servidor. O servidor **não guarda** esse valor cru: ele guarda `Argon2id(auth key)` — a string no
formato PHC (`$argon2id$v=19$m=65536,t=3,p=4$…`).

**Por que é inútil no dump:**
- **Argon2id é função de mão única.** Não existe operação inversa que devolva a entrada. Do
  `auth_hash` no banco você **não** recupera a auth key, muito menos a master key ou a senha.
- Mesmo que o atacante tivesse a auth key crua (não tem — o banco só tem o Argon2id dela), ela
  **não decifra o cofre**: a chave de cifra vem de um contexto HKDF **diferente** (domain
  separation). Autenticar ≠ decifrar.
- Para "quebrar", o atacante só tem uma saída: **adivinhar a senha mestra** e rodar todo o
  pipeline (`Argon2id → HKDF → Argon2id`) por tentativa, comparando com o `auth_hash`. Argon2id é
  **memory-hard** (64 MiB por tentativa) — isso torna o ataque em escala caríssimo e não
  paralelizável de graça em GPU/ASIC.

**Falar:** "Esse campo é um Argon2id. Não tem volta. A única coisa que o atacante pode fazer é
chutar a senha e reconstruir tudo do zero, pagando 64 MiB de memória por chute."

### 5.3 `protected_symmetric_key` — só abre com a senha mestra

**O que é:** a **symmetric key** (a chave que cifra os itens) é gerada aleatoriamente no cadastro
e guardada **cifrada** — `AES-256-GCM(stretch key, symmetric key)`. A stretch key vem de
`HKDF(master key)`, e a master key vem de `Argon2id(senha mestra, salt)`.

**Por que é inútil no dump:**
- Para desembrulhar, precisa da **stretch key** ⇐ **master key** ⇐ **senha mestra**. O servidor
  **nunca** teve nenhuma das três. Ele só tem o ciphertext.
- Sem a chave, AES-256-GCM não é decifrável. E o **tag de autenticação** do GCM ainda detecta
  qualquer adulteração — nem adianta tentar mexer no blob.
- Ou seja: `protected_symmetric_key` é, para o servidor, um punhado de bytes opacos. Ele só
  "abre" dentro do navegador, **depois** que o usuário redigita a senha e re-deriva a master key.

**Falar:** "Essa é a chave-mestra do cofre — mas guardada cifrada. Ela só destrava com a senha
mestra, e a senha mestra nunca chegou aqui. O servidor não tem como abrir isto."

### 5.4 `encrypted_blob` — os itens do cofre

**O que é:** cada item (título, usuário, senha) é serializado e cifrado com **AES-256-GCM** usando
a symmetric key, com **IV único por item**. O que fica no banco é `ciphertext || tag`.

**Por que é inútil no dump:** decifrar exige a symmetric key — que só existe desembrulhando o
`protected_symmetric_key` (Seção 5.3), que exige a senha mestra. Blob sem chave é ruído.

### 5.5 Salts, IVs e params — por que expô-los não é problema

A banca pode perguntar: "e o salt, o IV, os parâmetros ficam à vista?" Sim — **e isso é correto**:
- **Salt e IV não são segredos.** A função deles é **unicidade**, não sigilo: o salt garante que
  senhas iguais gerem chaves diferentes (impede *rainbow tables*); o IV garante que cifrar o mesmo
  texto duas vezes dê blobs diferentes. Eles precisam estar disponíveis para **re-derivar** e
  **decifrar** no cliente. Expô-los não enfraquece nada.
- **kdf_params** ficam guardados por usuário justamente para poder **aumentar o custo no futuro**
  sem quebrar contas antigas.

### 5.6 Conclusão do dump — para onde foi a superfície de ataque

**Falar (fechamento da prova):**
> "Juntando tudo: um dump completo do banco entrega e-mails, salts, IVs e parâmetros (que não são
> segredo), mais um Argon2id irreversível e um monte de AES-256-GCM. Nada disso abre o cofre. O
> atacante não tem um alvo no servidor — o único caminho que sobrou é **adivinhar a senha mestra
> de cada usuário**, e cada tentativa custa dois Argon2id memory-hard. A segurança deixou de
> depender de o servidor ser inviolável e passou a depender da **força da senha mestra**. Isso é o
> zero-knowledge: a superfície de ataque foi movida do servidor para o cliente."

---

## 6. Perguntas prováveis da banca (Q&A preparado)

**"E se o atacante capturar o `auth_hash` na rede?"**
Ele consegue **se autenticar** (o auth_hash funciona como credencial), mas **não decifrar** o
cofre — a chave de cifra vem de outro contexto HKDF (domain separation). Além disso, o tráfego é
HTTPS. Rate-limiting e proteção a replay estão listados como trabalho futuro.

**"Então a segurança toda depende da senha do usuário?"**
Em grande parte, sim — e é por isso que o Argon2id (64 MiB, memory-hard) e o medidor de força
existem: encarecer a força-bruta e empurrar o usuário para senhas fortes. Zero-knowledge não faz
mágica com senha fraca; ele garante que **só** a senha protege o cofre, e a torna cara de atacar.

**"O servidor não poderia mandar um JavaScript malicioso e roubar a senha no cliente?"**
Verdade — num app web, o servidor entrega o código do cliente, então um servidor comprometido é o
elo fraco (o mesmo vale para XSS/keylogger). Está registrado como limitação. Mitigações de um
produto real: SRI, CSP forte, e idealmente cliente nativo/extensão com código auditável.

**"Por que Argon2id e não bcrypt/PBKDF2?"**
Argon2id é **memory-hard**: além de tempo, exige memória (aqui 64 MiB por tentativa), o que
neutraliza a vantagem de GPUs/ASICs no ataque offline. Venceu a Password Hashing Competition.

**"Por que dois derivados (auth key e stretch key) em vez de um?"**
Domain separation. Se fosse a mesma chave, vazar o auth_hash (que trafega) comprometeria a cifra.
Com contextos HKDF distintos, o que autentica não é o que cifra.

**"Como vocês provam que o servidor não guarda plaintext?"**
Três formas: (1) o schema (`db/schema.sql`) não tem coluna de plaintext e comenta o porquê de
cada campo; (2) o backend não tem nenhuma rotina de decifragem — o endpoint de auditoria
(`/api/audit/server-view`) devolve os bytes crus; (3) o teste automatizado verifica que o payload
de cadastro só contém os campos permitidos e que o auth_hash **não** desembrulha a symmetric key.

---

## 7. Limitações honestas (o que fica para a versão completa)

Mostrar que você conhece o escopo conta pontos:
- **Cliente como elo fraco:** XSS/keylogger/JS malicioso servido pelo servidor (hardening de
  CSP/SRI é futuro).
- **Sem rate-limiting / anti-brute-force** no login; sem proteção a replay do auth_hash.
- **Sem recuperação de conta:** esquecer a senha mestra = cofre irrecuperável (é o preço do
  zero-knowledge — e é intencional).
- **Fora do escopo desta prévia:** 2FA/TOTP, Have I Been Pwned, compartilhamento assimétrico,
  MITM/pinning, e os módulos de ataque (dump formalizado + clipboard sniffer).

---

## 8. Colinha de falas (uma linha por momento)

| Momento | Fala |
|---|---|
| Abertura | "Dá pra construir um cofre que nem o próprio servidor consegue abrir? Dá — e é isso aqui." |
| Derivando chave | "Essa espera é o Argon2id rodando no meu navegador. Lento de propósito." |
| Item cifrado→decifrado | "Isso só virou texto legível agora, aqui, no cliente." |
| Abrir `/prova` | "Esquerda: o que o banco vê. Direita: o que eu vejo. Vou desclassificar só no cliente." |
| Sobre o auth_hash | "Argon2id. Mão única. Não volta pra senha." |
| Sobre a protected key | "A chave do cofre, mas cifrada. Só abre com a senha mestra — que nunca chegou ao servidor." |
| Fechamento | "Um dump do banco inteiro é material inútil sem a senha. A superfície de ataque saiu do servidor e foi para a senha mestra do usuário." |

---

## Apêndice — bullets prontos para slides

**Slide "A prova":**
- Dump completo do banco = e-mails + salts/IVs/params (públicos) + `auth_hash` (Argon2id, mão
  única) + blobs AES-256-GCM.
- `auth_hash`: irreversível; nem autentica-para-decifrar (domain separation).
- `protected_symmetric_key`: AES-GCM sob a stretch key ⇐ master key ⇐ **senha mestra** (nunca no
  servidor).
- `encrypted_blob`: item AES-256-GCM, IV único, tag de integridade.
- Salt/IV/params **não são segredos** — servem para unicidade, não sigilo.
- Resultado: **inútil sem a senha.** Superfície de ataque movida do servidor → senha mestra.
