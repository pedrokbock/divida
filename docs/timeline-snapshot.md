# Snapshot da timeline (contrato entre o JS e o Kotlin)

O JS decide a regra; o Kotlin só aplica. A ponte é um arquivo JSON que o JS grava e o serviço nativo lê. Tipos em TypeScript: `src/core/rules-engine/types.ts` (`Timeline`, `TimelineEntry`).

## Onde fica

- Caminho: `<filesDir do app>/guard/timeline.json`.
- O JS não adivinha o caminho: pergunta ao módulo com `FocusGuard.getTimelinePath()`.
- O SQLite continua só do JS. O Kotlin nunca abre o banco.

## Gravação atômica (lado JS)

1. Grava o JSON inteiro em `timeline.json.tmp`, na mesma pasta.
2. Renomeia `timeline.json.tmp` para `timeline.json`, substituindo o anterior.
3. Chama `FocusGuard.notifyTimelineChanged()` pra o serviço reler na hora.

Assim o Kotlin vê sempre o snapshot antigo inteiro ou o novo inteiro, nunca um JSON pela metade.

## Formato (schemaVersion 1)

```json
{
  "schemaVersion": 1,
  "version": 42,
  "generatedAtWall": 1765929600000,
  "friction": { "delayMs": 10000, "graceMs": 900000 },
  "entries": [
    {
      "at": 1765929600000,
      "watchedPackages": ["com.zhiliaoapp.musically", "com.kwai.video"],
      "blockedPackages": [],
      "blockedContent": [],
      "overdue": []
    },
    {
      "at": 1765951140000,
      "watchedPackages": ["com.zhiliaoapp.musically", "com.kwai.video"],
      "blockedPackages": ["com.zhiliaoapp.musically", "com.kwai.video"],
      "blockedContent": ["instagram_reels", "youtube_shorts"],
      "overdue": [{ "id": "t1", "title": "Mandar o relatório", "dueAt": 1765951139999 }]
    }
  ]
}
```

- `entries` vem ordenado por `at` crescente. Cada entrada vale de `at` até a próxima.
- As três listas abaixo saem das regras por app do contrato (`ruleTargets` em `src/core/rules-engine/rules.ts`): regra "sempre" entra em todo intervalo com contrato; regra "com dívida" só nos intervalos com tarefa atrasada ou evento de foco. Pacotes em ordem alfabética.
- `watchedPackages`: TikTok e Kwai, quando estão no contrato como app inteiro, com ou sem dívida. Sem bloqueio, abrir um deles mostra a tela de atrito (PROJETO.md, seção 3.6). Reels e Shorts não passam por atrito.
- `blockedPackages`: apps bloqueados inteiros naquele intervalo (qualquer app escolhido, inclusive o Instagram inteiro). O bloqueio tem prioridade sobre o atrito.
- `blockedContent`: `instagram_reels` e `youtube_shorts` (regras "só vídeo curto"), aplicados pelo serviço de Accessibility.
- Desde a ADR 0015 as listas saem das **duas camadas** (`layerTargets`, `src/core/rules-engine/layers.ts`): o controle (regras "sempre" e categorias "sempre") entra em todo intervalo; a dívida (regras e categorias "com dívida") só nos intervalos com tarefa atrasada ou foco. Categoria vira lista de pacotes no JS (isentos nunca entram); o formato não mudou e o Kotlin continua lendo só pacotes.
- `timeLimits` (opcional, ADR 0017): limites de tempo por dia que valem no intervalo, com ou sem dívida. Cada um: `id`, `label`, `dailyMs` (1 min a 23h59) e `apps` (`packageName` e, se for só vídeo curto, `content`: `instagram_reels` ou `youtube_shorts`). Limite de categoria já vem expandido em apps. O Kotlin soma o uso do dia (UsageStats, dia local) dos `apps`; ao chegar em `dailyMs`, bloqueia o app inteiro (sem `content`) ou só o conteúdo, até meia-noite. Limite malformado é ignorado sozinho. Ausente = sem limite.
- `overdue`: tarefas atrasadas (`id`, `title`, `dueAt`), mostradas na tela de bloqueio. O `id` vira o deep link `divida://resolver/<id>` (ver `docs/tela-de-bloqueio.md`).
- `friction`: parâmetros da tela de atrito. `delayMs` é o respiro antes de liberar o botão "Seguir"; `graceMs` é quanto tempo o mesmo app abre sem atrito depois de seguir. Valores em `FRICTION_DELAY_MS` e `FRICTION_GRACE_MS` (`src/core/rules-engine/types.ts`).

### Campos opcionais e retrocompatibilidade

`watchedPackages` e `friction` entraram depois da primeira versão sem subir o `schemaVersion`, de propósito: subir faria o Kotlin antigo rejeitar o snapshot inteiro e parar de bloquear. Regras:

- Kotlin antigo ignora os dois campos e continua bloqueando como antes.
- Kotlin novo lendo snapshot antigo: `watchedPackages` ausente vira lista vazia (sem atrito).
- `friction` ausente, de tipo errado ou fora dos limites (`delayMs` de 0 a 60 s, `graceMs` de 0 a 24 h) usa o padrão daquele campo (10 s e 15 min) e nunca invalida o snapshot.
- Só se sobe o `schemaVersion` quando um campo existente muda de sentido.
- `focus` (opcional): eventos "[foco]" da agenda valendo naquele intervalo, `{ id, title, start, end }`. Só aparece quando há algum; sem agenda o snapshot é igual ao de antes. Evento de foco bloqueia os alvos do contrato ativo mesmo sem tarefa atrasada (regra em `src/core/rules-engine/focus.ts`). Sem contrato ativo, o evento continua listado, mas nada é bloqueado. O `schemaVersion` continua 1: o Kotlin ignora campos que não conhece e só olha `blockedPackages`/`blockedContent` pra bloquear, então o foco já funciona no nativo de hoje.

Exemplo de entrada com foco e sem dívida:

```json
{
  "at": 1765980000000,
  "watchedPackages": ["com.zhiliaoapp.musically", "com.kwai.video"],
  "blockedPackages": ["com.zhiliaoapp.musically", "com.kwai.video"],
  "blockedContent": ["instagram_reels", "youtube_shorts"],
  "overdue": [],
  "focus": [
    { "id": "ev1", "title": "[foco] Estudar", "start": 1765980000000, "end": 1765983600000 }
  ]
}
```

## Leitura (lado Kotlin)

- Escolhe a última entrada com `at <= agora` (relógio de parede). Se nenhuma servir, nada é bloqueado.
- Relê o arquivo quando `notifyTimelineChanged()` é chamado ou quando a data de modificação do arquivo muda.
- Troca do arquivo: o rename apaga o destino antes de mover o temporário, então o arquivo some por um instante. Se ele sumir logo depois de um snapshot bom, o último lido vale por mais 3 s antes de cair na falha aberta.
- **Falha aberta:** arquivo ausente, JSON inválido ou `schemaVersion` desconhecido → não bloqueia nada, não mostra atrito e registra um evento de guarda (`timeline_missing`, `timeline_invalid`).
- Decisão do app da frente em `FrictionPolicy` (Kotlin puro, testado na JVM): está em `blockedPackages` → bloqueio; senão, está em `watchedPackages` e não foi liberado nos últimos `graceMs` → atrito; senão, nada. A liberação ("segui pelo atrito às X") fica por pacote em SharedPreferences (`FrictionPrefs`); relógio que volta pra antes dela invalida a liberação.
- Eventos do atrito: `friction_shown`, `friction_continued` (com o motivo digitado, se houver, até 200 caracteres) e `friction_back` (`via`: `button`, `back` ou `left` quando sai pelo botão início ou apaga a tela).
- Prazos que vencem com o app fechado funcionam porque já estão pré-calculados nas entradas futuras.
