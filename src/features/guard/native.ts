// Acesso seguro ao módulo nativo focus-guard. Onde o módulo não existe (web,
// testes, função ainda não implementada no Kotlin), devolve um valor neutro
// em vez de derrubar a tela. Telas e casos de uso importam daqui, nunca do
// 'focus-guard' direto.
import type { NativeGuardEvent, PermissionKind, PermissionStatus } from 'focus-guard';

type FocusGuardApi = typeof import('focus-guard').default;

function load(): FocusGuardApi | null {
  try {
    // require tardio: requireNativeModule lança erro onde o módulo não foi compilado.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('focus-guard').default as FocusGuardApi;
  } catch {
    return null;
  }
}

function call<T>(fn: (m: FocusGuardApi) => T, fallback: T): T {
  const mod = load();
  if (!mod) return fallback;
  try {
    return fn(mod);
  } catch {
    return fallback;
  }
}

export const NO_PERMISSIONS: PermissionStatus = {
  usageAccess: false,
  overlay: false,
  batteryOptimizationIgnored: false,
  notifications: false,
  accessibility: false,
};

export const guardNative = {
  isAvailable: (): boolean => load() !== null,
  getPermissionStatus: (): PermissionStatus => call((m) => m.getPermissionStatus(), NO_PERMISSIONS),
  openPermissionSettings: (kind: PermissionKind): void =>
    call((m) => m.openPermissionSettings(kind), undefined),
  startService: (): void => call((m) => m.startService(), undefined),
  stopService: (): void => call((m) => m.stopService(), undefined),
  isServiceRunning: (): boolean => call((m) => m.isServiceRunning(), false),
  getForegroundApp: (): string | null => call((m) => m.getForegroundApp(), null),
  getTimelinePath: (): string | null => call((m) => m.getTimelinePath(), null),
  notifyTimelineChanged: (): void => call((m) => m.notifyTimelineChanged(), undefined),
  drainGuardEvents: (): NativeGuardEvent[] => call((m) => m.drainGuardEvents(), []),
};
