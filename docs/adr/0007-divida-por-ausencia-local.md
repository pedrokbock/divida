# ADR 0007: dívida por ausência local

Data: 17/12/2026 · Status: proposto (limite e forma da dívida a confirmar pelo Pedro)

## Contexto

Sem root, desligar o bloqueio é sempre possível: revogar permissão, forçar parada, deixar o Samsung matar o serviço. A decisão de 17/12 (PROJETO.md, seção 12) foi notificar na hora e transformar "bloqueio desligado por tempo demais com contrato ativo" em dívida já na v1, sem backend.

## Decisão

- **Registro no Kotlin, decisão no JS.** O serviço grava um batimento a cada ~1 min em `<filesDir>/guard/heartbeat.json` (relógio de parede, `elapsedRealtime` e contador de boots) e registra `guard_off` / `guard_on` com a causa: `service_dead`, `service_stopped` (parado pelo usuário), `permission_usageAccess`, `permission_overlay`, `permission_accessibility`. Permissão só conta quando passa de concedida para revogada (nunca concedida é onboarding).
- **Notificação na hora:** canal "Bloqueio desligado" (alta importância), uma por causa até resolver; abre `divida://saude`. Parar o serviço de propósito conta pra dívida, mas não notifica.
- **Limite: 2 h** (`ABSENCE_THRESHOLD_MS` em `src/core/rules-engine/types.ts`). Conta só o tempo em que (a) o contrato ativo tinha alvo no escopo da causa (serviço e Acesso ao uso → TikTok/Kwai; Acessibilidade → Reels/Shorts) e (b) a tela estava ligada (eventos `SCREEN_INTERACTIVE` do UsageStats). Assim, o Samsung matar o serviço de madrugada com o celular na mesa não vira dívida.
- **Forma da dívida:** uma tarefa comum, com horário, já vencida, "Explicar ausência do bloqueio (17/12, de 14:05 a 18:30)". Ela bloqueia como qualquer atrasada e sai por conclusão ou por arquivamento com justificativa de 50+ caracteres (área da vergonha). Não precisou de campo novo em `tasks`: a tabela nova `absence_debts` liga a tarefa ao intervalo.
- **Idempotência:** chave `${causa}:${início}` e período cobrado guardados em `absence_debts`; intervalo com a mesma chave ou sobreposto a uma dívida existente (ou a outro do mesmo lote) não gera outra. Duas causas ao mesmo tempo = uma ausência.
- **Hora alterada:** a duração de um intervalo fechado vem do `elapsedRealtime` (mesmo boot) ou do tempo desde o boot (se reiniciou; celular desligado não conta). Atrasar ou adiantar o relógio não encurta nem alonga. Se houve `time_changed` (kind `time`) dentro do intervalo, o tempo de tela, que é medido no relógio de parede, é ignorado. Intervalo ainda aberto com hora alterada espera fechar pra decidir.

## Consequências e limitações

- Desinstalar o app apaga banco, log e batimento: nenhuma dívida sobra. Limpar os dados do app idem.
- Tudo depende do próprio aparelho: forçar parada e não abrir mais o app adia a cobrança (ela acontece quando o JS roda de novo). Mudança de hora combinada com reinício pode distorcer o intervalo aberto.
- Serviço morto só é visto ao voltar (batimento) ou pelo WorkManager (a cada 15 min, quando não consegue religar).
- O backend da fase 9 (heartbeat remoto, hora do servidor) é o que torna isso confiável; a regra em `absence.ts` continua a mesma, muda só a fonte dos intervalos.
