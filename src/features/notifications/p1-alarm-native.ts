// Liga o módulo nativo p1-alarm à porta de p1-alarm.ts. O require é preguiçoso
// e protegido: em build sem o módulo (antigo, iOS, web) devolve null e o aviso
// urgente segue como notificação comum.
import { Platform } from 'react-native';

import type { P1AlarmPort } from './p1-alarm';

let cached: P1AlarmPort | null | undefined;

export function getP1AlarmPort(): P1AlarmPort | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (Platform.OS !== 'android') return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../../../modules/p1-alarm').default as P1AlarmPort;
    cached = mod;
  } catch {
    cached = null;
  }
  return cached;
}

/** Abre os ajustes do Android pra liberar a tela cheia (usado na tela de permissões). */
export function openP1AlarmSettings(kind: 'fullScreenIntent' | 'exactAlarm'): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../../../modules/p1-alarm').default.openSettings(kind);
  } catch {
    // Sem o módulo não há o que abrir.
  }
}
