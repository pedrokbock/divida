# ADR 0018: Alarme em tela cheia pras tarefas P1

Data: 20/12/2026 · Status: aceito

## Contexto

O aviso urgente da P1 (5 min antes do prazo) só existia como notificação no canal `urgent-p1`. O `expo-notifications` não tem full-screen intent, então não acendia a tela nem aparecia sobre o bloqueio.

## Decisão

- **Módulo Expo local novo, `modules/p1-alarm` (Kotlin)**, separado do `focus-guard` (outro agente mexe nele). Autolinkado pela pasta `modules/`; o manifesto do módulo traz as permissões (`USE_FULL_SCREEN_INTENT`, `SCHEDULE_EXACT_ALARM` até o Android 12) e o `app.json` lista `USE_FULL_SCREEN_INTENT` e `USE_EXACT_ALARM`. Nada em `android/` à mão.
- **Agendamento:** `AlarmManager.setAlarmClock` (exato, fora do Doze) quando `canScheduleExactAlarms`; senão `setAndAllowWhileIdle` (aproximado). Os alarmes ficam num `SharedPreferences` só do Kotlin pra reagendar depois do boot (`P1AlarmBootReceiver`); alarme atrasado até 2 min toca na hora, mais velho que isso é descartado.
- **Disparo:** o receiver posta notificação com `setFullScreenIntent` num canal próprio (`p1-alarm-fullscreen`, importância alta, som de alarme) que abre a `P1AlarmActivity`: acende a tela, aparece sobre o bloqueio, mostra o título e dois botões. Concluir abre `divida://resolver/<id>?acao=concluir`; Adiar abre `divida://tarefa/<id>` (o reagendamento mora no detalhe).
- **Integração:** só pro aviso `channel: 'urgent'` do `planTaskReminders` (P1 com o aviso ligado). A decisão é pura e testada (`src/features/notifications/p1-alarm.ts`); o `service.ts` cancela os alarmes e refaz a cada reagendamento, como já fazia com as notificações.
- **Falha graciosa:** sem módulo (build antigo, iOS, Jest), sem a permissão de tela cheia ou com erro do nativo, o aviso sai como notificação do canal urgente. O aviso nunca some. Com a permissão revogada depois do agendamento, o Android rebaixa a tela cheia pra heads-up.

## Consequências

- Exige novo dev build (`npm run android`): módulo e manifesto mudaram.
- Android 14+ pode pedir a permissão "Notificações em tela cheia" nos ajustes do app; `openP1AlarmSettings` abre a tela certa, mas ainda não há botão na UI (fica pra tela de permissões, que é de outra frente).
- A tela do alarme é simples (views nativas, sem Compose) e não repete o som: toca o do canal. Visual definitivo fica pra Fase 8.
- Tocar Concluir/Adiar não cancela o alarme de outras P1; cada uma tem o seu.
