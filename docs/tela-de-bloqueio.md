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

## Concluir direto da tela de bloqueio: avaliado, não feito

O Kotlin nunca abre o banco (regra da arquitetura), então a tela de bloqueio não pode marcar a tarefa como feita sozinha. As saídas avaliadas:

- Gravar um "pedido de conclusão" num arquivo do Kotlin e o JS aplicar depois: o desbloqueio ficaria dependendo de o app rodar, e abriria um caminho de burlar a dívida (basta o arquivo existir). Descartado.
- Mini-serviço JS em segundo plano (headless task): peso e fragilidade demais para uma tela que precisa abrir rápido. Descartado.

Ficou o que já existia, que é a ponte segura: Concluir e Arquivar abrem `divida://resolver/<id>?acao=...` direto na ação, sem passar pela tela inicial. Quem decide e grava é o JS. Se a rota demorar a abrir, o ajuste cabe na rota `src/app/resolver/[id]` (tela de transição mínima do lado JS).

## Aparência

As telas nativas (`BlockActivity`, `FrictionActivity` e, no módulo `p1-alarm`, `P1AlarmActivity`) usam só as constantes de `DividaTheme` (geradas de `tokens.json`), medidas em dp/sp e botões como `TextView` com raio e ondulação ao toque (`block/NativeUi.kt`). Três versões da tela de bloqueio, escolhidas por `BlockCopy.Kind`: dívida (cartão com as tarefas), limite de hoje atingido (tempo usado de limite, barra, "Volta amanhã") e regra do Controle de uso.
