// Agregação do relatório. Funções puras: recebem tarefas, eventos de guarda e
// linhas de usage_daily já lidos do banco e devolvem os números da tela.
import { reconstructOffIntervals, type Task, type UtcOffsetMinutes } from '@/core/rules-engine';

import { REPORT_APPS, type ReportAppKey } from './apps';
import { localDays, type Range } from './period';

// ---------- Entradas ----------

/** Linha de guard_events (mesmo formato da tabela). */
export interface ReportGuardEvent {
  type: string;
  at: number;
  meta: string | null;
}

/** Linha de usage_daily. */
export interface ReportUsageRow {
  day: string;
  package: string;
  foregroundMs: number;
  opens: number;
}

/** Tipos de guard_events que o relatório lê (o resto, como accessibility_seen, fica de fora). */
export const REPORT_EVENT_TYPES = [
  'blocked_app',
  'blocked_content',
  'friction_back',
  'friction_continued',
  'service_started',
  'service_stopped',
  'permission_missing',
  'time_changed',
  'guard_off',
  'guard_on',
] as const;

/** Causas de bloqueio desligado da frente de saúde (ADR 0007). */
export const GUARD_HEALTH_TYPES = ['guard_off', 'guard_on'] as const;

/** Tipos que dizem se o serviço do bloqueio estava ligado. */
export const SERVICE_STATE_TYPES = ['service_started', 'service_stopped'] as const;

export interface ReportInput {
  range: Range;
  offset: UtcOffsetMinutes;
  tasks: readonly Task[];
  /**
   * Eventos do intervalo. Para o tempo de bloqueio desligado, inclua também o
   * último evento de estado do serviço antes de `range.from` (os de fora do
   * intervalo não entram nas contagens).
   */
  guardEvents: readonly ReportGuardEvent[];
  /** Linhas de usage_daily (as de dias fora do intervalo são ignoradas). */
  usage: readonly ReportUsageRow[];
}

// ---------- Saída ----------

export interface AppScreenTime {
  key: ReportAppKey;
  label: string;
  foregroundMs: number;
  opens: number;
}

export interface Report {
  range: Range;
  screenTime: {
    apps: AppScreenTime[];
    totalMs: number;
    /** Dias do intervalo com alguma linha em usage_daily (0 = sem dado de uso). */
    daysWithData: number;
    daysInRange: number;
  };
  avoided: {
    /** App inteiro bloqueado (TikTok, Kwai). */
    blockedApp: number;
    /** Reels ou Shorts bloqueados (Accessibility). */
    blockedContent: number;
    /** Desistiu na camada de atrito. */
    frictionBack: number;
    total: number;
    /** Passou pela camada de atrito e abriu mesmo assim. */
    frictionContinued: number;
  };
  debts: {
    /** Tarefas cujo prazo venceu no intervalo sem estarem concluídas a tempo. */
    overdue: number;
    /** Concluídas no intervalo (no prazo + com atraso). */
    completed: number;
    completedOnTime: number;
    /** Concluídas com atraso no intervalo: dívida paga. */
    paidLate: number;
    /** Arquivadas com justificativa no intervalo (Acertos). */
    archived: number;
    /** Tempo com pelo menos uma tarefa atrasada, dentro do intervalo. */
    debtMs: number;
  };
  health: {
    /** Tempo com o serviço do bloqueio desligado, dentro do intervalo. */
    guardOffMs: number;
    serviceStopped: number;
    permissionMissing: number;
    timeChanged: number;
  };
}

// ---------- Intervalos ----------

type Interval = readonly [number, number];

/** Corta cada intervalo no range, junta os sobrepostos e soma a duração. */
export function unionLength(intervals: readonly Interval[], range: Range): number {
  const clipped = intervals
    .map(([a, b]) => [Math.max(a, range.from), Math.min(b, range.to)] as const)
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  let total = 0;
  let start = Number.NaN;
  let end = Number.NaN;
  for (const [a, b] of clipped) {
    if (Number.isNaN(start) || a > end) {
      if (!Number.isNaN(start)) total += end - start;
      start = a;
      end = b;
    } else if (b > end) {
      end = b;
    }
  }
  if (!Number.isNaN(start)) total += end - start;
  return total;
}

/**
 * Intervalo em que a tarefa ficou atrasada. Mesma regra do isOverdue do
 * rules-engine (aberta e `now > dueAt`): começa no vencimento e termina quando
 * foi concluída ou arquivada. Aberta continua atrasada sem fim. null se nunca atrasou.
 */
export function overdueInterval(task: Task): Interval | null {
  // Sem prazo nunca atrasa.
  if (task.dueAt === null) return null;
  const resolvedAt =
    task.status === 'done'
      ? task.doneAt
      : task.status === 'archived'
        ? task.archivedAt
        : Number.POSITIVE_INFINITY;
  // Concluída/arquivada sem data registrada: não dá pra saber, não conta.
  if (resolvedAt === null || resolvedAt <= task.dueAt) return null;
  return [task.dueAt, resolvedAt];
}

/** Tempo com alguma tarefa atrasada dentro do intervalo (sobreposições contam uma vez). */
export function debtMs(tasks: readonly Task[], range: Range): number {
  const intervals: Interval[] = [];
  for (const task of tasks) {
    const interval = overdueInterval(task);
    if (interval) intervals.push(interval);
  }
  return unionLength(intervals, range);
}

function parseMeta(meta: string | null): Record<string, unknown> | null {
  if (!meta) return null;
  try {
    const parsed: unknown = JSON.parse(meta);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Intervalos com o serviço do bloqueio desligado, a partir do log:
 * - service_stopped liga o "desligado" até o próximo service_started (ou até o fim);
 * - service_started com `recovered` (o serviço morreu sem avisar) conta desligado
 *   desde a última batida (`lastHeartbeat`) até ali.
 * - guard_off/guard_on (serviço morto, permissão revogada) entram pela mesma
 *   reconstrução da dívida por ausência (rules-engine), pra os dois contarem igual.
 * O primeiro evento de estado pode vir de antes do intervalo; o corte é no final.
 * Intervalos sobrepostos são unidos por quem soma (unionLength).
 */
export function guardOffIntervals(events: readonly ReportGuardEvent[], end: number): Interval[] {
  const state = events
    .filter((e) => e.type === 'service_started' || e.type === 'service_stopped')
    .slice()
    .sort((a, b) => a.at - b.at);
  const intervals: Interval[] = [];
  let offSince: number | null = null;
  for (const event of state) {
    if (event.type === 'service_stopped') {
      if (offSince === null) offSince = event.at;
      continue;
    }
    if (offSince !== null) {
      intervals.push([offSince, event.at]);
      offSince = null;
      continue;
    }
    const meta = parseMeta(event.meta);
    const heartbeat = meta?.recovered === true ? meta.lastHeartbeat : undefined;
    if (typeof heartbeat === 'number' && heartbeat < event.at) {
      intervals.push([heartbeat, event.at]);
    }
  }
  if (offSince !== null && end > offSince) intervals.push([offSince, end]);

  const signals = events
    .filter((e) => e.type === 'guard_off' || e.type === 'guard_on' || e.type === 'time_changed')
    .map((e) => ({ type: e.type, at: e.at, meta: parseMeta(e.meta) }));
  for (const off of reconstructOffIntervals(signals, end)) {
    if (off.end > off.from) intervals.push([off.from, off.end]);
  }
  return intervals;
}

// ---------- Relatório ----------

const inRange = (at: number | null, range: Range): at is number =>
  at !== null && at >= range.from && at < range.to;

export function buildReport(input: ReportInput): Report {
  const { range, offset, guardEvents, usage } = input;
  // Só a tarefa pai cobra: passo de outra tarefa nunca foi dívida (ADR 0014).
  const ids = new Set(input.tasks.map((t) => t.id));
  const tasks = input.tasks.filter((t) => t.parentId === null || !ids.has(t.parentId));

  // Tempo de tela: usage_daily é por dia, então conta o dia inteiro de cada dia
  // que encosta no intervalo.
  const days = new Set(localDays(range, offset).map((d) => d.day));
  const byPackage = new Map<string, { foregroundMs: number; opens: number }>();
  const daysWithData = new Set<string>();
  for (const row of usage) {
    if (!days.has(row.day)) continue;
    daysWithData.add(row.day);
    const acc = byPackage.get(row.package) ?? { foregroundMs: 0, opens: 0 };
    acc.foregroundMs += row.foregroundMs;
    acc.opens += row.opens;
    byPackage.set(row.package, acc);
  }
  const apps = REPORT_APPS.map((app) => ({
    key: app.key,
    label: app.label,
    foregroundMs: byPackage.get(app.package)?.foregroundMs ?? 0,
    opens: byPackage.get(app.package)?.opens ?? 0,
  }));

  // Eventos de guarda: só os de dentro do intervalo contam.
  const count = new Map<string, number>();
  for (const event of guardEvents) {
    if (!inRange(event.at, range)) continue;
    count.set(event.type, (count.get(event.type) ?? 0) + 1);
  }
  const n = (type: string) => count.get(type) ?? 0;

  // Dívidas.
  let overdue = 0;
  let completedOnTime = 0;
  let paidLate = 0;
  let archived = 0;
  for (const task of tasks) {
    // Sem prazo não cobra.
    if (task.dueAt === null) continue;
    const onTime = task.doneAt !== null && task.doneAt <= task.dueAt;
    // Venceu no intervalo (dueAt < to <= agora) sem ter sido concluída a tempo.
    if (inRange(task.dueAt, range) && !onTime) overdue += 1;
    if (task.status === 'done' && inRange(task.doneAt, range)) {
      if (onTime) completedOnTime += 1;
      else paidLate += 1;
    }
    if (task.status === 'archived' && inRange(task.archivedAt, range)) archived += 1;
  }

  return {
    range,
    screenTime: {
      apps,
      totalMs: apps.reduce((sum, app) => sum + app.foregroundMs, 0),
      daysWithData: daysWithData.size,
      daysInRange: days.size,
    },
    avoided: {
      blockedApp: n('blocked_app'),
      blockedContent: n('blocked_content'),
      frictionBack: n('friction_back'),
      total: n('blocked_app') + n('blocked_content') + n('friction_back'),
      frictionContinued: n('friction_continued'),
    },
    debts: {
      overdue,
      completed: completedOnTime + paidLate,
      completedOnTime,
      paidLate,
      archived,
      debtMs: debtMs(tasks, range),
    },
    health: {
      guardOffMs: unionLength(guardOffIntervals(guardEvents, range.to), range),
      serviceStopped: n('service_stopped'),
      permissionMissing: n('permission_missing'),
      timeChanged: n('time_changed'),
    },
  };
}

// ---------- Comparação ----------

export type Trend = 'up' | 'down' | 'same';

/** Diferença entre o período e o de comparação. */
export function compare(current: number, previous: number): { diff: number; trend: Trend } {
  const diff = current - previous;
  return { diff, trend: diff > 0 ? 'up' : diff < 0 ? 'down' : 'same' };
}
