export type DeviceInfo = {
  manufacturer: string;
  model: string;
  /** Nível da API do Android (36 = Android 16). */
  sdk: number;
  release: string;
};

/** Estado das permissões que o bloqueio precisa. */
export type PermissionStatus = {
  /** "Acesso ao uso" (PACKAGE_USAGE_STATS): saber qual app está na frente. */
  usageAccess: boolean;
  /** "Sobrepor a outros apps" (SYSTEM_ALERT_WINDOW): abrir a tela de bloqueio a partir do serviço. */
  overlay: boolean;
  /** App fora da otimização de bateria (o Samsung mata serviço em segundo plano). */
  batteryOptimizationIgnored: boolean;
  /** POST_NOTIFICATIONS (Android 13+): notificação fixa do serviço. */
  notifications: boolean;
  /** Serviço de Accessibility do Dívida ligado (Reels e Shorts). */
  accessibility: boolean;
};

export type PermissionKind =
  'usageAccess' | 'overlay' | 'batteryOptimization' | 'notifications' | 'accessibility';

/** Evento registrado pelo lado nativo (serviço iniciado, morto, permissão perdida, bloqueio...). */
export type NativeGuardEvent = {
  type:
    | 'service_started'
    | 'service_stopped'
    | 'service_restarted_boot'
    | 'permission_missing'
    | 'timeline_missing'
    | 'timeline_invalid'
    | 'timeline_loaded'
    | 'blocked_app'
    | 'blocked_content'
    | 'time_changed'
    | 'accessibility_seen'
    | 'accessibility_connected'
    | 'accessibility_disconnected'
    | 'accessibility_error';
  /** Epoch ms (relógio de parede). */
  at: number;
  /** Dados extras em JSON, ex.: {"package":"com.zhiliaoapp.musically"}. */
  meta?: string;
};
