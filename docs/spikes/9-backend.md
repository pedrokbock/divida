# Spike 9: backend gerenciado (SyncPort remoto)

Objetivo: escolher um serviço gerenciado, com plano gratuito e sem máquina própria, para a fase 9: hora confiável, heartbeat, "dívida por ausência" de verdade, backup e um painel web simples. Base: `PROJETO.md` seção 4.5, `FASES.md` fase 9 e o contrato em `docs/sync-remoto.md`.

**Preços e limites consultados em 17/12/2026** nas páginas oficiais citadas. Planos gratuitos mudam sem aviso: conferir de novo antes de criar a conta.

## O que o backend precisa fazer (e quanto)

Um usuário, um aparelho. Carga estimada: heartbeat a cada 15 min (96/dia, o mínimo do WorkManager), um push e um pull por abertura do app e por evento do focus-guard (algumas dezenas por dia). Bem abaixo de mil requisições por dia e poucos MB de dados por ano.

| Necessidade         | O que exige do serviço                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Hora confiável      | Qualquer endpoint que devolva a hora do servidor (o cálculo fica no app, `src/sync/trusted-time.ts`).                           |
| Heartbeat           | Gravar "último sinal" por aparelho.                                                                                             |
| Dívida por ausência | Lógica no servidor que compare agora com o último sinal. Pode ser preguiçosa (no próximo heartbeat) ou ativa (tarefa agendada). |
| Backup              | Dados fora do aparelho + restauração (idealmente com histórico).                                                                |
| Painel web          | Página estática protegida por login, que lê e escreve via API.                                                                  |
| Não pausar          | O backend não pode dormir quando o celular some: é justamente quando ele mais importa.                                          |

## Comparação

| Serviço                           | Lógica no servidor no gratuito                            | Tarefa agendada                                                | Banco no gratuito                                                | Backup no gratuito                                                 | Pausa por inatividade                           | Painel / login                                                            |
| --------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------- |
| **Cloudflare Workers + D1**       | sim: 100 mil requisições/dia, 10 ms de CPU por requisição | **sim: 5 Cron Triggers por conta**                             | D1: 5 GB, 5 mi linhas lidas/dia, 100 mil escritas/dia, 10 bancos | **sim: Time Travel, restaurar qualquer minuto dos últimos 7 dias** | não                                             | estático no próprio Worker + **Cloudflare Access grátis até 50 usuários** |
| Supabase                          | Edge Functions: 500 mil invocações/mês                    | Supabase Cron (pg_cron); a página não diz se entra no gratuito | Postgres 500 MB, 2 projetos ativos                               | **não** (backups automáticos fora do gratuito)                     | **sim: pausa depois de 1 semana sem atividade** | Auth incluso (50 mil usuários ativos/mês)                                 |
| Firebase (Spark)                  | **não: Cloud Functions não existem no Spark**             | não                                                            | Firestore 1 GiB, 50 mil leituras e 20 mil escritas por dia       | não informado no plano                                             | não                                             | Auth e Hosting inclusos                                                   |
| Convex (Free)                     | sim: 1 mi chamadas/mês (agendadas contam)                 | sim (crons incluídos)                                          | 0,5 GB                                                           | **não** (backups diários fora do gratuito)                         | a página não diz                                | Auth via provedores externos                                              |
| PocketBase hospedado (PocketHost) | sim (hooks em JS)                                         | sim (cron do PocketBase)                                       | 10 GB por instância                                              | por conta própria                                                  | não                                             | painel admin pronto                                                       |
| ↳ preço                           |                                                           |                                                                |                                                                  |                                                                    |                                                 | **sem plano gratuito**: US$ 9,99/mês ou US$ 59,99/ano                     |

Fontes (acesso em 17/12/2026): [Workers: preços](https://developers.cloudflare.com/workers/platform/pricing/), [Workers: limites](https://developers.cloudflare.com/workers/platform/limits/), [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/), [Cloudflare Zero Trust: planos](https://www.cloudflare.com/plans/zero-trust-services/), [Supabase: preços](https://supabase.com/pricing), [Supabase Cron](https://supabase.com/docs/guides/cron), [Firebase: preços](https://firebase.google.com/pricing), [Convex: preços](https://www.convex.dev/pricing), [PocketHost: preços](https://pockethost.io/pricing).

### Leitura

- **Firebase Spark** cai fora: sem Cloud Functions, a única lógica no servidor seriam regras de segurança do Firestore. Dá para ter hora do servidor (`serverTimestamp`), mas a dívida por ausência teria de ser calculada pelo próprio celular, que é exatamente o que queremos tirar dele. Funções exigem o plano Blaze (com cartão).
- **Supabase**: bom produto, mas o gratuito **pausa** o projeto depois de uma semana sem atividade e **não tem backup**. Com o heartbeat rodando o projeto não deve pausar, mas aí a pausa acontece justo quando o celular some por uma semana (desinstalou, perdeu), que é o caso que o backend existe para pegar.
- **Convex**: ótimo para TypeScript, crons inclusos, mas sem backup no gratuito e com 1 GB de egress/mês.
- **PocketBase hospedado** resolve tudo, mas é pago (o PocketBase próprio exigiria máquina, o que está descartado).
- **Cloudflare Workers + D1** é o único que cobre os seis itens no gratuito: lógica, cron, SQL (SQLite, o mesmo dialeto do app), backup com restauração por minuto de 7 dias, sem pausa, e um jeito grátis de proteger o painel (Access, login por e-mail com código).

## Recomendação

**Cloudflare Workers + D1**, com:

- **Um Worker** com três rotas (`POST /v1/push`, `GET /v1/pull`, `POST /v1/heartbeat`) e a hora do servidor em toda resposta. Os limites de 10 ms de CPU por requisição sobram para validar JSON e gravar no D1 (espera de I/O não conta CPU).
- **Cron Trigger a cada 15 min** que procura aparelhos com contrato ativo e sem heartbeat além do limite e cria a linha `absence_debt` (ver `docs/sync-remoto.md`). Os limites diários do D1 zeram às 00h UTC (21h em Brasília); com a carga acima, nem chega perto.
- **Painel**: páginas estáticas servidas pelo mesmo Worker em `/painel`, atrás do **Cloudflare Access** (só o e-mail do Pedro passa). O Worker confere o cabeçalho JWT do Access nas rotas do painel; as rotas do app usam o token do aparelho.
- **Backup**: o Time Travel do D1 (7 dias) cobre desastre no servidor; o export JSON que o app já faz cobre o resto. Opcional: o cron de 1 vez por dia grava um dump em R2 (gratuito até 10 GB, **conferir**).
- **Segredos fora do Git**: `wrangler secret put` para o que for segredo; o `wrangler.toml` só com nomes e ids públicos. O token do aparelho é gerado no pareamento e guardado no aparelho, nunca no código.
- **Onde fica o código**: pasta `server/` neste repositório (público, sem segredo), com o rules-engine importado como está, se um dia o servidor precisar compilar a timeline. Ou repositório separado: decisão do Pedro.

Risco a acompanhar: Workers e D1 mudaram limites algumas vezes desde o lançamento. Se o gratuito apertar, o plano pago do Workers custa US$ 5/mês (conferir) e não muda o código.

## Decisões para o Pedro

1. **Aceitar Cloudflare Workers + D1** (conta Cloudflare com e-mail pessoal, sem cartão).
2. **Limite da dívida por ausência** no servidor: o mesmo da frente de saúde local (o ADR dela define) ou um próprio? Sugestão: o mesmo número, para não haver duas regras.
3. **Quem manda o heartbeat**: só o JS (simples, mas some quando o app não abre) ou também o Kotlin, por WorkManager (sobrevive ao JS, mas é um segundo cliente do protocolo). Sugestão: Kotlin, ver `docs/sync-remoto.md` seção 6.
4. **Servidor no mesmo repositório** (`server/`) ou separado.
5. "Horário só muda pelo painel" (`PROJETO.md` 4.5): entra na fase 9 ou fica para depois? O contrato já prevê `forbidden` e mudanças vindas do painel.
