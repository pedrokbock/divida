// Quando avisar das permissões: a faixa fixa no topo das abas e o assistente
// que abre sozinho ao iniciar o app. Funções puras sobre o estado do bloqueio.
import type { PermissionKind } from 'focus-guard';

import { getDeviceInfoSafe } from './device-info';
import { UNKNOWN_DEVICE, type DeviceRef } from './permission-guide';

export interface GuardState {
  available: boolean;
  serviceRunning: boolean;
  missing: PermissionKind[];
}

export interface GuardBanner {
  text: string;
  /** Tela que o toque abre: o assistente (faltam permissões) ou a saúde (serviço parado). */
  target: '/permissoes' | '/saude';
  actionLabel: string;
}

/** Faixa do topo das abas, ou null quando o bloqueio está pronto. */
export function guardBanner(state: GuardState): GuardBanner | null {
  if (!state.available) {
    return {
      text: 'Bloqueio indisponível neste build: nada é bloqueado.',
      target: '/saude',
      actionLabel: 'Ver',
    };
  }
  if (state.missing.length > 0) {
    const n = state.missing.length;
    return {
      text: `${n === 1 ? 'Falta 1 permissão' : `Faltam ${n} permissões`}. Sem ${n === 1 ? 'ela' : 'elas'}, o bloqueio não funciona.`,
      target: '/permissoes',
      actionLabel: 'Resolver',
    };
  }
  if (!state.serviceRunning) {
    return {
      text: 'O serviço de bloqueio está parado.',
      target: '/saude',
      actionLabel: 'Ligar',
    };
  }
  return null;
}

/**
 * Abre o assistente ao iniciar o app? Só uma vez por abertura, só com o módulo
 * nativo presente e só se faltar alguma permissão.
 */
export function shouldPromptOnLaunch(state: GuardState, alreadyPrompted: boolean): boolean {
  return !alreadyPrompted && state.available && state.missing.length > 0;
}

/** Próxima permissão do assistente: a primeira que falta e não foi deixada pra depois. */
export function nextMissing(
  order: PermissionKind[],
  missing: PermissionKind[],
  skipped: PermissionKind[],
): PermissionKind | null {
  return order.find((k) => missing.includes(k) && !skipped.includes(k)) ?? null;
}

/** Fabricante e API do aparelho, ou um aparelho genérico se o módulo não existir. */
export function currentDevice(): DeviceRef {
  const result = getDeviceInfoSafe();
  return result.ok
    ? { manufacturer: result.info.manufacturer, sdk: result.info.sdk }
    : UNKNOWN_DEVICE;
}
