# /red-team — PoCs de ataque/defesa (demonstração educacional)

> **Ética e escopo — leia primeiro.**
> Todos os PoCs desta pasta rodam **exclusivamente contra a própria aplicação**, em **ambiente
> local de teste**, com dados de demonstração. São material **educacional** para a defesa
> acadêmica: mostram concretamente onde estão (e onde não estão) as fronteiras de segurança do
> gerenciador zero-knowledge. **Não** use nada aqui contra sistemas, contas ou dados de terceiros.

O objetivo não é "quebrar" o cofre — é **demonstrar** duas coisas:
1. que um ataque ao **servidor/banco** não entrega segredos (o zero-knowledge funciona); e
2. que o **cliente** é o elo a proteger, exibindo um ataque local (clipboard) e uma mitigação —
   sem fingir que a mitigação é uma bala de prata.

## Conteúdo

| Arquivo / pasta | O que é |
|---|---|
| [`01-db-dump.md`](01-db-dump.md) | Cenário "atacante lê o PostgreSQL": conclusão + evidência real |
| [`db_dump/dump.sh`](db_dump/dump.sh) · [`db_dump/dump.ps1`](db_dump/dump.ps1) · [`dump.sql`](db_dump/dump.sql) | Ferramenta de dump (contra o banco local) |
| [`db_dump/generate_evidence.mjs`](db_dump/generate_evidence.mjs) | Gera os bytes reais do banco sem Docker (mesmos algoritmos do app) |
| [`02-clipboard.md`](02-clipboard.md) | Cenário "sniffer de clipboard": ataque, mitigação, evidência |
| [`clipboard_sniffer/`](clipboard_sniffer/) | PoC do sniffer + simulador para a demo antes/depois |

## Como rodar

**Dump do banco** (Etapa 7) — precisa do `docker compose up` no ar:
```bash
sh red-team/db_dump/dump.sh
```
No PowerShell do Windows, use:
```powershell
.\red-team\db_dump\dump.ps1
```
Sem Docker, gere a evidência equivalente pelos algoritmos reais do app:
```bash
node red-team/db_dump/generate_evidence.mjs
```

**Clipboard sniffer** (Etapa 8) — Python stdlib, sem instalar nada:
```bash
python red-team/clipboard_sniffer/sniffer.py         # o "atacante" observando
python red-team/clipboard_sniffer/simulate_copy.py   # simula o "copiar senha" do app (antes/depois)
```

## Fora de escopo (registrado, não implementado)

Estes ataques foram **analisados** no modelo de ameaças ([`../THREAT_MODEL.md`](../THREAT_MODEL.md))
mas **não** têm PoC nesta prévia: keylogger, XSS/injeção de JS pelo servidor, MITM/downgrade de
TLS, brute-force online (rate-limit), timing além da comparação constante do auth hash.
