import { router } from 'expo-router';
import { useEffect } from 'react';

import { guardNative } from '@/features/guard/native';
import { shouldPromptOnLaunch } from '@/features/guard/permission-prompt';
import { PERMISSION_KEYS } from '@/hooks/use-guard-status';

/** Uma vez por abertura do app (vale até o processo morrer). */
let promptedThisLaunch = false;

/**
 * Ao iniciar o app, abre o assistente de permissões se faltar alguma. Fechar
 * o assistente não o reabre nesta sessão: a faixa do topo das abas continua.
 */
export function usePermissionPrompt(): void {
  useEffect(() => {
    const permissions = guardNative.getPermissionStatus();
    const state = {
      available: guardNative.isAvailable(),
      serviceRunning: guardNative.isServiceRunning(),
      missing: PERMISSION_KEYS.filter((p) => !permissions[p.key]).map((p) => p.kind),
    };
    if (!shouldPromptOnLaunch(state, promptedThisLaunch)) return;
    promptedThisLaunch = true;
    // Espera a navegação montar as abas antes de empilhar a tela.
    const timer = setTimeout(() => router.push('/permissoes'), 300);
    return () => clearTimeout(timer);
  }, []);
}
