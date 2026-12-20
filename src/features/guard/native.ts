// Acesso seguro ao módulo nativo focus-guard. Onde o módulo não existe (web,
// testes, função ainda não implementada no Kotlin), devolve um valor neutro
// em vez de derrubar a tela. Telas e casos de uso importam daqui, nunca do
// 'focus-guard' direto.
import type {
  A11yCaptureInfo,
  A11yDiagnosticState,
  DailyUsage,
  GuardHealthInfo,
  InstalledApp,
  InstalledAppCategory,
  NativeGuardEvent,
  PackageUsage,
  PermissionKind,
  PermissionStatus,
} from 'focus-guard';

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

export const NO_HEALTH: GuardHealthInfo = { heartbeat: null, serviceEnabled: false, open: [] };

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
  getHealth: (): GuardHealthInfo => call((m) => m.getHealth(), NO_HEALTH),
  getScreenOnMs: (from: number, to: number): number | null =>
    call((m) => m.getScreenOnMs(from, to), null),
  /** Apps da gaveta, por nome. Sem módulo ou com erro: lista vazia. */
  listInstalledApps: async (): Promise<InstalledApp[]> => {
    const mod = load();
    if (!mod) return [];
    try {
      return await mod.listInstalledApps();
    } catch {
      return [];
    }
  },
  /** Pacote e categoria do Android de cada app da gaveta, sem ícone. Sem módulo: lista vazia. */
  listInstalledCategories: (): InstalledAppCategory[] =>
    call((m) => m.listInstalledCategories(), []),
  /** Tempo de tela por pacote em [fromMs, toMs). Falha ou sem permissão: lista vazia. */
  getUsageSummary: (fromMs: number, toMs: number, packages: string[]): PackageUsage[] =>
    call((m) => m.getUsageSummary(fromMs, toMs, packages), []),
  /** O módulo instalado tem getDailyUsage? (build antigo não tem: a aba Uso cai no comportamento antigo). */
  hasDailyUsage: (): boolean => call((m) => typeof m.getDailyUsage === 'function', false),
  /**
   * Uso do dia de todos os apps com ícone, numa consulta só (com `withHours`, também as 24 horas).
   * null = sem permissão, erro ou módulo antigo (nunca vira zero).
   */
  getDailyUsage: (dayStart: number, dayEnd: number, withHours: boolean): DailyUsage | null =>
    call((m) => m.getDailyUsage(dayStart, dayEnd, withHours), null),

  // Modo diagnóstico do Accessibility e capturas de tela (docs/manutencao-accessibility.md).
  getA11yDiagnostic: (): A11yDiagnosticState =>
    call((m) => m.getA11yDiagnostic(), { enabled: false, captureUntil: 0 }),
  setA11yDiagnostic: (enabled: boolean): void =>
    call((m) => m.setA11yDiagnostic(enabled), undefined),
  armA11yCapture: (seconds: number): number | null => call((m) => m.armA11yCapture(seconds), null),
  disarmA11yCapture: (): void => call((m) => m.disarmA11yCapture(), undefined),
  listA11yCaptures: (): A11yCaptureInfo[] => call((m) => m.listA11yCaptures(), []),
  readA11yCapture: (name: string): string | null => call((m) => m.readA11yCapture(name), null),
  clearA11yCaptures: (): number => call((m) => m.clearA11yCaptures(), 0),
};
