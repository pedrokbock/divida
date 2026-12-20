# ADR 0016: Escrever as tarefas na agenda do Android

Data: 20/12/2026 · Status: aceito · Completa o ADR 0012 (que só lia)

## Contexto

PROJETO.md 4.6 e a fase 6: as tarefas criadas no app também aparecem no Google Agenda, num calendário separado que eu ligo e desligo lá. O ADR 0012 deixou o `WRITE_CALENDAR` bloqueado no manifesto.

## Decisão

- **`WRITE_CALENDAR` liberado.** Saiu o `android.blockedPermissions` do `app.json` e o texto da permissão diz que lê e escreve.
- **Interface com duas versões por trás.** O `CalendarPort` ganhou `createEvent`, `updateEvent` e `deleteEvent` (e `writable`). Hoje há `DeviceCalendar` (agenda do Android), `NoopCalendar` (rejeita) e `FakeCalendar` (memória, pros testes). Uma versão pela API do Google (OAuth) fica no backlog: é só outra classe da mesma interface.
- **Calendário próprio "Dívida".** Criado na primeira escrita, em conta local do aparelho (`ownerAccount: divida`), com a cor do app. O app nunca escreve nos outros calendários. O id fica em `settings` (`calendar.write.calendarId`); se o id se perder, ele é reencontrado pela conta local.
- **Quais tarefas viram evento:** tarefa pai, com prazo (`dueAt`), aberta. O evento dura 30 min e **termina no prazo**. Concluída fica com `✓` no título por 30 dias e depois some; arquivada, apagada, sem data ou sub-tarefa não têm evento.
- **Reconciliador idempotente** (`write-sync.ts`): compara as tarefas com um mapa tarefa → evento (em `settings`, `calendar.write.map`, com uma assinatura título+início+fim) e só cria, atualiza ou apaga a diferença. É inscrito em `subscribeTasksChanged` e roda também ao abrir o app, em fila e sem esperar (salvar a tarefa não depende da agenda). Falha (permissão perdida, evento travado) só loga e tenta de novo na próxima rodada. Evento que sumiu do calendário é recriado.
- **Sem eco.** A leitura exclui o calendário "Dívida" (pelo id e pela conta local). Os eventos dele não aparecem em Hoje/Em breve nem viram bloqueio `[foco]`.
- **Ajustes separados:** "Ler a agenda" (`calendar.enabled`) e "Escrever as tarefas na agenda" (`calendar.write.enabled`, desligada por padrão, pede a permissão ao ligar).

## Consequências

- Precisa de um dev build novo (manifesto muda).
- A sincronização é de mão única: mudar o evento no Google Agenda não muda a tarefa. A próxima mudança na tarefa sobrescreve o evento.
- Apagar o calendário "Dívida" no Google Agenda não apaga as tarefas. Os eventos voltam quando a tarefa mudar (ou o evento for recriado ao reconciliar).
- Desligar a escrita não apaga os eventos já escritos.
- Mapa e id ficam em `settings`, sem tabela nova: são pequenos e nunca consultados por SQL.
- Se o Google Agenda não sincronizar o calendário local (conta local não sobe pra nuvem), ele fica só no aparelho: o objetivo "aparecer no Google Agenda" **exige teste no celular**. Se não subir, a alternativa é escrever num calendário da conta Google (e aí a regra de "nunca em calendário do usuário" muda) ou a versão pela API.
