# Tela de bloqueio e deep link de resolução

A tela de bloqueio (`BlockActivity`, módulo `focus-guard`) não é só "bloqueado": ela leva direto pra resolver a dívida. O Kotlin nunca abre o banco, então a resolução acontece no JS, e a ponte é um deep link.

## Contrato do deep link

```
divida://resolver/<taskId>?acao=concluir
divida://resolver/<taskId>?acao=arquivar
```

- `<taskId>`: o `id` da tarefa atrasada, exatamente como vem no `overdue` do snapshot (`docs/timeline-snapshot.md`). Vai codificado como URL (`%20`, `%2F`...); a rota JS decodifica.
- `acao`: `concluir` ou `arquivar`. Sem `acao` (ou valor desconhecido), a rota deve abrir a tarefa pra resolver e deixar a pessoa escolher.
- O esquema `divida` é o do `app.json`. A tela emite `ACTION_VIEW` com `setPackage` do próprio app, então só o Dívida recebe.
- Quem implementa: a rota `src/app/resolver/[id]` (lado JS, fora do módulo). Ela é dona das regras: concluir marca como feita; arquivar exige justificativa (Acertos). Se a tarefa não existe mais (já resolvida em outro lugar), a rota deve avisar e voltar, sem erro.
- Se o link não resolver (build sem a rota), o Kotlin cai em abrir o Dívida na tela inicial.
- A tela de bloqueio mostra "Concluir" e "Arquivar" para até 3 tarefas; o botão principal "Resolver no Dívida" abre o app na tela inicial (cobre o "e mais N").
- Tarefa sem `id` no snapshot não mostra os botões.

## Sem dívida: quanto você já usou hoje

Quando o bloqueio vem de uma regra de controle (app sempre bloqueado ou categoria) e não há tarefa atrasada, a tela mostra uma linha como "Hoje você já usou TikTok por 45 min, com 3 aberturas.". O dado vem do `UsageStatsManager`, lido direto no Kotlin, desde a meia-noite local.

- Sem "Acesso ao uso" ou com erro: a linha não aparece (nunca inventa número).
- Bloqueio de Reels/Shorts: o tempo é do app inteiro (o Android não separa) e o texto diz isso.
- É lido fora da thread principal; a tela abre antes e a linha entra depois.

## Uso de todos os apps (aba Uso)

`FocusGuard.getDailyUsage(dayStart, dayEnd, withHours)` devolve, numa chamada só, o tempo em primeiro plano de todos os apps com ícone na gaveta (sem o Dívida e sem a tela inicial), mais o tempo somado em 24 fatias iguais do intervalo. Sem permissão: `null`. Módulo antigo sem a função: `guardNative.hasDailyUsage()` dá `false` e a aba Uso usa o banco (só os 4 apps do relatório).
