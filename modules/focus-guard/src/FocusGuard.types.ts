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

/** Tempo de tela de um app num intervalo (UsageStatsManager.queryEvents). */
/** App da gaveta do celular (tela Controle de uso). */
export type InstalledApp = {
  package: string;
  label: string;
  /** PNG 96x96 em base64, ou null se o ícone não carregou. */
  icon: string | null;
  /**
   * ApplicationInfo.category do Android (0 jogo, 2 vídeo, 4 social, 6 mapas, 7 produtividade...).
   * -1 ou ausente (módulo antigo): o app não declarou.
   */
  category?: number;
};

/** Pacote e categoria do Android, sem ícone (bloqueio por categoria). */
export type InstalledAppCategory = {
  package: string;
  category: number;
};

export type PackageUsage = {
  package: string;
  /** Tempo na frente, em ms. */
  foregroundMs: number;
  /** Quantas vezes o app veio pra frente vindo de outro app. */
  opens: number;
};

/** Uso de um app no dia (getDailyUsage). */
export type DailyAppUsage = {
  package: string;
  /** Nome na gaveta do celular. */
  label: string;
  foregroundMs: number;
  opens: number;
};

/**
 * Uso do dia de todos os apps com ícone na gaveta (sem o Dívida e sem a tela
 * inicial), numa consulta só. Só apps com tempo maior que zero, do maior pro menor.
 */
export type DailyUsage = {
  totalMs: number;
  apps: DailyAppUsage[];
  /** Tempo somado de todos os apps em 24 fatias iguais do intervalo; null se não foi pedido. */
  msByHour: number[] | null;
};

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
    // Camada de atrito: meta {"package"}; friction_continued leva também
    // {"reason"} (motivo opcional digitado) e friction_back {"via":"button"|"back"|"left"}.
    | 'friction_shown'
    | 'friction_continued'
    | 'friction_back'
    | 'time_changed'
    | 'accessibility_seen'
    | 'accessibility_connected'
    | 'accessibility_disconnected'
    | 'accessibility_error'
    | 'guard_off'
    | 'guard_on'
    /** Contadores agregados por hora; meta = A11yStatsMeta. */
    | 'accessibility_stats'
    /** Captura de tela salva no modo diagnóstico; meta = {"file","package","detected"}. */
    | 'accessibility_capture_saved';
  /** Epoch ms (relógio de parede). */
  at: number;
  /** Dados extras em JSON, ex.: {"package":"com.zhiliaoapp.musically"}. */
  meta?: string;
};

/**
 * Por que o bloqueio ficou desligado (meta.cause de guard_off e guard_on).
 * service_stopped = parado pelo próprio usuário no app (conta, mas não notifica).
 */
export type GuardOffCause =
  | 'service_dead'
  | 'service_stopped'
  | 'permission_usageAccess'
  | 'permission_overlay'
  | 'permission_accessibility';

/** Último batimento do serviço (relógio de parede, monotônico e contador de boots). */
export type GuardHeartbeat = { wall: number; elapsed: number; boot: number };

/** Saúde do bloqueio vista pelo lado nativo (getHealth). */
export type GuardHealthInfo = {
  /** null = o serviço parou de forma limpa ou nunca rodou. */
  heartbeat: GuardHeartbeat | null;
  /** O usuário quer o serviço ligado (o boot e o WorkManager religam). */
  serviceEnabled: boolean;
  /** Causas de bloqueio desligado ainda abertas. */
  open: { cause: GuardOffCause; since: number }[];
};

/** Alvos de conteúdo aplicados pelo serviço de Accessibility. */
export type A11yTarget = 'instagram_reels' | 'youtube_shorts';

/** Contadores de um alvo numa janela de `accessibility_stats`. */
export type A11yTargetCounts = {
  /** Telas lidas e passadas pelo detector. */
  evaluated: number;
  /** Telas que o detector reconheceu como Reels/Shorts. */
  detected: number;
  /** Bloqueios aplicados de fato. */
  blocked: number;
  /** Indício sem decisão (ex.: aba Shorts selecionada sem id de player). */
  ambiguous: number;
  /** Sinais da última tela ambígua (ids e rótulos de interface). */
  ambiguousSample: string[];
};

/** Meta (JSON) do evento `accessibility_stats`: uma janela de 1 h. */
export type A11yStatsMeta = {
  /** Início da janela, epoch ms. */
  from: number;
  /** Fim da janela, epoch ms. */
  to: number;
  /** Erros na avaliação durante a janela. */
  errors: number;
  targets: Partial<Record<A11yTarget, A11yTargetCounts>>;
};

/** Estado do modo diagnóstico do Accessibility. */
export type A11yDiagnosticState = {
  enabled: boolean;
  /** Até quando a captura está armada (epoch ms); 0 ou passado = desarmada. */
  captureUntil: number;
};

/** Uma captura de tela salva (formato das fixtures, ver docs/manutencao-accessibility.md). */
export type A11yCaptureInfo = {
  /** Nome do arquivo, ex.: captura-20261217-101530-123-instagram_reels.json. */
  name: string;
  /** Epoch ms da gravação. */
  at: number;
  target: A11yTarget | null;
  sizeBytes: number;
};
