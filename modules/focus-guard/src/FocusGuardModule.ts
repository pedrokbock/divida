import { NativeModule, requireNativeModule } from 'expo';

import type {
  A11yCaptureInfo,
  A11yDiagnosticState,
  DeviceInfo,
  InstalledApp,
  GuardHealthInfo,
  NativeGuardEvent,
  PackageUsage,
  PermissionKind,
  PermissionStatus,
} from './FocusGuard.types';

// API que o Kotlin expõe (FocusGuardModule.kt). Mudou aqui, muda lá.
declare class FocusGuardModule extends NativeModule<{}> {
  getDeviceInfo(): DeviceInfo;

  /** Estado de todas as permissões do bloqueio. */
  getPermissionStatus(): PermissionStatus;
  /** Abre a tela de ajustes do Android para a permissão pedida. */
  openPermissionSettings(kind: PermissionKind): void;

  /** Inicia o serviço em primeiro plano (notificação fixa + checagem do app da frente). */
  startService(): void;
  stopService(): void;
  isServiceRunning(): boolean;

  /** Pacote do app em primeiro plano agora (UsageStats), ou null sem permissão. */
  getForegroundApp(): string | null;

  /** Apps da gaveta (sem o próprio Dívida e sem a tela inicial), por nome. */
  listInstalledApps(): Promise<InstalledApp[]>;

  /**
   * Tempo de tela de cada pacote pedido em [fromMs, toMs). Uma entrada por pacote
   * (zero quando não usou). Sem "Acesso ao uso": lista vazia.
   */
  getUsageSummary(fromMs: number, toMs: number, packages: string[]): PackageUsage[];

  /** Caminho absoluto de timeline.json (ver docs/timeline-snapshot.md). */
  getTimelinePath(): string;
  /** Avisa o serviço que o snapshot mudou, pra reler na hora. */
  notifyTimelineChanged(): void;

  /** Batimento, serviço desejado e causas de bloqueio desligado abertas. */
  getHealth(): GuardHealthInfo;
  /** Tempo de tela ligada entre from e to (epoch ms), ou null se não der pra saber. */
  getScreenOnMs(from: number, to: number): number | null;

  /** Eventos nativos desde a última leitura (e os apaga do lado nativo). */
  drainGuardEvents(): NativeGuardEvent[];

  // ---- Modo diagnóstico do Accessibility (docs/manutencao-accessibility.md) ----

  getA11yDiagnostic(): A11yDiagnosticState;
  /** Liga/desliga o modo diagnóstico. Desligar também desarma a captura. */
  setA11yDiagnostic(enabled: boolean): void;
  /**
   * Arma a captura por `seconds` (máx. 600): cada tela diferente do Instagram e do
   * YouTube vira um arquivo em filesDir/guard/a11y-capturas/. Devolve até quando
   * (epoch ms), ou null se o diagnóstico está desligado.
   */
  armA11yCapture(seconds: number): number | null;
  disarmA11yCapture(): void;
  /** Capturas salvas, mais nova primeiro. */
  listA11yCaptures(): A11yCaptureInfo[];
  /** Conteúdo (JSON) de uma captura, ou null se não existir. */
  readA11yCapture(name: string): string | null;
  /** Apaga todas as capturas; devolve quantas apagou. */
  clearA11yCaptures(): number;
}

export default requireNativeModule<FocusGuardModule>('FocusGuard');
