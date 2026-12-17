# Spike 2A: bloqueio de app inteiro no Galaxy M35

Objetivo: provar que o módulo `focus-guard` bloqueia um app inteiro (TikTok) a partir de um snapshot da timeline, e medir se o serviço sobrevive no Samsung (tela apagada por horas, reinício do celular).

## O que o nativo faz

- `FocusGuardService`: serviço em primeiro plano (tipo `specialUse`) com a notificação fixa "Dívida protegendo seu foco". Com a tela ligada, a cada ~500 ms lê o app da frente (UsageStats) e a entrada atual de `timeline.json`. App em `blockedPackages` → abre a `BlockActivity`.
- `BlockActivity`: tela "Vídeos curtos bloqueados" com as tarefas atrasadas. Voltar ou "Fechar" vai pra tela inicial; "Abrir o Dívida" abre o app.
- `BootReceiver`: religa o serviço depois de ligar o celular ou atualizar o app.
- `ServiceWatchdogWorker`: a cada ~15 min religa o serviço se ele morreu.
- `TimeChangeReceiver`: registra mudança de hora ou fuso.
- Log de eventos: `<filesDir>/guard/events.jsonl` e Logcat com a tag `DividaGuard`.

## Antes de começar

1. Instalar o dev build no M35 (`npm run android`, com o celular no USB).
2. Dar as permissões, pelo app (`openPermissionSettings`) ou à mão:
   - **Acesso ao uso**: Configurações > Apps > (três pontos) Acesso especial > Acesso a dados de uso > Dívida.
   - **Sobrepor a outros apps**: Acesso especial > Aparecer por cima > Dívida. Sem ela a tela de bloqueio não abre (Android 10+ barra Activity aberta do segundo plano) e aparece `permission_missing` com `"permission":"overlay"`.
   - **Bateria**: Apps > Dívida > Bateria > **Sem restrições**. Conferir também Cuidados com o dispositivo > Bateria > Limites de uso em segundo plano: o Dívida não pode estar em "Apps em suspensão" nem "Apps em suspensão profunda".
   - **Notificações**: permitir (Android 13+ pede).
3. Conferir com `getPermissionStatus()` que tudo veio `true` (Accessibility pode ficar `false` neste spike).

## Snapshot de teste

O app grava o snapshot normalmente. Pra testar sem o rules-engine, dá pra gravar à mão pelo adb (build debug, então `run-as` funciona):

```bash
# Snapshot que bloqueia o TikTok desde já (at = 0).
cat > timeline.json <<'EOF'
{"schemaVersion":1,"version":1,"generatedAtWall":0,"entries":[
 {"at":0,"blockedPackages":["com.zhiliaoapp.musically"],"blockedContent":[],
  "overdue":[{"id":"t1","title":"Tarefa de teste do spike","dueAt":0}]}]}
EOF
adb push timeline.json /data/local/tmp/timeline.json
adb shell run-as dev.pedro.divida mkdir -p files/guard
adb shell run-as dev.pedro.divida cp /data/local/tmp/timeline.json files/guard/timeline.json
```

O serviço percebe a troca pela data de modificação do arquivo (não precisa de `notifyTimelineChanged` nesse caso). Pra liberar, gravar o mesmo arquivo com `"blockedPackages":[]` ou apagar o arquivo (falha aberta: nada bloqueado, `timeline_missing` no log).

Pra testar um prazo futuro: usar `at` = agora + 2 min em epoch ms (`date +%s%3N` no Git Bash) numa segunda entrada, com a primeira entrada livre em `at: 0`.

## Roteiro

1. **Ligar o serviço**: chamar `startService()`. Esperado: notificação fixa aparece, `isServiceRunning()` = `true`, evento `service_started`.
2. **Bloqueio**: com o snapshot acima, abrir o TikTok. Esperado: em menos de 1 s a tela de bloqueio cobre o TikTok, evento `blocked_app` com `"package":"com.zhiliaoapp.musically"`. Anotar a latência percebida.
3. **Saídas**: no bloqueio, apertar voltar, "Fechar" e o gesto de voltar. Todos devem ir pra tela inicial. Abrir o TikTok pelos recentes: tem que bloquear de novo. "Abrir o Dívida" abre o app.
4. **Sem loop**: ficar 1 min na tela de bloqueio. Não pode piscar nem reabrir sem parar.
5. **Liberar**: gravar o snapshot sem bloqueio. Abrir o TikTok: tem que abrir normal.
6. **Prazo com o app fechado**: snapshot com entrada futura (+2 min), fechar o Dívida (tirar dos recentes), esperar passar o horário, abrir o TikTok. Tem que bloquear.
7. **Tela apagada por 2 horas**: deixar o celular parado, tela apagada, fora do carregador, por 2 h. Depois ligar a tela e abrir o TikTok. Esperado: bloqueia. Ver no log se apareceu `service_started` com `"recovered":true` (o Samsung matou o serviço e ele voltou; `gapMs` diz quanto tempo ficou morto).
8. **Reiniciar o celular**: reiniciar com o serviço ligado e desbloquear a tela. Esperado: `service_restarted_boot` com `"source":"boot"`, notificação volta sozinha, TikTok bloqueado.
9. **Matar na mão**: Configurações > Apps > Dívida > Forçar parada. Isso cancela tudo (inclusive o WorkManager) até o app abrir de novo; é limitação do Android, só registrar. Testar também tirar o app dos recentes: o serviço deve continuar.
10. **Hora**: mudar a hora manualmente nas configurações. Esperado: `time_changed` com `kind`, `wall` e `elapsed`.
11. **Permissão tirada**: tirar o "Acesso ao uso" com o serviço ligado. Em até 30 s, `permission_missing` com `"permission":"usageAccess"`; o bloqueio para (falha aberta).

## Como ver os eventos

- Ao vivo: `adb logcat -s DividaGuard` (cada evento sai numa linha com o tipo e o JSON extra).
- Arquivo: `adb shell run-as dev.pedro.divida cat files/guard/events.jsonl`.
- Pelo JS: `drainGuardEvents()` (lê e apaga o arquivo).
- Serviço: `adb shell dumpsys activity services dev.pedro.divida` mostra se o `FocusGuardService` está de pé.
- WorkManager: `adb shell dumpsys jobscheduler | grep -A3 dev.pedro.divida`.

## O que registrar no resultado

- Latência do bloqueio (abrir o TikTok até a tela cobrir).
- Se o serviço sobreviveu às 2 h de tela apagada, e se não, o `gapMs`.
- Se o boot religou sozinho e quanto demorou depois do desbloqueio.
- Se apareceu `service_stopped` com `"reason":"start_not_allowed"` (Android recusou iniciar o serviço a partir do segundo plano). Esperado só se a bateria não estiver "Sem restrições".
- Consumo de bateria do Dívida depois de um dia (Configurações > Bateria).

## Limitações conhecidas

- **Iniciar serviço do segundo plano (Android 12+)**: o WorkManager só consegue religar o serviço se o app estiver fora da otimização de bateria (é uma das exceções do sistema). O boot (`BOOT_COMPLETED`) é exceção própria e o tipo `specialUse` não está na lista de tipos proibidos a partir do boot no Android 15.
- **Abrir a tela de bloqueio do segundo plano (Android 10+)**: exige "Sobrepor a outros apps". O Accessibility tem exceção própria.
- **Forçar parada** desliga tudo até o app abrir de novo.
- `specialUse` não foi validado na Play; este é o build pessoal.
