# ADR 0017: limite de tempo por dia na v1

Data: 20/12/2026 · Status: aceito · Complementa os ADRs 0009, 0011 e 0015

## Contexto

O Pedro decidiu pôr o limite de tempo por dia (ex.: Instagram 10 min/dia) na v1. Até o ADR 0015 só existia o tipo `TimeLimitRule`, sem contador. O limite precisa de um contador de uso do dia, que só o aparelho tem (UsageStats), e de regras de rigidez iguais às do resto do contrato.

## Decisão

- **O limite mora no contrato** (`Contract.timeLimits`), como as regras por categoria do ADR 0015: pôr um limite ou diminuir o tempo endurece e vale na hora; tirar o limite ou aumentar o tempo afrouxa (trava de 21 dias e espera de 24h). Trocar "app inteiro" por "só Reels/Shorts" também afrouxa. Contrato só com limites é válido. Migração `0006` (`contract.time_limits_json`); backup passa ao formato 5 (`timeLimits`), formatos 1 a 4 seguem importando.
- **Dois tipos de alvo:** app (`packageName`, `label`, `scope`) e categoria. Na categoria o tempo é a **soma** dos apps instalados dela, menos os isentos (ADR 0015); Instagram e YouTube numa categoria perdem só Reels/Shorts. A expansão em apps acontece no JS (`compileTimeLimits`), então o Kotlin só lê pacotes.
- **Snapshot:** campo opcional `timeLimits` em cada entrada (`{ id, label, dailyMs, apps: [{ packageName, content? }] }`). `TIMELINE_SCHEMA_VERSION` continua 1 e snapshot sem o campo vale como "sem limite". O limite não depende de dívida: vale com ou sem tarefa atrasada.
- **Contador no Kotlin** (`TimeLimitGate`, com a conta pura em `TimeLimitPolicy`): soma o tempo de tela do dia local (desde 00:00) por `UsageSummary` (UsageStats), com cache de 2 s, só quando o app da frente entra em algum limite. Estourou (`usado >= limite`): o app entra em `blockedPackages` e o conteúdo em `blockedContent` até meia-noite; o serviço de apps e o Accessibility aplicam como já aplicam o resto. O Kotlin não abre o banco.
- **Tela de bloqueio** mostra "Limite de hoje atingido", o tempo usado e o limite, e que libera amanhã. Tarefa atrasada vem antes do limite no texto.
- **Falha aberta:** sem "Acesso ao uso", erro na consulta ou limite malformado no snapshot (tempo fora de 1 min a 23h59, sem apps), nada bloqueia; limite ruim é ignorado sozinho e não invalida o snapshot.
- **Permissões:** pôr limite pede `blockApps` (app inteiro) ou `blockShortVideo` (só Reels/Shorts), como as outras regras.

## Limites conhecidos

- **O Android mede o app inteiro.** "Instagram 10 min, barrando só Reels" conta o tempo do Instagram todo (feed, direct, stories) e, ao estourar, barra só os Reels. A tela avisa. Contar só o tempo dentro dos Reels exigiria cronometrar pelo Accessibility, frágil; fica pra depois, se o uso real pedir.
- O dia é o dia local do aparelho; mudar o fuso ou o relógio muda a conta.
- O tempo do app que está na frente conta em tempo real, mas a checagem é a cada ~500 ms com cache de 2 s: o bloqueio pode chegar uns 2 s depois de estourar.
- O limite não tem horário proibido (`forbiddenFromMin` do tipo antigo saiu); horário fica pra outra decisão.

## Consequências

- `TimeLimitRule` mudou de forma (nada o lia antes). `compileTimeline` ganhou o campo e `sameState` compara os limites.
- Quem muda regras ou categorias sem passar `timeLimits` mantém os limites do contrato ativo (mesmo padrão de `categoryRules`).
