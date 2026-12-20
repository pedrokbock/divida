// Inicialização do app: o que roda ao abrir e ao voltar pro primeiro plano.
// Cada frente expõe uma função; aqui só se chama na ordem.
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { refreshCalendar } from '@/features/calendar';
import { syncNativeGuardEvents } from '@/features/guard/events-sync';
import { evaluateAbsenceDebts } from '@/features/guard/health';
import { initNotifications } from '@/features/notifications';
import { syncUsageDaily } from '@/features/report/usage-sync';
import { materializeRoutines } from '@/features/routines/use-cases';
import { ensureInboxProject, refreshGuardSnapshot } from '@/features/tasks';

async function onForeground(): Promise<void> {
  // Ordem: cria as tarefas das rotinas (hoje e amanhã), recompila o bloqueio (o
  // mais importante) e depois o resto.
  // A Entrada precisa existir antes de qualquer tarefa (o apagar dados esvazia a tabela).
  await ensureInboxProject();
  await materializeRoutines();
  await refreshGuardSnapshot();
  await syncNativeGuardEvents();
  // Depois de copiar os eventos: intervalos desligados podem virar dívida (ADR 0007).
  await evaluateAbsenceDebts();
  await syncUsageDaily();
  // Agenda por último (pode depender de rede); se os eventos mudaram, recompila
  // o bloqueio pra incluir os eventos de foco novos.
  if (await refreshCalendar()) await refreshGuardSnapshot();
}

export function useAppBootstrap(): void {
  useEffect(() => {
    void initNotifications();
    void onForeground();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void onForeground();
    });
    return () => sub.remove();
  }, []);
}
