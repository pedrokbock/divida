# ADR 0012: Agenda do Android e ditado por voz

Data: 20/12/2026 · Status: aceito · Revê o plano do spike 7 (`docs/spikes/7-google-agenda.md`)

## Contexto

A fase 7 previa login com o Google (OAuth) pra ler o Google Agenda, e a fase 8 o ditado do título da tarefa. Nas propostas de 19/12 (decisões 3 e 4), a recomendação foi ler a agenda do próprio Android e usar o `expo-speech-recognition`. O Pedro escolheu as duas frentes em 20/12.

## Decisão

**Agenda**

- `expo-calendar` lê os calendários visíveis do Android. O Google Agenda já sincroniza com eles, então não há login, servidor nem token que vence.
- Só leitura nesta fase: o plugin pede `READ_CALENDAR` e `WRITE_CALENDAR`, e o `WRITE_CALENDAR` saía do manifesto pelo `android.blockedPermissions` do `app.json`. **Nota (fase 6): a escrita foi liberada, ver ADR 0016.**
- Desligada por padrão. Liga em Ajustes > Agenda, que pede a permissão e grava `calendar.enabled = '1'` em settings.
- A porta (`CalendarPort`) não muda. O `port.ts` escolhe a cada sincronização entre `NoopCalendar` (desligada ou sem permissão) e `DeviceCalendar`. O `expo-calendar` é importado tarde, só quando precisa.
- Repetições de evento recorrente voltam do Android com o mesmo id. O id na porta vira `id@início`.
- Desligar (ou perder a permissão) esvazia o cache e, com ele, os eventos de foco.

**Voz**

- `expo-speech-recognition` em pt-BR, com resultados parciais. Botão de microfone na criação rápida da tela Hoje.
- O texto ditado entra no campo e passa pelo mesmo `quickAddInput`/`parseDictation`. Nada é criado sem tocar no "+".
- Erro (sem permissão, sem internet, sem reconhecedor) vira uma linha de aviso e o campo continua pra digitar.

## Consequências

- Os dois pacotes têm código nativo: precisa de um dev build novo (`npm run android`).
- Evento de foco da agenda continua usando a lista da dívida do contrato (ADR 0011): sem contrato, não bloqueia nada.
- Desligar a agenda tira os bloqueios de foco na hora. Hoje isso não passa pela trava do contrato (decisão em aberto, se incomodar).
- O login com o Google fica só pra quando precisar escrever na agenda.
