import { NativeModule, requireNativeModule } from 'expo';

import type {
  DeviceInfo,
  NativeGuardEvent,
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

  /** Caminho absoluto de timeline.json (ver docs/timeline-snapshot.md). */
  getTimelinePath(): string;
  /** Avisa o serviço que o snapshot mudou, pra reler na hora. */
  notifyTimelineChanged(): void;

  /** Eventos nativos desde a última leitura (e os apaga do lado nativo). */
  drainGuardEvents(): NativeGuardEvent[];
}

export default requireNativeModule<FocusGuardModule>('FocusGuard');
