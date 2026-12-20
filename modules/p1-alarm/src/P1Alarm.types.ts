/** O que o aparelho permite hoje. */
export interface P1AlarmStatus {
  /** Pode abrir a tela cheia por cima do bloqueio (USE_FULL_SCREEN_INTENT). */
  fullScreenIntent: boolean;
  /** Pode agendar alarme exato; sem isso o alarme é aproximado. */
  exactAlarm: boolean;
}

export type P1AlarmSettingsKind = 'fullScreenIntent' | 'exactAlarm';
