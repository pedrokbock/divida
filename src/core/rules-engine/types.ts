// Tipos e constantes do domínio. Contrato compartilhado entre o rules-engine,
// a camada de dados, as telas e o snapshot lido pelo Kotlin.
// TypeScript puro: nada de import de plataforma (ver eslint.config.js).

// ---------- Constantes das regras (PROJETO.md, seções 3 e 12) ----------

/** Primeira hora depois de criada: rascunho (edita e apaga). Depois, travada. */
export const DRAFT_WINDOW_MS = 60 * 60 * 1000;

/** Tarefa de fim do dia criada a partir desta hora (local) vale o dia seguinte. */
export const LATE_CREATION_HOUR = 23;

/** Fim do dia: vence às 23h59 (local), no fim do minuto 23:59:59.999. */
export const END_OF_DAY = { hour: 23, minute: 59 } as const;

/** Reagendamentos permitidos por tarefa travada, só antes de vencer. */
export const MAX_RESCHEDULES = 1;

/** Tamanho mínimo da justificativa para arquivar tarefa atrasada. */
export const ARCHIVE_REASON_MIN_LENGTH = 50;

/** Contrato travado por 21 dias. */
export const CONTRACT_LOCK_MS = 21 * 24 * 60 * 60 * 1000;

/** Afrouxar o contrato: espera de 24h depois do pedido (e só depois da trava). */
export const CONTRACT_LOOSEN_WAIT_MS = 24 * 60 * 60 * 1000;

// ---------- Resultado de operações que podem ser recusadas ----------

/** `error` é uma mensagem em português, pronta pra mostrar na tela. */
export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string };

// ---------- Fuso ----------

/**
 * Diferença do horário local para o UTC, em minutos (Brasília = -180).
 * As funções puras não leem o fuso do aparelho: quem chama passa este valor
 * (ex.: `-new Date(now).getTimezoneOffset()`).
 */
export type UtcOffsetMinutes = number;

// ---------- Tarefa ----------

export type TaskKind = 'end_of_day' | 'timed';
export type TaskStatus = 'open' | 'done' | 'archived';

export interface Task {
  id: string;
  title: string;
  kind: TaskKind;
  /** Vencimento em epoch ms. */
  dueAt: number;
  status: TaskStatus;
  doneAt: number | null;
  archivedAt: number | null;
  archiveReason: string | null;
  reschedules: number;
  createdAt: number;
}

/** Fase da tarefa num instante, derivada (não fica no banco). */
export type TaskPhase =
  | 'draft' // primeira hora: edita, apaga
  | 'locked' // travada, dentro do prazo: só conclui (ou reagenda 1x)
  | 'overdue' // vencida e aberta: bloqueia; conclui ou arquiva
  | 'done'
  | 'archived';

/** Entrada para criar tarefa. `timed` exige `dueAt`; `end_of_day` calcula sozinho. */
export type NewTaskInput =
  { title: string; kind: 'end_of_day' } | { title: string; kind: 'timed'; dueAt: number };

export type TaskEventType = 'created' | 'edited' | 'rescheduled' | 'done' | 'archived' | 'deleted';

// ---------- Contrato e alvos de bloqueio ----------

/** Apps bloqueados inteiros (só têm vídeo curto). */
export type AppTarget = 'tiktok' | 'kwai';
/** Conteúdo bloqueado dentro de um app, via Accessibility. */
export type ContentTarget = 'instagram_reels' | 'youtube_shorts';

export const APP_TARGET_PACKAGES: Record<AppTarget, string> = {
  tiktok: 'com.zhiliaoapp.musically',
  kwai: 'com.kwai.video',
};

export const ALL_APP_TARGETS: readonly AppTarget[] = ['tiktok', 'kwai'];
export const ALL_CONTENT_TARGETS: readonly ContentTarget[] = ['instagram_reels', 'youtube_shorts'];

/**
 * Um contrato é uma versão das regras. O histórico fica no banco; vale o mais
 * recente com `effectiveAt <= agora`. Endurecer cria um contrato que vale na hora
 * e renova a trava; afrouxar cria um contrato com `effectiveAt` no futuro.
 */
export interface Contract {
  id: string;
  apps: AppTarget[];
  content: ContentTarget[];
  /** A partir de quando este contrato vale. */
  effectiveAt: number;
  /** Até quando não pode ser afrouxado. */
  lockedUntil: number;
  createdAt: number;
}

// ---------- Timeline / snapshot (lido pelo Kotlin) ----------
// Formato documentado em docs/timeline-snapshot.md. Mudou aqui, muda lá e no Kotlin.

export const TIMELINE_SCHEMA_VERSION = 1;

export interface TimelineOverdueTask {
  id: string;
  title: string;
  dueAt: number;
}

/**
 * Estado que vale a partir de `at` até a próxima entrada.
 * Listas vazias = nada bloqueado.
 */
export interface TimelineEntry {
  at: number;
  /** Pacotes Android bloqueados inteiros (ex.: com.zhiliaoapp.musically). */
  blockedPackages: string[];
  /** Conteúdo bloqueado via Accessibility. */
  blockedContent: ContentTarget[];
  /** Tarefas atrasadas nesse intervalo, pra tela de bloqueio. */
  overdue: TimelineOverdueTask[];
}

export interface Timeline {
  schemaVersion: typeof TIMELINE_SCHEMA_VERSION;
  /** Cresce a cada snapshot gravado (o JS controla). */
  version: number;
  generatedAtWall: number;
  /** Ordenadas por `at` crescente. */
  entries: TimelineEntry[];
}
