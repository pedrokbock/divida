# ADR 0013: Rotinas

Data: 20/12/2026 · Status: aceito

## Contexto

Rotinas estavam no backlog: tarefas que se repetem (treinar, estudar) e que o app cria sozinho, pra não decidir todo dia. O Pedro pediu em 20/12. O JS só roda com o app aberto, e o Kotlin só lê a timeline.

## Decisão

- Uma rotina tem título, tipo (fim do dia ou com horário), dias da semana e um "ativa". Fica em settings (`routines.list`, JSON): entra no backup sem mudar o formato e sem migração.
- A regra é pura, no rules-engine (`routine.ts`). Ela cria a tarefa de **hoje e a de amanhã**, nos dias escolhidos.
- A de amanhã nasce um dia antes. Quando chega o dia, a tarefa já passou da hora de rascunho (está travada) e já está na timeline: vence e bloqueia mesmo que o app não seja aberto.
- As tarefas são criadas pelo `createTask` de sempre, com as mesmas validações:
  - fim do dia de hoje só antes das 23h;
  - fim do dia de amanhã vira tarefa com horário às 23h59 (como em "fazer de novo amanhã");
  - com horário, só se o prazo cair depois da hora de rascunho. Dia que não dá pra criar fica de fora e não volta.
- `routines.created` em settings guarda os dias já criados por rotina (7 dias pra trás), pra não repetir. Apagar a tarefa de hoje no rascunho não faz ela voltar.
- Roda ao abrir o app e ao voltar pra ele, antes de recompilar o snapshot. Duas chamadas seguidas dividem a mesma execução.
- Editar, pausar ou apagar uma rotina só vale pras próximas tarefas. As já criadas seguem as regras de sempre.

## Consequências

- Se o app ficar mais de um dia sem abrir, os dias depois de amanhã não ganham tarefa. A dívida por ausência (ADR 0007) cobre o celular desligado; o app só fechado não gera cobrança.
- A tarefa de hoje criada na hora tem a hora de rascunho normal. Só as que nascem na véspera chegam travadas.
- Rotina não fica presa ao contrato: dá pra pausar ou apagar quando quiser (decisão em aberto, se incomodar).
