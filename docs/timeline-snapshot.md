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
  "entries": [
    { "at": 1765929600000, "blockedPackages": [], "blockedContent": [], "overdue": [] },
    {
      "at": 1765951140000,
      "blockedPackages": ["com.zhiliaoapp.musically", "com.kwai.video"],
      "blockedContent": ["instagram_reels", "youtube_shorts"],
      "overdue": [{ "id": "t1", "title": "Mandar o relatório", "dueAt": 1765951139999 }]
    }
  ]
}
```

- `entries` vem ordenado por `at` crescente. Cada entrada vale de `at` até a próxima.
- `blockedPackages`: apps bloqueados inteiros (TikTok, Kwai).
- `blockedContent`: `instagram_reels` e `youtube_shorts`, aplicados pelo serviço de Accessibility.
- `overdue`: títulos das tarefas atrasadas, mostrados na tela de bloqueio.

## Leitura (lado Kotlin)

- Escolhe a última entrada com `at <= agora` (relógio de parede). Se nenhuma servir, nada é bloqueado.
- Relê o arquivo quando `notifyTimelineChanged()` é chamado ou quando a data de modificação do arquivo muda.
- **Falha aberta:** arquivo ausente, JSON inválido ou `schemaVersion` desconhecido → não bloqueia nada e registra um evento de guarda (`timeline_missing`, `timeline_invalid`).
- Prazos que vencem com o app fechado funcionam porque já estão pré-calculados nas entradas futuras.
