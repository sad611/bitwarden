# Prompts para Claude Code — Prévia do Gerenciador Zero-Knowledge

Dois prompts sequenciais. O **Prompt 1** entrega a fatia vertical mínima (cadastro/login zero-knowledge + um item de cofre + a prova do dump), agora com uma direção de UI completa e deliberada — nada de aparência "gerada por IA". O **Prompt 2** complementa com o gancho de ataque (dump vs. cofre + clipboard sniffer) e o polimento pra apresentação.

Rode o Prompt 1 até o build passar e o commit final existir. Só então rode o Prompt 2 na mesma sessão/repositório.

---

## Prompt 1 — Fatia vertical zero-knowledge

```
Você é um engenheiro sênior de segurança e full-stack. Vamos construir a PRÉVIA de um
gerenciador de senhas zero-knowledge (estilo Bitwarden) para um projeto acadêmico de
Segurança Computacional. O objetivo desta prévia NÃO é um CRUD completo — é PROVAR a
fronteira criptográfica: toda cripto sensível acontece no cliente, e o servidor/banco
nunca veem plaintext nem a master key.

## Stack obrigatória
- Frontend: Angular (standalone components + signals). Cripto no cliente via Web Crypto API.
  Argon2id no browser via WASM (hash-wasm ou argon2-browser).
- Backend: Flask (Python). API "burra" — apenas valida hash de autenticação, emite JWT,
  e guarda/serve blobs já cifrados. NUNCA decifra nada.
- Banco: PostgreSQL. Blobs cifrados como bytea.

## Direção de UI (OBRIGATÓRIA — leia antes de escrever qualquer componente)
Este projeto será apresentado a uma banca acadêmica de segurança. A UI precisa transmitir
rigor e intencionalidade — NÃO pode parecer "gerada por IA". Trate-se como o design lead de um
estúdio que dá a cada cliente uma identidade que não poderia ser confundida com nenhuma outra.

### O que EVITAR (tells de UI genérica — não use)
- Fundo creme (~#F4F1EA) com serifada de alto contraste e acento terracota/argila (~#D97757).
  Esse é literalmente o acento da Claude — num projeto seu ele denuncia "IA".
- Fundo quase-preto com um único acento verde-limão ou vermelhão.
- Layout "jornal": réguas de 1px, border-radius zero, colunas densas.
- Cards genéricos com sombra suave + gradiente + emoji de cadeado. Nada de emojis como ícones.
- Números decorativos 01/02/03 que não representam uma sequência real.
- Cópia de marketing vazia ("Secure. Simple. Powerful."). Escreva do lado do usuário.

### Direção deliberada para ESTE produto
O assunto é criptografia zero-knowledge — o mundo dele é feito de blobs, chaves, cifra,
derivação, opacidade proposital. Deixe a estética nascer daí. Antes de codar, escolha e
registre em CRYPTO.md (ou num DESIGN.md) um sistema de tokens compacto:

- **Paleta**: 4–6 hex nomeados, derivados do tema "cofre/cifra" — pense em algo técnico e
  sóbrio (ex.: superfícies escuras profundas OU um claro clínico de alto rigor), com UM acento
  usado com disciplina para estados de "destravado/decifrado". Fuja dos três clusters acima.
- **Tipografia**: pareie 2+ famílias com intenção. Uma display com personalidade usada com
  restrição, uma de corpo legível, e uma MONOESPAÇADA para dados sensíveis — blobs cifrados,
  IVs, hashes, hex de chaves. A monoespaçada é central aqui, não acessório: ela é o que faz o
  "dado cifrado" parecer dado cifrado.
- **Layout**: escala de tipos clara, espaçamento preciso. Minimalismo exige precisão em
  spacing/type/detalhe — não é desculpa para ser sem graça.
- **Elemento-assinatura**: UMA coisa memorável que encarna o conceito. Sugestão forte (adapte
  se tiver ideia melhor): a **transição visível cifrado→decifrado**. Um item do cofre mostrado
  primeiro como blob monoespaçado ilegível que, ao destravar, faz uma micro-animação
  (respeitando prefers-reduced-motion) revelando o plaintext. Isso torna a fronteira
  zero-knowledge TANGÍVEL na tela — é o que a banca vai lembrar.

### Piso de qualidade (sempre)
Responsivo até mobile; foco de teclado visível; prefers-reduced-motion respeitado; contraste
AA. Gaste ousadia só no elemento-assinatura e mantenha o resto quieto e disciplinado.

### Cópia
Escreva do lado do usuário, voz ativa, sentence case, sem enfeite. O botão diz exatamente o
que faz ("Destravar cofre", não "Submit"). Estados vazios e de erro dão direção, não humor:
diga o que aconteceu e como resolver, na voz da interface.

## Regras de processo (OBRIGATÓRIAS — não pule nenhuma)
1. Crie e mantenha um arquivo PROGRESS.md na raiz. Antes de cada etapa, escreva o plano;
   depois de cada etapa, marque o que foi concluído e o que falta. Atualize SEMPRE.
2. Faça um checkpoint git (commit) ao fim de cada etapa numerada abaixo, com mensagem
   descritiva. Nunca agrupe várias etapas num commit só.
3. GATE de verificação: ao fim de cada etapa, o projeto DEVE buildar/rodar sem erros
   (backend sobe, frontend compila). Se quebrar, conserte antes de commitar. Não avance
   com build quebrado.
4. Documente as decisões criptográficas em um arquivo CRYPTO.md conforme implementa.

## Arquitetura criptográfica (o coração — implemente exatamente assim)
Existem DOIS derivados distintos da master password. Não os confunda:

- master password + salt do usuário → Argon2id → MASTER KEY (32 bytes)
- MASTER KEY → HKDF → STRETCH KEY → cifra/decifra a SYMMETRIC KEY (gerada aleatoriamente
  no cadastro). A symmetric key protegida ("protected_symmetric_key") é o que fica no banco.
- SYMMETRIC KEY → cifra/decifra os itens do cofre com AES-256-GCM (IV único por item).
- master password → derivação SEPARADA (ex.: Argon2id/PBKDF sobre a master key com contexto
  diferente) → AUTH HASH. SÓ o auth hash vai para o servidor. Nunca a master key, nunca a
  master password, nunca a symmetric key em claro.

O servidor armazena o auth hash com seu próprio Argon2id (params m=65536, t=3, p=4) e compara
em tempo constante. A master key e a symmetric key JAMAIS saem do browser.

## Etapas (siga em ordem, commit + gate ao fim de cada uma)

ETAPA 0 — Scaffold
- Monorepo com /backend (Flask), /frontend (Angular), /db (schema.sql), PROGRESS.md, CRYPTO.md.
- docker-compose para o PostgreSQL (facilita a demo). README com como subir tudo.

ETAPA 1 — Schema do banco
- Tabela usuarios: id, email, kdf_salt, kdf_params (jsonb), auth_hash, protected_symmetric_key,
  symmetric_key_iv, created_at.
- Tabela vault_items: id, user_id (fk), tipo, encrypted_blob (bytea), iv, created_at, updated_at.
- Sem nenhuma coluna de plaintext em lugar nenhum. Comente no schema.sql por que cada campo existe.

ETAPA 2 — Sistema de design (GATE de design, antes de qualquer componente visual)
- Crie DESIGN.md com o sistema de tokens definido na seção "Direção de UI": paleta (4–6 hex
  nomeados), tipografia (display + corpo + monoespaçada, com fontes reais escolhidas e a escala
  de tamanhos/pesos), princípios de layout e o elemento-assinatura.
- ANTES de codar, revise o plano contra os "tells" da seção de UI: se qualquer parte parece o
  default que você geraria pra qualquer app, revise e escreva no DESIGN.md o que mudou e por quê.
- Implemente os tokens como CSS custom properties / theme do Angular (cores, tipos, espaçamento,
  radius, sombras) num único lugar. TODOS os componentes seguintes consomem esses tokens —
  nada de cores/tamanhos hardcoded espalhados. Cuidado com especificidade de seletores CSS
  (evite .section vs .cta se anulando em paddings/margins).
- Monte uma rota /styleguide efêmera mostrando os tokens (amostras de cor, escala de tipo,
  botões, inputs, o estado cifrado→decifrado) pra validar a identidade antes de aplicar nas telas.

ETAPA 3 — Cripto do cliente (Angular service)
- CryptoService com: deriveMasterKey (Argon2id/WASM), deriveStretchKey (HKDF),
  deriveAuthHash, generateSymmetricKey, wrap/unwrap da symmetric key, encryptItem/decryptItem
  (AES-GCM). Cubra com testes unitários simples (ida e volta de cifra).

ETAPA 4 — Cadastro + login zero-knowledge (com UI real)
- Fluxo de cadastro no cliente: deriva chaves, gera + protege a symmetric key, envia ao backend
  APENAS { email, kdf_salt, kdf_params, auth_hash, protected_symmetric_key, symmetric_key_iv }.
- Login: cliente rederiva master key, recomputa auth hash, envia auth hash; backend valida
  (comparação em tempo constante) e emite JWT; cliente baixa e destrava a symmetric key local.
- Backend persiste. Prove com log/teste que o payload de rede não contém plaintext nem master key.
- UI (seguindo o DESIGN.md, sem placeholders feios):
  * Telas de cadastro e login com layout intencional, não um form centralizado genérico. Use a
    identidade do tema cifra/cofre. Inputs com foco de teclado visível e labels do lado do usuário.
  * Medidor de força da master password em tempo real (integre zxcvbn) — reforça o tema segurança.
  * Estado de "derivando chaves..." explícito: como Argon2id no browser leva um tempo perceptível,
    mostre um indicador honesto ("Derivando sua chave mestra — isto é proposital e caro por
    segurança") em vez de um spinner mudo. Isso vira ponto pedagógico na banca.
  * Erros dão direção ("E-mail ou senha mestra incorretos" / "Não foi possível destravar o
    cofre"), nunca stack traces nem mensagens vagas.

ETAPA 5 — Cofre + item (ida e volta, com o elemento-assinatura)
- Backend: criar item (título + senha), cifrar no cliente com AES-GCM, salvar blob; listar e
  decifrar na tela. Correção cripto é o requisito duro; a UI abaixo é igualmente obrigatória.
- Tela do cofre (aplique o DESIGN.md por completo — esta é a tela que a banca mais olha):
  * Lista de itens do cofre com layout deliberado e hierarquia de tipos clara.
  * ELEMENTO-ASSINATURA: cada item aparece PRIMEIRO em seu estado cifrado — o blob real
    (base64/hex do encrypted_blob) renderizado na fonte monoespaçada, visivelmente ilegível.
    Ao destravar/revelar, uma micro-animação (respeitando prefers-reduced-motion) transiciona
    do blob para o plaintext. Essa transição cifrado→decifrado É a assinatura visual do projeto.
  * Estado de campo de senha copiado com feedback claro (prepare o terreno para a mitigação de
    clipboard do Prompt 2, mas aqui só o "Copiado" bem-feito).
  * Estado vazio do cofre como convite à ação ("Seu cofre está vazio. Adicione seu primeiro
    item — ele será cifrado neste dispositivo antes de sair daqui."), não uma tela morta.
  * Formulário de novo item coerente com a identidade; validação inline com direção.

ETAPA 6 — A PROVA visual (o momento da apresentação)
- Script/endpoint de "auditoria" que faz SELECT em vault_items e retorna o encrypted_blob cru.
- Construa uma tela/painel de demonstração de comparação lado a lado, tratada com o mesmo
  cuidado de design das demais: à esquerda, o que o servidor/banco vê (blobs monoespaçados
  ilegíveis, auth_hash, protected_symmetric_key); à direita, o mesmo item decifrado no cliente.
  O contraste visual entre as duas colunas é o argumento central — desenhe-o com intenção, não
  como um <pre> jogado na tela. Documente no README como reproduzir o contraste ao vivo.

## Fora de escopo desta prévia (NÃO implemente — apenas registre em PROGRESS.md como "futuro")
2FA/TOTP, Have I Been Pwned, sharing assimétrico, recuperação de conta, os módulos de ataque.
(A UI está DENTRO do escopo desta prévia e deve seguir a "Direção de UI" — não é "polimento futuro".)

## Entregável final desta sessão
- Tudo buildando e rodando via docker-compose + comandos do README.
- PROGRESS.md e CRYPTO.md completos.
- Histórico git com um commit por etapa.
- Um roteiro curto no README: "Como demonstrar a prévia em 5 minutos".

Comece criando o PROGRESS.md com o plano das etapas 0–6 e o scaffold da ETAPA 0.
```

---

## Prompt 2 — Gancho de ataque + polimento para apresentação

Rode este **depois** que o Prompt 1 terminou, no mesmo repositório.

```
Continue no mesmo repositório da prévia do gerenciador zero-knowledge. O núcleo cripto
(cadastro/login zero-knowledge + item de cofre + prova do dump) já está pronto e buildando.
Agora vamos adicionar UM gancho de ataque/defesa e polir para a apresentação. Mantenha
TODAS as regras de processo anteriores: PROGRESS.md atualizado, um commit por etapa, e o
GATE de build/run ao fim de cada etapa (nada de avançar com build quebrado).

IMPORTANTE — escopo e ética: todos os PoCs de ataque abaixo rodam SOMENTE contra a própria
aplicação, em ambiente local de teste, e são documentados como demonstração educacional.
Coloque-os em uma pasta separada /red-team com um README deixando isso explícito.

## Etapas

ETAPA 7 — Módulo de ataque: dump do banco (invasão de servidor simulada)
- Formalize a "prova" da ETAPA 6 como um cenário de ataque documentado em /red-team:
  "atacante obtém acesso de leitura ao PostgreSQL". Script que dumpa usuarios + vault_items.
- Documente o resultado: auth_hash é Argon2id (inquebrável por dump), protected_symmetric_key
  é inútil sem a master password, e os itens são blobs AES-GCM ilegíveis. Escreva a conclusão
  em /red-team/01-db-dump.md com a saída real do dump colada como evidência.

ETAPA 8 — Módulo de ataque: clipboard sniffer + mitigação
- PoC curto (Python ou TS, ~20-40 linhas) que fica lendo o clipboard e captura a senha quando
  o usuário usa "copiar senha" no cofre. Salve em /red-team/clipboard_sniffer.
- Implemente a MITIGAÇÃO no frontend: ao copiar uma senha, limpar o clipboard automaticamente
  após N segundos (configurável), e avisar o usuário. Demonstre o sniffer capturando ANTES e
  falhando (ou capturando só lixo) DEPOIS da mitigação.
- Documente ataque + mitigação + evidência em /red-team/02-clipboard.md.

ETAPA 9 — Modelo de ameaças (documento)
- Crie THREAT_MODEL.md usando STRIDE (ou tabela ativo × ameaça × mitigação). Cubra pelo menos:
  dump de banco, servidor/insider comprometido, clipboard, e o cliente como elo fraco
  (keylogger/XSS) — estes últimos marcados como "analisado, mitigação futura".
- Amarre cada ameaça a uma decisão da arquitetura (por que zero-knowledge move a superfície
  de ataque para o cliente).

ETAPA 10 — Polimento de apresentação
- README principal com: visão geral, diagrama ASCII das 3 camadas + fronteira cripto,
  como subir, e o roteiro de demo ao vivo (login → salvar item → dump do banco → sniffer
  antes/depois).
- Um SLIDES.md ou outline curto com a narrativa da prévia: problema → arquitetura
  zero-knowledge → prova (dump) → gancho de ataque → o que vem na versão completa.
- Verifique que a lista de "futuro" em PROGRESS.md está honesta e completa (2FA/TOTP, HIBP,
  sharing assimétrico, MITM/pinning, brute-force/rate-limit, timing attacks, keylogger, XSS/CSP).

## Entregável final
- /red-team com os dois PoCs, seus READMEs e evidências reais coladas.
- THREAT_MODEL.md, README de demo e SLIDES.md.
- Tudo buildando; commit por etapa; PROGRESS.md refletindo o estado real.

Comece atualizando o PROGRESS.md com as etapas 7-10 e execute a ETAPA 7.
```

---

### Notas de uso

- Os prompts assumem que o Claude Code tem acesso de escrita ao repositório e pode subir Docker/Postgres localmente. Se o ambiente dele não tiver Docker, troque a instrução de `docker-compose` por um Postgres local já rodando.
- O **Prompt 1** é deliberadamente rígido na arquitetura de chaves porque é o ponto que mais dá errado — os dois derivados distintos (chave de cifra vs. auth hash) são o que sustenta o zero-knowledge.
- O **Prompt 2** escolhe só dois ataques (dump + clipboard) de propósito: são os de melhor custo-benefício para uma prévia e reaproveitam o que já foi construído. Os demais ficam registrados como escopo futuro, o que demonstra visão de escopo para a banca.
- A direção de UI é intencionalmente prescritiva sobre o que EVITAR (os três clusters de "cara de IA") mas deixa o agente escolher a paleta e as fontes concretas — force um GATE de design (Etapa 2) antes de qualquer componente, para a identidade sair coerente em vez de improvisada tela a tela. O elemento-assinatura (transição cifrado→decifrado) é o que amarra a estética ao conceito de segurança; se você tiver uma ideia melhor de assinatura, troque no prompt antes de rodar.
- As etapas do Prompt 1 foram renumeradas para acomodar o passo de design: agora são 0–6 (o design entra como Etapa 2, empurrando cripto/cadastro/login para 3–4).
