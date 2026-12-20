import { router } from 'expo-router';
import { useEffect } from 'react';

import { useContractState } from '@/features/contract';
import { guardNative } from '@/features/guard/native';
import { launchPromptKinds } from '@/features/guard/permission-prompt';
import { featuresFromScopes } from '@/features/permissions/requirements';
import { useUsageRules } from '@/features/usage-control';
import { PERMISSION_KEYS } from '@/hooks/use-guard-status';

/** Uma vez por abertura do app (vale até o processo morrer). */
let promptedThisLaunch = false;

/**
 * Ao iniciar o app, abre o guia só com as permissões essenciais dos recursos que
 * já estão ligados (regras de bloqueio existentes). Sem regra nenhuma, não pede
 * nada: cada permissão é pedida na hora, por requirePermission, quando a pessoa
 * liga o recurso. Fechar o guia não o reabre nesta sessão: a faixa das abas fica.
 */
export function usePermissionPrompt(): void {
  const { active } = useContractState();
  const usageRules = useUsageRules();
  const scopes = [...(active?.rules ?? []), ...usageRules].map((r) => r.scope);
  const scopesKey = scopes.join(',');

  useEffect(() => {
    const permissions = guardNative.getPermissionStatus();
    const state = {
      available: guardNative.isAvailable(),
      serviceRunning: guardNative.isServiceRunning(),
      missing: PERMISSION_KEYS.filter((p) => !permissions[p.key]).map((p) => p.kind),
    };
    const features = featuresFromScopes(scopesKey ? scopesKey.split(',') : []);
    const kinds = launchPromptKinds(state, features, promptedThisLaunch);
    if (kinds.length === 0) return;
    // Espera a navegação montar as abas antes de empilhar a tela.
    const timer = setTimeout(() => {
      promptedThisLaunch = true;
      router.push({ pathname: '/permissoes', params: { kinds: kinds.join(',') } });
    }, 300);
    return () => clearTimeout(timer);
  }, [scopesKey]);
}
