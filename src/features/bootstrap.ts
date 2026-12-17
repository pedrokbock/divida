// Inicialização do app: o que roda ao abrir e ao voltar pro primeiro plano.
// Cada frente expõe uma função; aqui só se chama na ordem.
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { syncNativeGuardEvents } from '@/features/guard/events-sync';
import { initNotifications } from '@/features/notifications';
import { refreshGuardSnapshot } from '@/features/tasks';

async function onForeground(): Promise<void> {
  // Ordem: recompila o bloqueio primeiro (o mais importante), depois o resto.
  await refreshGuardSnapshot();
  await syncNativeGuardEvents();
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
