import { useFocusEffect } from 'expo-router';
import type { PermissionKind, PermissionStatus } from 'focus-guard';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { guardNative } from '@/features/guard/native';

export interface GuardStatus {
  /** O módulo nativo existe neste build? (falso na web, nos testes e em build antigo) */
  available: boolean;
  permissions: PermissionStatus;
  serviceRunning: boolean;
  /** Permissões que faltam, na ordem da tela de permissões. */
  missing: PermissionKind[];
}

/** Liga a chave de PermissionStatus ao tipo usado em openPermissionSettings. */
export const PERMISSION_KEYS: { kind: PermissionKind; key: keyof PermissionStatus }[] = [
  { kind: 'usageAccess', key: 'usageAccess' },
  { kind: 'overlay', key: 'overlay' },
  { kind: 'batteryOptimization', key: 'batteryOptimizationIgnored' },
  { kind: 'notifications', key: 'notifications' },
  { kind: 'accessibility', key: 'accessibility' },
];

function read(): GuardStatus {
  const permissions = guardNative.getPermissionStatus();
  return {
    available: guardNative.isAvailable(),
    permissions,
    serviceRunning: guardNative.isServiceRunning(),
    missing: PERMISSION_KEYS.filter((p) => !permissions[p.key]).map((p) => p.kind),
  };
}

/**
 * Estado do bloqueio no aparelho (permissões e serviço). Relê quando a tela
 * ganha foco e quando o app volta pro primeiro plano (ex.: depois de conceder
 * uma permissão nos ajustes do Android).
 */
export function useGuardStatus(): GuardStatus & { refresh: () => void } {
  const [status, setStatus] = useState<GuardStatus>(read);
  const refresh = useCallback(() => setStatus(read()), []);

  useFocusEffect(refresh);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  return { ...status, refresh };
}
