// Regras puras da aba Uso: agrupar o tempo de tela por dia, porcentagem por app,
// barras por hora e o resumo "tempo de tela + tarefas do dia". Recebem `now` e o
// fuso (UtcOffsetMinutes) de quem chama; nada aqui lê o relógio nem o aparelho.
import type { Task, UtcOffsetMinutes } from '@/core/rules-engine';
import type { ReportUsageRow } from '@/features/report/aggregate';
import { REPORT_APPS } from '@/features/report/apps';
import { formatDuration } from '@/features/report/format';
import { dayKey, startOfLocalDay } from '@/features/report/period';

/** Um dia local: chave "AAAA-MM-DD" e limites [from, to). */
export interface UsageDay {
  key: string;
  from: number;
  to: number;
}

/** Dia local `daysBack` dias antes de hoje (0 = hoje). */
export function usageDay(now: number, offset: UtcOffsetMinutes, daysBack = 0): UsageDay {
  const from = startOfLocalDay(now, offset, -daysBack);
  return { key: dayKey(from, offset), from, to: startOfLocalDay(from, offset, 1) };
}

/** Navegação entre dias: nunca passa de hoje (0) e nunca é positiva. */
export function clampDaysBack(daysBack: number): number {
  return Math.max(0, Math.floor(daysBack));
}

const WEEKDAYS = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "Hoje", "Ontem" ou "sáb., 19 dez". */
export function dayTitle(day: UsageDay, now: number, offset: UtcOffsetMinutes): string {
  const today = startOfLocalDay(now, offset);
  if (day.from === today) return 'Hoje';
  if (day.from === startOfLocalDay(today, offset, -1)) return 'Ontem';
  const d = new Date(day.from + offset * 60 * 1000);
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

// ---------- Tempo por app ----------

export interface AppShare {
  package: string;
  label: string;
  ms: number;
  /** 0 a 100, arredondada; a soma pode diferir de 100 por arredondamento. */
  percent: number;
}

export interface DayUsage {
  totalMs: number;
  /** Maior primeiro; só apps com tempo. */
  apps: AppShare[];
}

const LABELS = new Map(REPORT_APPS.map((app) => [app.package, app.label]));

/** Nome amigável do pacote; sem cadastro, o próprio pacote. */
export function appLabel(pkg: string): string {
  return LABELS.get(pkg) ?? pkg;
}

/** Soma e porcentagens do dia a partir das linhas de usage_daily (outros dias são ignorados). */
export function dayUsage(rows: readonly ReportUsageRow[], dayKeyValue: string): DayUsage {
  const byPackage = new Map<string, number>();
  for (const row of rows) {
    if (row.day !== dayKeyValue || row.foregroundMs <= 0) continue;
    byPackage.set(row.package, (byPackage.get(row.package) ?? 0) + row.foregroundMs);
  }
  const totalMs = [...byPackage.values()].reduce((sum, ms) => sum + ms, 0);
  const apps = [...byPackage.entries()]
    .map(([pkg, ms]) => ({
      package: pkg,
      label: appLabel(pkg),
      ms,
      percent: totalMs > 0 ? Math.round((ms / totalMs) * 100) : 0,
    }))
    .sort((a, b) => b.ms - a.ms || a.label.localeCompare(b.label));
  return { totalMs, apps };
}

// ---------- Barras ----------

export interface Bar {
  label: string;
  ms: number;
  /** 0 a 1, em relação à maior barra (0 se todas forem zero). */
  ratio: number;
}

function withRatio(items: { label: string; ms: number }[]): Bar[] {
  const max = Math.max(0, ...items.map((i) => i.ms));
  return items.map((i) => ({ ...i, ratio: max > 0 ? i.ms / max : 0 }));
}

/** 24 janelas [from, to) de uma hora (dia de 23 ou 25 h divide em 24 partes iguais). */
export function hourWindows(day: UsageDay): { hour: number; from: number; to: number }[] {
  const step = (day.to - day.from) / 24;
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    from: Math.round(day.from + hour * step),
    to: Math.round(day.from + (hour + 1) * step),
  }));
}

/** Barras por hora do dia (0 a 23) a partir do tempo medido em cada janela. */
export function hourBars(msByHour: readonly number[]): Bar[] {
  return withRatio(
    Array.from({ length: 24 }, (_, hour) => ({
      label: String(hour),
      ms: Math.max(0, msByHour[hour] ?? 0),
    })),
  );
}

/** Barras por app (quando o dia não tem dado por hora), já na ordem de `dayUsage`. */
export function appBars(usage: DayUsage): Bar[] {
  return withRatio(usage.apps.map((a) => ({ label: a.label, ms: a.ms })));
}

/** Qual gráfico mostrar: por hora se a hora tem dado; senão por app; senão nenhum. */
export function chartKind(
  msByHour: readonly number[] | null,
  usage: DayUsage,
): 'hour' | 'app' | 'none' {
  if (msByHour && msByHour.some((ms) => ms > 0)) return 'hour';
  return usage.apps.length > 0 ? 'app' : 'none';
}

// ---------- Tarefas do dia ----------

export interface TaskDaySummary {
  total: number;
  done: number;
}

const inDay = (at: number | null, day: UsageDay) => at !== null && at >= day.from && at < day.to;

/**
 * Tarefas do dia: as com prazo ou data planejada no dia, mais as concluídas no
 * dia (feita = doneAt no dia). Passos de outra tarefa não entram. Cada tarefa
 * conta uma vez, mesmo vindo de mais de uma lista.
 */
export function taskDaySummary(tasks: readonly Task[], day: UsageDay): TaskDaySummary {
  const seen = new Map<string, Task>();
  for (const t of tasks) if (t.parentId === null) seen.set(t.id, t);
  let total = 0;
  let done = 0;
  for (const t of seen.values()) {
    const finished = t.status === 'done' && inDay(t.doneAt, day);
    if (finished) done += 1;
    if (finished || inDay(t.dueAt, day) || inDay(t.plannedAt, day)) total += 1;
  }
  return { total, done };
}

/** "50 min de tela, 3 de 5 tarefas feitas". */
export function daySummaryText(totalMs: number | null, tasks: TaskDaySummary): string {
  const screen = totalMs === null ? 'sem dado de tela' : `${formatDuration(totalMs)} de tela`;
  if (tasks.total === 0) return `${screen}, nenhuma tarefa no dia`;
  const word = tasks.total === 1 ? 'tarefa feita' : 'tarefas feitas';
  return `${screen}, ${tasks.done} de ${tasks.total} ${word}`;
}
