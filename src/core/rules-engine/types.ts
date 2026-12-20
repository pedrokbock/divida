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

/**
 * Desfazer conclusão: livre por 5 minutos (corrige um toque errado). Depois
 * ainda dá pra desfazer, mas se o prazo já venceu a dívida volta na hora.
 */
export const UNDO_WINDOW_MS = 5 * 60 * 1000;

/** Reagendamentos permitidos por tarefa travada, só antes de vencer. */
export const MAX_RESCHEDULES = 1;

/** Tamanho mínimo da justificativa para arquivar tarefa atrasada. */
export const ARCHIVE_REASON_MIN_LENGTH = 50;

/** Contrato travado por 21 dias. */
export const CONTRACT_LOCK_MS = 21 * 24 * 60 * 60 * 1000;

/** Afrouxar o contrato: espera de 24h depois do pedido (e só depois da trava). */
export const CONTRACT_LOOSEN_WAIT_MS = 24 * 60 * 60 * 1000;

/**
 * Dívida por ausência (ADR 0007): bloqueio desligado por mais que isto, com
 * contrato ativo e tela ligada, vira uma tarefa já vencida pra explicar.
 */
export const ABSENCE_THRESHOLD_MS = 2 * 60 * 60 * 1000;

/** Até quanto tempo pra trás o JS procura intervalos desligados no log de guarda. */
export const ABSENCE_LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000;
/** Camada de atrito (seção 3.6): respiro antes de abrir um app vigiado sem dívida. */
export const FRICTION_DELAY_MS = 10 * 1000;

/** Depois de seguir pelo atrito, o mesmo app não pergunta de novo por 15 min. */
export const FRICTION_GRACE_MS = 15 * 60 * 1000;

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

/** Prioridade do Todoist: 1 (mais alta) a 4 (padrão, sem destaque). */
export type Priority = 1 | 2 | 3 | 4;
export const DEFAULT_PRIORITY: Priority = 4;
export const PRIORITIES: readonly Priority[] = [1, 2, 3, 4];

/** Id estável do projeto Entrada (padrão de toda tarefa nova). Criado na migração e no boot. */
export const INBOX_PROJECT_ID = 'inbox';
export const INBOX_PROJECT_NAME = 'Entrada';

export interface Task {
  id: string;
  title: string;
  /** Tipo do prazo. Sem prazo (dueAt nulo) vale o padrão 'end_of_day' e não significa nada. */
  kind: TaskKind;
  /**
   * Prazo final em epoch ms. É o único campo que gera dívida (ADR 0014).
   * Nulo = tarefa sem data: existe, não cobra, não entra na timeline.
   */
  dueAt: number | null;
  /**
   * Data planejada em epoch ms: só organiza a semana (passou, fica vermelha, vai
   * pra outro dia de graça). Nunca gera dívida. Nulo = sem data planejada.
   */
  plannedAt: number | null;
  status: TaskStatus;
  doneAt: number | null;
  archivedAt: number | null;
  archiveReason: string | null;
  reschedules: number;
  createdAt: number;
  projectId: string;
  sectionId: string | null;
  /** Sub-tarefa: id da tarefa pai. Só a pai cobra (ver subtasks.ts). */
  parentId: string | null;
  priority: Priority;
  /** Ocorrência de uma rotina/recorrência (id da rotina). Cada ocorrência é uma tarefa própria. */
  recurrenceId: string | null;
  /** Ordem dentro do projeto/seção (menor primeiro). */
  sortOrder: number;
}

/** Valores de organização de uma tarefa recém-criada, sem projeto, data planejada nem pai. */
export const TASK_DEFAULTS = {
  plannedAt: null,
  projectId: INBOX_PROJECT_ID,
  sectionId: null,
  parentId: null,
  priority: DEFAULT_PRIORITY,
  recurrenceId: null,
  sortOrder: 0,
} as const satisfies Partial<Task>;

/** Projeto (a Entrada é o projeto fixo `INBOX_PROJECT_ID`). */
export interface Project {
  id: string;
  name: string;
  /** Cor em #RRGGBB. */
  color: string;
  favorite: boolean;
  sortOrder: number;
  createdAt: number;
}

export interface Section {
  id: string;
  projectId: string;
  name: string;
  sortOrder: number;
  createdAt: number;
}

export interface Label {
  id: string;
  name: string;
  /** Cor em #RRGGBB. */
  color: string;
  createdAt: number;
}

/** Fase da tarefa num instante, derivada (não fica no banco). */
export type TaskPhase =
  | 'undated' // sem prazo: não cobra, edita e apaga à vontade
  | 'draft' // primeira hora: edita, apaga
  | 'locked' // travada, dentro do prazo: só conclui (ou reagenda 1x)
  | 'overdue' // vencida e aberta: bloqueia; conclui ou arquiva
  | 'done'
  | 'archived';

/**
 * O que define o vencimento: o tipo e, se `timed`, o horário escolhido. Em
 * `end_of_day`, `day` ("AAAA-MM-DD", dia local) escolhe outro dia que não hoje.
 */
export type DueInput = { kind: 'end_of_day'; day?: string } | { kind: 'timed'; dueAt: number };

/** Campos opcionais de organização na criação (todos têm padrão). */
export interface NewTaskExtras {
  /** Padrão: Entrada. */
  projectId?: string;
  sectionId?: string | null;
  /** Sub-tarefa de outra tarefa. */
  parentId?: string | null;
  /** Padrão: 4. */
  priority?: Priority;
  /** Etiquetas (ids). */
  labelIds?: string[];
  /** Ocorrência de uma rotina/recorrência. */
  recurrenceId?: string | null;
  /**
   * Data planejada. Padrão: igual ao prazo (só data, sem prazo: a data vale como
   * prazo). Informada, pode ser diferente do prazo ("fazer terça, prazo sexta").
   */
  plannedAt?: number | null;
}

/**
 * Entrada para criar tarefa. `timed` exige `dueAt`; `end_of_day` calcula sozinho
 * (hoje, ou `day`); `none` cria a tarefa sem data (não cobra).
 */
export type NewTaskInput = { title: string } & NewTaskExtras &
  ({ kind: 'end_of_day'; day?: string } | { kind: 'timed'; dueAt: number } | { kind: 'none' });

export type TaskEventType =
  | 'created'
  | 'edited'
  | 'rescheduled'
  | 'done'
  | 'archived'
  | 'deleted'
  | 'uncompleted'
  | 'date_changed';

// ---------- Contrato e alvos de bloqueio ----------

/** Apps conhecidos que só têm vídeo curto (bloqueio de app inteiro). */
export type AppTarget = 'tiktok' | 'kwai';
/** Conteúdo bloqueado dentro de um app, via Accessibility. */
export type ContentTarget = 'instagram_reels' | 'youtube_shorts';

export const APP_TARGET_PACKAGES: Record<AppTarget, string> = {
  tiktok: 'com.zhiliaoapp.musically',
  kwai: 'com.kwai.video',
};

export const ALL_APP_TARGETS: readonly AppTarget[] = ['tiktok', 'kwai'];
export const ALL_CONTENT_TARGETS: readonly ContentTarget[] = ['instagram_reels', 'youtube_shorts'];

/** Pacote de cada conteúdo de vídeo curto que o Accessibility sabe barrar. */
export const CONTENT_TARGET_PACKAGES: Record<ContentTarget, string> = {
  instagram_reels: 'com.instagram.android',
  youtube_shorts: 'com.google.android.youtube',
};

/** O que bloquear no app: ele inteiro ou só a parte de vídeo curto (Reels, Shorts). */
export type BlockScope = 'app' | 'short_video';
/** Quando bloquear: o tempo todo (com contrato) ou só com dívida (tarefa atrasada ou foco). */
export type BlockWhen = 'always' | 'debt';

/** Regra de um app no contrato (tela Controle de uso). */
export interface AppRule {
  /** Pacote Android, ex.: com.instagram.android. */
  packageName: string;
  /** Nome pra mostrar na tela. Não entra na comparação de rigidez. */
  label: string;
  scope: BlockScope;
  when: BlockWhen;
}

/**
 * Regra do Controle de uso (ADR 0011): bloqueia o tempo todo, sem contrato e sem
 * tarefa. Existe enquanto estiver na lista; tirar da lista desliga na hora.
 */
export interface UsageRule {
  packageName: string;
  label: string;
  scope: BlockScope;
}

/** Espera antes de tirar ou afrouxar uma regra do Controle de uso (ADR 0011). */
export const USAGE_LOOSEN_DELAY_MS = 10 * 1000;

/**
 * Um contrato é uma versão das regras. O histórico fica no banco; vale o mais
 * recente com `effectiveAt <= agora`. Endurecer cria um contrato que vale na hora
 * e renova a trava; afrouxar cria um contrato com `effectiveAt` no futuro.
 */
export interface Contract {
  id: string;
  /** Uma regra por app, na ordem canônica (ver normalizeRules). */
  rules: AppRule[];
  /** A partir de quando este contrato vale. */
  effectiveAt: number;
  /** Até quando não pode ser afrouxado. */
  lockedUntil: number;
  createdAt: number;
}

// ---------- Timeline / snapshot (lido pelo Kotlin) ----------
// Formato documentado em docs/timeline-snapshot.md. Mudou aqui, muda lá e no Kotlin.
// Campo novo opcional pro Kotlin (ex.: watchedPackages, friction) não sobe a
// versão: o Kotlin antigo ignora e o novo trata a falta como "sem atrito".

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
  /**
   * Pacotes dos apps do contrato que vale nesse intervalo, com ou sem dívida.
   * Sem dívida, abrir um deles passa pela tela de atrito; com dívida, o bloqueio
   * (`blockedPackages`) tem prioridade.
   */
  watchedPackages: string[];
  /** Pacotes Android bloqueados inteiros (ex.: com.zhiliaoapp.musically). */
  blockedPackages: string[];
  /** Conteúdo bloqueado via Accessibility. */
  blockedContent: ContentTarget[];
  /** Tarefas atrasadas nesse intervalo, pra tela de bloqueio. */
  overdue: TimelineOverdueTask[];
  /**
   * Eventos "[foco]" da agenda valendo nesse intervalo (ver focus.ts). Opcional:
   * só aparece quando há algum, então snapshots sem agenda não mudam.
   */
  focus?: TimelineFocusEvent[];
}

/** Evento de foco valendo num intervalo da timeline. */
export interface TimelineFocusEvent {
  id: string;
  title: string;
  start: number;
  end: number;
}

/** Parâmetros da tela de atrito, lidos pelo Kotlin (com padrão se faltarem). */
export interface TimelineFriction {
  /** Espera (respiro) antes de liberar o botão de seguir. */
  delayMs: number;
  /** Depois de seguir, por quanto tempo o mesmo app abre sem atrito. */
  graceMs: number;
}

export interface Timeline {
  schemaVersion: typeof TIMELINE_SCHEMA_VERSION;
  /** Cresce a cada snapshot gravado (o JS controla). */
  version: number;
  generatedAtWall: number;
  friction: TimelineFriction;
  /** Ordenadas por `at` crescente. */
  entries: TimelineEntry[];
}
