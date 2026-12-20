import { NativeModule, requireNativeModule } from 'expo';

import type { P1AlarmSettingsKind, P1AlarmStatus } from './P1Alarm.types';

// API que o Kotlin expõe (P1AlarmModule.kt). Mudou aqui, muda lá.
declare class P1AlarmModule extends NativeModule<{}> {
  getStatus(): P1AlarmStatus;
  /** Agenda o alarme. `id` é estável: agendar de novo com o mesmo id substitui. */
  schedule(id: string, taskId: string, title: string, fireAt: number): void;
  cancel(id: string): void;
  cancelAll(): void;
  openSettings(kind: P1AlarmSettingsKind): void;
}

export default requireNativeModule<P1AlarmModule>('P1Alarm');
