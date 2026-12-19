# Contrato do sync remoto (SyncPort)

Proposta da versão final da porta de sincronização para a fase 9. Base: `PROJETO.md` 4.3 e 4.5, ADR 0001 e o spike `docs/spikes/9-backend.md` (recomenda Cloudflare Workers + D1). Os **tipos** já estão em `src/sync/` (`protocol.ts`, `sync-port.ts`, `trusted-time.ts`), com testes; **não há rede**: o app continua usando `NoopSync`.

## 1. Princípios

- **Offline-first.** O app nunca espera o servidor para funcionar. Toda mudança é gravada no SQLite e numa fila local (outbox); o sync sobe a fila quando houver rede.
- **Quem é dono do quê.** O aparelho é a fonte da verdade das tarefas, eventos e contrato (um usuário, um aparelho, um escritor). O servidor é a fonte da verdade da **hora**, do **último sinal de vida** e da **dívida por ausência**, e das mudanças feitas no **painel**.
- **Falha aberta**, como o resto do app: sem servidor, a hora é a do aparelho e nada bloqueia a mais por causa do sync. Nenhum método da porta derruba o app; erro de rede vira log e tentativa depois.
- **Idempotência em tudo.** Cada mudança tem chave `${kind}:${id}`; reenviar não duplica. Cada mudança remota tem id do servidor; repetir o pull não duplica.
- **Retrocompatível.** Os três métodos da v1 (`getTrustedTime`, `sendEvents`, `heartbeat`) continuam com a mesma chamada; quem já usa não muda.

## 2. A interface

```ts
interface SyncPort {
  getTrustedTime(): Promise<number>; // atalho de trustedTime().now (v1)
  trustedTime(): Promise<TrustedTime>; // { now, source: 'device'|'server', uncertaintyMs, anchoredAt }
  sendEvents(events: GuardEvent[]): Promise<void>; // atalho: push de 'guard_event' (v1)
  heartbeat(payload?: HeartbeatPayload): Promise<HeartbeatAck>; // v1 sem payload continua valendo
  push(changes: Change[]): Promise<PushResult>;
  pull(cursor: string | null): Promise<PullResult>;
}
```

Mudanças em relação à v1:

| Item                          | Antes           | Agora                                           | Compatível?                                                                      |
| ----------------------------- | --------------- | ----------------------------------------------- | -------------------------------------------------------------------------------- |
| `GuardEvent.id`               | não existia     | opcional                                        | sim                                                                              |
| `heartbeat()`                 | `Promise<void>` | `heartbeat(payload?)` → `Promise<HeartbeatAck>` | sim: quem chamava sem argumento e ignorava o retorno não muda                    |
| `trustedTime`, `push`, `pull` | —               | novos                                           | sim para quem usa a porta; quem a implementa (só o `NoopSync`) já foi atualizado |

`NoopSync`: hora do aparelho; `push` aceita tudo (o outbox não cresce sem servidor); `pull` devolve vazio e o mesmo cursor; `heartbeat` devolve `{ serverTime: null, pullSuggested: false }`.

Pendência pequena: `src/features/guard/events-sync.ts` ainda não passa o `id` da linha no `GuardEvent`. Passar quando a implementação remota entrar (o teste de lá compara o objeto exato e precisa ser atualizado junto).

## 3. Formatos

Todos em `src/sync/protocol.ts`. Resumo:

- **`DeviceClock`** `{ wall, elapsed, bootId }`: relógio de parede, monotônico (`elapsedRealtime`) e id do boot, lidos juntos. Vai em toda mudança e em todo envio; é o que permite ao servidor perceber relógio adulterado.
- **`Change`** `{ kind, id, op, seq, at, data }`
  - `kind`: `task`, `task_event`, `contract`, `guard_event`, `usage_daily`, `setting`.
  - `op: 'insert'` para registros só de inserção (eventos, histórico de contrato): se a chave já existe, o servidor ignora e responde aceito. `op: 'upsert'` para registros com estado (tarefa, setting).
  - `seq`: contador local crescente, ordena as mudanças e desempata.
  - `data`: a linha local serializada, campos em camelCase como no Drizzle.
- **`PushRequest`** `{ protocol: 1, deviceId, sentAt, changes }` (o que a implementação remota manda na rede; não aparece na porta).
- **`PushResult`** `{ accepted: string[], rejected: { key, reason, server? }[], serverTime }`. `reason`: `invalid` (não reenviar), `regression`, `conflict` (com a versão do servidor), `forbidden`.
- **`RemoteChange`** `{ kind: 'absence_debt' | 'setting' | 'contract', id, at, data }` e **`PullResult`** `{ changes, cursor, hasMore, serverTime }`.
- **`HeartbeatPayload`** `{ sentAt, guard: { serviceAlive, usageAccess, overlay, accessibility, timelineVersion }, contractActive, pendingChanges, appVersion }` e **`HeartbeatAck`** `{ serverTime, pullSuggested }`.

Versão do protocolo: `SYNC_PROTOCOL_VERSION = 1`. O servidor recusa versão desconhecida com HTTP 426 e o app registra `sync_protocol_mismatch` sem parar de funcionar.

## 4. Outbox, idempotência e conflitos

**Outbox** (proposta de tabela, não criada ainda):

```
sync_outbox(seq INTEGER PK AUTOINCREMENT, kind, id, op, at_wall, at_elapsed, boot_id, data_json, tries, last_error)
sync_state(key PK, value)  -- deviceId, cursor do pull, âncora da hora, último sucesso
```

- Os casos de uso que já gravam no SQLite (`src/features/tasks/use-cases.ts`, contrato, eventos do guard) gravam também uma linha no outbox **na mesma transação**. Assim, nada muda no banco sem ficar na fila.
- Várias mudanças da mesma linha (`upsert` da mesma tarefa) podem ser compactadas: só a última precisa subir.
- `push` em lotes de até 100, em ordem de `seq`. Aceitas saem do outbox; `invalid` sai e vira `guard_event` `sync_rejected`; `conflict`/`regression` aplicam a versão do servidor localmente e saem; falha de rede mantém e tenta de novo com espera exponencial (1 min, 2, 4... até 1 h).

**Conflitos.** Com um escritor só, são raros. As regras do produto já ajudam:

| Registro           | Regra no servidor                                                                                                                                                                                                                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| eventos, contrato  | Só inserção (o histórico de contrato já é só de inserção; o rules-engine decide o vigente). Sem conflito possível.                                                                                                                                                                             |
| tarefa             | Status só avança: `open → done` ou `open → archived`. Voltar é `regression`. Título, tipo e prazo só mudam na primeira hora (rascunho), conferida com a **hora do servidor** de quando a tarefa chegou: editar depois da trava é `forbidden`. Entre dois estados válidos, vence o maior `seq`. |
| setting            | Vence a mais recente pela hora do servidor. Mudança feita no painel volta no `pull`.                                                                                                                                                                                                           |
| contrato afrouxado | Afrouxar antes do fim da trava de 21 dias ou sem a espera de 24 h é `forbidden` (o servidor roda o mesmo `planContractChange` do rules-engine).                                                                                                                                                |

Apagar: só tarefa em rascunho se apaga, e isso sobe como `upsert` com `deleted: true` (lápide), nunca como remoção física, para o pull não ressuscitar a linha.

## 5. Hora confiável

`src/sync/trusted-time.ts`, funções puras e testadas:

1. Toda resposta do servidor traz `serverTime`. A implementação remota lê o monotônico antes (`sentElapsed`) e depois (`receivedElapsed`) da requisição e monta a âncora com `anchorFromRoundTrip`: a hora do servidor corresponde ao meio da viagem. Viagem acima de 10 s é descartada.
2. `betterAnchor` guarda a âncora mais precisa do boot atual (menor meia-viagem, somando a deriva estimada de 100 ppm).
3. `trustedNow(âncora, relógio)` = hora da âncora + quanto o monotônico andou, com margem de erro. Cai para a hora do aparelho se não há âncora, se o aparelho reiniciou (`bootId` diferente ou monotônico para trás) ou se a âncora tem mais de 24 h.
4. `isClockTampered` compara o relógio de parede com a hora confiável: diferença acima de 2 min mais a margem vira `guard_event` `clock_skew`, que entra no relatório e no painel.

Uso pelo app: o `src/lib/clock.ts` continua sendo a única porta para "agora". Na fase 9 ele passa a devolver `trustedNow(...).now` (síncrono, a partir da âncora em memória), e o rules-engine segue recebendo `now` por parâmetro, sem saber de onde veio. **Pré-requisito nativo:** o `focus-guard` expor `elapsedRealtime()` e um id de boot (`Settings.Global.BOOT_COUNT`) para o JS.

O Kotlin continua aplicando a timeline pelo relógio do aparelho (ele não fala com o servidor no caminho do bloqueio). Se a hora do aparelho for adiantada para fugir de um prazo, o servidor vê o desvio e a dívida fica registrada; impedir de fato exigiria o Kotlin ter a âncora também, o que fica como evolução.

## 6. Heartbeat e dívida por ausência

- **Quem envia.** Recomendado: o **Kotlin**, por um `PeriodicWorkRequest` de 15 min no WorkManager (o mínimo do Android), com o token do aparelho guardado em `EncryptedSharedPreferences`. Sobrevive ao JS morto e ao app fechado. O JS também chama `syncPort.heartbeat(payload)` ao abrir o app e após cada sync. Os dois mandam o mesmo `HeartbeatPayload`.
- **O que o servidor guarda.** `devices(id, token_hash, last_beat_at, last_guard_json, contract_active)`; `last_beat_at` é a hora **do servidor**, então mexer no relógio do aparelho não engana.
- **Sinal que não conta.** Heartbeat com `serviceAlive: false` ou sem a permissão de uso conta como ausência (o aparelho está vivo, mas o bloqueio não).
- **Dívida.** O cron do servidor (a cada 15 min) procura aparelho com `contract_active` e sem heartbeat válido há mais que o limite. Cria **uma** `absence_debt` por intervalo (`{ from: last_beat_at, detectedAt, reason: 'no_heartbeat' | 'guard_down' }`), id determinístico `${deviceId}:${from}` para não duplicar. Quando o sinal volta, fecha o intervalo (`to`).
- **Volta ao aparelho.** O `HeartbeatAck` traz `pullSuggested: true`; o app faz `pull`, grava a dívida localmente pelo mesmo caminho da dívida por ausência local (frente de saúde) e recompila a timeline. Se a local já tinha registrado o mesmo intervalo, a do servidor substitui (é a confiável).
- O limite de horas é o mesmo da regra local (ADR da frente de saúde), para não existirem duas regras.

## 7. Autenticação e segurança

- **Pareamento:** no painel (atrás do Cloudflare Access), o Pedro gera um código de uso único; o app troca o código por um token longo aleatório. O servidor guarda só o hash. O token fica no aparelho (SecureStore / `EncryptedSharedPreferences`), nunca no código nem no Git.
- Todas as rotas do app: `Authorization: Bearer <token>`. Painel: JWT do Access conferido no Worker.
- A URL base do servidor pode ir no `app.json` (`extra`), porque não é segredo.
- Nada de dado pessoal no repositório: os ids de conta Cloudflare e o e-mail do Access ficam fora do Git.

## 8. Fluxo de uma sessão

1. App abre → `bootstrap` drena eventos nativos (como hoje) → grava no outbox.
2. `heartbeat(payload)` → atualiza a âncora da hora.
3. `push(outbox)` em lotes → limpa o que foi aceito.
4. Se `pullSuggested` ou passou 1 h do último pull: `pull(cursor)` até `hasMore: false`, aplicando cada mudança numa transação e só então salvando o cursor.
5. Recompila a timeline se algo remoto mudou regra (dívida, contrato, setting).

Gatilhos além da abertura: depois de cada caso de uso que grava (com espera de alguns segundos para juntar), e o WorkManager do heartbeat.

## 9. Fora deste contrato (por ora)

- Mais de um aparelho (exigiria conflito de verdade e ids de aparelho nas regras).
- Tempo real (WebSocket): o pull por sugestão do heartbeat basta.
- Servidor compilar a timeline: só se o "horário só muda pelo painel" entrar.
