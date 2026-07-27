# 02 — Ataque: clipboard sniffer + mitigação

**Cenário.** Diferente do dump do banco, aqui o alvo é o **cliente**. Um programa malicioso já
roda na máquina do usuário (um sniffer de clipboard, primo do keylogger). Quando o usuário clica
em **Copiar senha** no cofre, a senha em claro passa pela área de transferência do sistema — e
qualquer processo local consegue lê-la.

Isto é importante para a defesa: o zero-knowledge protege o **servidor** e o **trânsito**, mas
**não** protege contra um cliente já comprometido. Esta etapa demonstra o ataque, implementa uma
**mitigação** (limpar o clipboard automaticamente) e é **honesta** sobre o que a mitigação resolve
e o que não resolve.

**Escopo/ética.** PoC roda **somente** localmente, contra a própria app. Ver [README.md](README.md).

## O ataque — `clipboard_sniffer/sniffer.py`

~40 linhas, Python stdlib (sem instalar nada). Fica lendo a área de transferência e registra o que
aparece, sinalizando o que "parece senha".

```bash
python red-team/clipboard_sniffer/sniffer.py
```

## A mitigação (frontend)

No [`vault-item-card.ts`](../frontend/src/app/features/vault/vault-item-card.ts), ao copiar uma
senha o app agora:
1. avisa que a senha **será apagada** da área de transferência em `N` segundos
   (`CLIPBOARD_CLEAR_SECONDS = 15`, configurável); e
2. **limpa** o clipboard automaticamente após esse tempo (`navigator.clipboard.writeText('')`),
   mostrando "Área de transferência limpa".

## Evidência (execução real)

Como o app completo exige Docker/Postgres (indisponível aqui), o "Copiar senha" foi reproduzido
por [`simulate_copy.py`](clipboard_sniffer/simulate_copy.py), que escreve no clipboard do Windows
de forma **persistente** (API nativa, igual a um navegador) e, com a mitigação, limpa após `N`
segundos — exatamente o que o frontend faz. O sniffer é o `sniffer.py` real.

### ANTES da mitigação — a senha é capturada **e fica lá**

```
[SEM] senha copiada (persistente): 'Gh!7xQ2$wZ9pL#4k'
[SEM] mitigacao DESLIGADA: a senha PERMANECE no clipboard apos o processo sair.
--- sniffer ---
[08:17:05] capturado (16 chars): 'Gh!7xQ2$wZ9pL#4k'   <== PARECE SENHA (capturada!)
[sniffer] fim. valores capturados: 1
--- estado final do clipboard ---
Gh!7xQ2$wZ9pL#4k
```

O sniffer capturou a senha **e** ela continuou na área de transferência mesmo depois do "copiar" —
disponível para qualquer app que colar depois, para o histórico de clipboard, etc.

### DEPOIS da mitigação — capturada na janela, mas **apagada** em seguida

```
[COM] senha copiada (persistente): 'Zx#9mK2!qR7wT$5v'
[COM] mitigacao LIGADA: limpando o clipboard em 4s...
[COM] clipboard limpo.
--- sniffer ---
[08:17:25] capturado (16 chars): 'Zx#9mK2!qR7wT$5v'   <== PARECE SENHA (capturada!)
[08:17:29] clipboard limpo/vazio
[sniffer] fim. valores capturados: 1
--- estado final do clipboard ---
CLIPBOARD VAZIO
```

*(demo usou `--clear 4` por brevidade; o app usa 15 s por padrão.)*

O sniffer viu a senha aparecer **e depois some** (`clipboard limpo/vazio`); ao final, a área de
transferência está **vazia**.

## Análise honesta — o que a mitigação resolve (e o que não)

- **Não resolve:** um sniffer **ativo em tempo real** captura a senha **na janela** entre o copiar
  e a limpeza — como se vê acima, ele pegou a senha nos **dois** casos. Contra um cliente já
  comprometido (malware/keylogger/sniffer rodando), **nenhuma** limpeza de clipboard salva aquele
  segredo específico. Isso é intrínseco: se o atacante já está no cliente, o modelo zero-knowledge
  não promete protegê-lo (ver [THREAT_MODEL.md](../THREAT_MODEL.md), "cliente como elo fraco").
- **Resolve (defesa em profundidade):** a senha **não fica parada** no clipboard. Isso derrota os
  vetores **passivos/tardios**, que são os mais comuns: o **gerenciador/histórico de clipboard**
  do SO, um app que **cola depois** sem querer, um print/compartilhamento de tela minutos depois,
  ou um sniffer que só faz *snapshot* periódico. Encolher a janela de exposição de "indefinida"
  para "`N` segundos" é uma redução de risco real e barata.

**Conclusão:** a limpeza automática é uma mitigação **de janela de exposição**, honesta sobre seus
limites. O elo forte continua sendo o servidor (zero-knowledge); o elo a endurecer continua sendo
o cliente — e as próximas defesas dele (CSP/SRI contra XSS, cliente nativo, etc.) estão no modelo
de ameaças como trabalho futuro.

## Como reproduzir

```bash
# terminal 1 — o "atacante"
python red-team/clipboard_sniffer/sniffer.py --duration 12

# terminal 2 — o "app" copiando (sem mitigação):
python red-team/clipboard_sniffer/simulate_copy.py --label SEM --clear 0
# ...e com a mitigação (limpa após 4s):
python red-team/clipboard_sniffer/simulate_copy.py --label COM --clear 4
```
