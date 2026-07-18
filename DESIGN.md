# DESIGN — sistema de design do Cofre

Identidade: **"Declassified" — uma sala de redação de dossiês**. Cada segredo é tratado como
uma linha classificada de um dossiê: o servidor, como o arquivo, só guarda a cópia **redigida
(cifrada)**. Decifrar é um ato de **desclassificação** que *você* autoriza — nunca algo que o
sistema faz por você. Isso torna a fronteira zero-knowledge **literal e legível**: o que aparece
redigido na tela É o que o banco guarda.

Registro: rigor institucional, clínico, exato — tinta e carimbo, não brilho e gradiente. Esse é
o tom que uma banca de segurança respeita.

> Este arquivo é o GATE de design da Etapa 2. Nenhum componente visual foi escrito antes de
> fixar estes tokens. Todos os componentes consomem os tokens de `src/styles.css` — nada de
> cor/tamanho hardcoded espalhado.

---

## 1. Revisão contra os "tells" de UI genérica (feita ANTES de codar)

O brief lista três clusters que denunciam "gerado por IA". Revisão explícita de como esta
identidade escapa de cada um:

- **Tell 1 — creme #F4F1EA + serifada de alto contraste + terracota #D97757 (a cara da Claude).**
  Fundo aqui é um **cinza-azulado frio de fotocópia** (`#DDE1E4`), não creme quente. Zero
  terracota — o único acento é um **violeta de hectógrafo** `#5B21B6` (o oposto cromático do
  argila). A display é uma **grotesca** (Archivo), nunca uma serifada literária. Nenhuma
  superfície é papel quente.
- **Tell 2 — quase-preto com um acento verde-limão/vermelhão.** Este é um tema **claro clínico
  de alto rigor**, não um canvas escuro. O acento é violeta, jamais verde-limão; e o vermelho é
  **deliberadamente excluído como acento** (seria o clichê do carimbo "TOP SECRET") — só existe
  como cor funcional de **erro** (`--danger`), nunca decorativa.
- **Tell 3 — layout "jornal": réguas de 1px por tudo, radius 0, colunas densas.** O rigor vem
  de um **grid de datasheet** e numeração hierárquica estilo RFC (§1.2), mas os cantos têm raios
  **assumidos** (10/6/3px), as hairlines são usadas com propósito (contorno de campo, um grid de
  papel milimetrado, marcas de registro nos cantos) e não como ruído, e a leitura respira numa
  **coluna única** generosa em vez de colunas densas.

Tells-bônus também evitados: **sem** card genérico de sombra-suave+gradiente (usamos **sombra
dura de registro deslocado**, `2px 2px 0`, como fotocópias mal-registradas empilhadas); **sem
emoji** de cadeado (o estado de trava é o próprio blob cifrado + o carimbo + o LED de status);
**sem** numerais decorativos 01/02/03 (numeração §RFC real); **sem** slogans vazios (os rótulos
são leituras concretas: KDF, IV, salt, cipher, status).

### Riscos conscientes (do julgamento de design) e como tratamos
- **Semântica de leitor de tela:** o ciphertext fica `aria-hidden`; o estado (redigido→decifrado)
  é anunciado via `aria-live`; o campo tem nome acessível verdadeiro.
- **Disciplina do acento único vs. necessidades reais:** violeta = "desclassificado/autorizado"
  (inclui ações primárias e foco). Erro/destrutivo usa `--danger` (vermelho sério, só funcional).
  Força de senha NÃO vira arco-íris: usa preenchimento em tinta + o tempo-de-quebra do zxcvbn
  como sinal, com o rótulo em `--danger` só quando fraca demais.
- **Sem clichê de dossiê:** Public Sans (não Courier), violeta (não vermelho), cinza-fotocópia
  frio (não pardo/manila), sombra de registro (não drop-shadow borrada). Segurar essa linha é o
  que preserva a vantagem anti-IA.
- **Zero-reflow (enxertado da direção "Reagent"):** o blob cifrado e o plaintext revelado ocupam
  a MESMA caixa monoespaçada de largura fixa — a desclassificação não causa layout shift.

---

## 2. Paleta (tokens `--*`)

6 cores nomeadas + estados funcionais. Contrastes verificados para WCAG AA (texto ≥ 4.5:1).

| Token | Hex | Papel | Contraste |
|---|---|---|---|
| `--photostat` | `#DDE1E4` | Fundo do app — papel de sala de cópia, cinza-azulado frio (não creme). | — |
| `--vellum` | `#F0F2F3` | Superfícies elevadas: cards, campos, painéis, modais. | — |
| `--ink` | `#13171D` | Texto primário **e** a tinta do ciphertext. A mesma tinta que escreve o registro o oculta. | 13.7:1 s/ photostat |
| `--silver-halide` | `#4C555E` | Texto secundário/meta: rótulos, timestamps, IDs; blob cifrado quando travado. | 5.8:1 s/ photostat |
| `--hectograph` | `#5B21B6` | **O acento** — estado decifrado/destravado, ação primária, anel de foco, aresta de autorização. | ~8:1 s/ vellum · 9:1 branco s/ fill |
| `--hectograph-wash` | `#ECE6F7` | Fundo violeta pálido atrás de um segredo recém-decifrado e do chip "DECRYPTED". | ink 14.8:1 |
| `--hectograph-scan` | `#7C3AED` | Tinta mais viva da **linha do scanner** — transitória, elemento **não-textual** apenas. | ~5:1 (gráfico) |
| `--danger` | `#B42318` | **Só funcional:** erro de validação / ação destrutiva. Nunca acento decorativo. | 5.8:1 s/ vellum |
| `--rule` | `rgba(76,85,94,.22)` | Hairlines, contorno de campo, grid de papel milimetrado, marcas de registro. Estrutural. | não-texto |

Regra de ouro do acento: **violeta aparece onde há autoridade do usuário** (decifrado, ação
primária, foco). Sua raridade fora disso é o que faz "decifrado" ser legível num relance.

---

## 3. Tipografia

Três famílias reais, self-hosted via `@fontsource` (sem CDN, funciona offline/Docker):

- **Display — Archivo** (`@fontsource-variable/archivo`, eixo wght). Uma grotesca de caráter
  institucional ("archivo" = arquivo). Títulos de página/seção, títulos de item, o lettering do
  carimbo "DECRYPTED", rótulos de registro. Pesos 500–700; uppercase com tracking `+0.04em` usado
  com parcimônia para carimbos/rótulos. Nunca corpo, nunca serifada.
- **Corpo — Public Sans** (`@fontsource-variable/public-sans`, eixo wght). A tipografia de
  documento do governo federal dos EUA (USWDS) — grotesca neutra, legível, de proveniência
  não-glamourosa que reforça o mundo "dossiê" sem chamar atenção. Todo texto de UI, descrições,
  ajuda, rótulos de formulário. 400/500.
- **Mono — IBM Plex Mono** (`@fontsource/ibm-plex-mono`, 400/500/600). **CENTRAL, não acessório.**
  TODO dado sensível é Plex Mono: blobs cifrados, IVs, salts, params de KDF, hex de chave, hashes
  e qualquer segredo revelado. Sua herança de máquina de escrever IBM faz o ciphertext parecer um
  relatório classificado datilografado; `tabular-nums` + `font-variant-ligatures: none` mantêm o
  hex alinhado e desambíguam `0/O`, `1/l/I`. Também dirige os **eyebrows** (11px uppercase,
  `+0.14em`).

### Escala de tipos (base 16px, razão ~1.2)
| Token | px | Uso | Fonte / peso |
|---|---|---|---|
| `--fs-hero` | 48 | Hero de tela de auth / marca grande | Archivo 700 |
| `--fs-h1` | 33 | Título de página | Archivo 600 |
| `--fs-h2` | 27 | Título de seção | Archivo 600 |
| `--fs-h3` | 22 | Título de item / card | Archivo 600 |
| `--fs-title` | 19 | Subtítulo | Public Sans 600 |
| `--fs-body` | 16 | Corpo | Public Sans 400 |
| `--fs-sm` | 14 | Legenda / meta | Public Sans 400/500 |
| `--fs-eyebrow` | 11 | Eyebrow uppercase (`+0.14em`) | Plex Mono 500 |
| `--fs-mono` | 14 | Dado sensível (ciphertext, IV, hash) | Plex Mono 400/500 |

Line-heights: 1.05 display · 1.55 corpo · 1.5 mono.

---

## 4. Layout, espaçamento, forma

- **Espaçamento** (grid 4px): `--sp-1..8` = 4 · 8 · 12 · 16 · 24 · 32 · 40 · 64. Gap atômico 8px.
- **Raios** (assumidos, entre o jornal-0 e o AI-soft-16): `--r-mark` 3 (aresta de marcador do
  carimbo/blob) · `--r-input` 6 · `--r-card` 10 · `--r-pill` 999 (só chips/LEDs).
- **Elevação** (nada de gradiente/glow difuso): sombra **dura de registro deslocado**
  `--shadow-photostat: 2px 2px 0 rgba(19,23,29,.08)` + borda 1px `--rule`. É o visual de cópias
  fotostáticas empilhadas e mal-registradas — aplicado de forma **uniforme** em todo card para
  ler como sistema intencional, não como algo quebrado.
- **Estrutura**: coluna única de leitura (~640–720px) para o cofre, com um **trilho-instrumento**
  fixo à esquerda (marca + nav + leituras de status/KDF em mono). Vista de detalhe usa grid de
  datasheet: trilho mono de metadados à esquerda + conteúdo à direita.
- **Detalhamento de laboratório**: grid de papel milimetrado de 8px em `--rule` bem tênue atrás
  das superfícies + marcas de registro nos cantos. Atmosfera, nunca divisória estrutural.
- **Numeração**: §RFC real (§1, §1.2) onde há sequência; jamais 01/02/03 decorativo.

### Piso de qualidade (sempre)
Responsivo até mobile (o trilho vira topo); foco de teclado **visível** (anel violeta de 2px);
`prefers-reduced-motion` respeitado; contraste AA. Ousadia gasta só no elemento-assinatura; o
resto fica quieto e disciplinado.

---

## 5. Elemento-assinatura — "a passagem de desclassificação"

A transição **cifrado→decifrado** é a assinatura visual do projeto. Ela concilia a direção
"Declassified" com a exigência do brief de **mostrar o blob real primeiro**:

**Estado TRAVADO.** Cada campo sensível renderiza o `encrypted_blob` **real** (base64/hex do que
está no banco) em IBM Plex Mono, `--silver-halide` sobre `--vellum` — alta entropia, visivelmente
ilegível. Acima, um eyebrow com a leitura cripto concreta: `AES-256-GCM · IV 9f3a…c1`. É um
espécime lacrado — e é exatamente o que o servidor guarda.

**DESTRAVAR** (após a symmetric key destravar de fato no cliente):
1. Uma **linha de scanner** de 1.5px em `--hectograph-scan` varre da esquerda→direita sobre
   ~360ms com `cubic-bezier(.2,.8,.2,1)` — a frente de reação.
2. Atrás da frente, cada caractere **"revela"**: rola por 2–3 glyphs de cipher e assenta no
   caractere verdadeiro do plaintext, coluna a coluna, com stagger ~18ms/glyph (sensação de
   microfilme sendo revelado). Como tudo vive no grid monoespaçado, **zero reflow**.
3. A cor assenta de um leve tom `--hectograph` para `--ink`; entra um chip **"DECRYPTED · verified"**
   (Archivo uppercase, violeta sobre `--hectograph-wash`) com um leve overshoot de escala (uma vez
   por item), e o campo ganha fundo `--hectograph-wash` + aresta de autorização violeta de 3px.
   ("· verified" = o tag GCM autenticou, não só "bytes decifraram" — enxerto da direção "Reagent".)

**RE-TRAVAR / logout** reverte: o plaintext embaralha de volta para cipher, esfria para
`--silver-halide`, o chip some — reforçando que o plaintext é efêmero e só existe no cliente.

**`prefers-reduced-motion`**: sem varredura, sem embaralho, sem overshoot. O campo travado ainda
mostra o cipher real estático; ao destravar faz um **cross-fade** de ≤180ms para o plaintext, com
o chip e a aresta aparecendo instantaneamente. A distinção cifrado×decifrado permanece inequívoca
só por cor + carimbo + aresta.

**Estado persistente**: além do campo, o trilho-instrumento mostra um LED de sessão
**REDIGIDO ↔ DECLASSIFICADO** (nunca emoji de cadeado), para a trava ser legível também na chrome.

---

## 6. Rota de validação — `/styleguide`

Rota efêmera que mostra: amostras de cor (com papéis), a escala de tipos nas três famílias, os
botões (primário/ghost/danger), campos com foco e erro, o eyebrow/leitura cripto, o chip de
carimbo, e uma **demo funcional do estado cifrado→decifrado** (clique para desclassificar). Serve
para bater o olho na identidade **antes** de aplicá-la nas telas.
