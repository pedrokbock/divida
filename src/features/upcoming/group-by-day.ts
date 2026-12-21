// Agrupamento da aba Em breve: funções puras (recebem `now`), sem React.
// Dia local, igual ao resto do app. Dia da tarefa = plannedAt ?? dueAt.
import { addDays, addMonths, format, startOfDay, startOfMonth, startOfWeek } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';

/** O mínimo que o agrupamento precisa de uma tarefa. */
export interface DatedTask {
  plannedAt: number | null;
  dueAt: number | null;
}

/** O mínimo que o agrupamento precisa de um evento da agenda. */
export interface DatedEvent {
  id: string;
  start: number;
  end: number;
  allDay: boolean;
}

/** Chave do dia local ("2026-12-20"). Ordena como texto. */
export function dayKey(at: number): string {
  return format(at, 'yyyy-MM-dd');
}

/** Dia (epoch ms, 00:00 local) da tarefa, ou null se não tem data nenhuma. */
export function taskDay(task: DatedTask): number | null {
  const at = task.plannedAt ?? task.dueAt;
  // Data corrompida (NaN, texto vindo do banco) vira "sem data" em vez de derrubar a tela.
  if (at === null || typeof at !== 'number' || !Number.isFinite(at)) return null;
  return startOfDay(at).getTime();
}

export interface DayGroup<T, E> {
  key: string;
  /** 00:00 local do dia. */
  day: number;
  tasks: T[];
  events: E[];
}

export interface UpcomingGroups<T, E> {
  /** Tarefas com dia antes de hoje (a dívida aparece em Hoje; aqui só um aviso). */
  earlier: T[];
  /** Dias de `from` em diante que têm tarefa ou evento, em ordem. */
  days: DayGroup<T, E>[];
  /** Tarefas sem data. */
  undated: T[];
}

function byStart(a: DatedEvent, b: DatedEvent): number {
  return (
    Number(b.allDay) - Number(a.allDay) ||
    a.start - b.start ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/**
 * Agrupa por dia local, de `from` (padrão: hoje) em diante. Evento que cruza
 * dias aparece em cada um deles. A ordem das tarefas dentro do dia é a de
 * entrada. `horizonDays` limita até onde olhar os eventos (os de longe não
 * existem no cache mesmo).
 */
export function groupByDay<T extends DatedTask, E extends DatedEvent>(
  tasks: readonly T[],
  events: readonly E[],
  now: number,
  options: { from?: number; horizonDays?: number } = {},
): UpcomingGroups<T, E> {
  const today = startOfDay(now).getTime();
  const from = startOfDay(options.from ?? now).getTime();
  const horizon = options.horizonDays ?? 366;
  const limit = addDays(today, horizon).getTime();
  const map = new Map<string, DayGroup<T, E>>();
  const slot = (day: number) => {
    const key = dayKey(day);
    let g = map.get(key);
    if (!g) {
      g = { key, day, tasks: [], events: [] };
      map.set(key, g);
    }
    return g;
  };

  const earlier: T[] = [];
  const undated: T[] = [];
  for (const t of tasks) {
    const day = taskDay(t);
    if (day === null) undated.push(t);
    else if (day < today) earlier.push(t);
    else if (day >= from) slot(day).tasks.push(t);
  }

  for (const e of events) {
    // `end` é exclusivo: evento que termina à meia-noite não toca o dia seguinte.
    const last = startOfDay(Math.max(e.start, e.end - 1)).getTime();
    for (let d = Math.max(startOfDay(e.start).getTime(), from); d <= last && d < limit;) {
      slot(d).events.push(e);
      d = addDays(d, 1).getTime();
    }
  }
  for (const g of map.values()) g.events.sort(byStart);

  return {
    earlier,
    days: [...map.values()].sort((a, b) => a.day - b.day),
    undated,
  };
}

/** Contagem de tarefas (com data) por dia, de hoje em diante. */
export function countByDay(tasks: readonly DatedTask[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of tasks) {
    const day = taskDay(t);
    if (day === null) continue;
    const key = dayKey(day);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

export interface DayCell {
  key: string;
  day: number;
  /** Número do dia no mês. */
  label: number;
  count: number;
  isToday: boolean;
  isPast: boolean;
  /** Só no calendário do mês: dia de outro mês, mostrado esmaecido. */
  outside: boolean;
}

function cell(
  day: number,
  today: number,
  counts: ReadonlyMap<string, number>,
  outside = false,
): DayCell {
  const key = dayKey(day);
  return {
    key,
    day,
    label: new Date(day).getDate(),
    count: counts.get(key) ?? 0,
    isToday: day === today,
    isPast: day < today,
    outside,
  };
}

/** Os 7 dias (segunda a domingo) da semana de `now` deslocada `weekOffset` semanas. */
export function weekStrip(
  now: number,
  weekOffset: number,
  counts: ReadonlyMap<string, number>,
): DayCell[] {
  const today = startOfDay(now).getTime();
  const start = addDays(startOfWeek(now, { weekStartsOn: 1 }), weekOffset * 7);
  return Array.from({ length: 7 }, (_, i) => cell(addDays(start, i).getTime(), today, counts));
}

/** Mês de `now` deslocado `monthOffset` meses, em semanas completas (seg a dom). */
export function monthGrid(
  now: number,
  monthOffset: number,
  counts: ReadonlyMap<string, number>,
): { month: number; weeks: DayCell[][] } {
  const today = startOfDay(now).getTime();
  const first = startOfMonth(addMonths(now, monthOffset));
  const gridStart = startOfWeek(first, { weekStartsOn: 1 });
  const weeks: DayCell[][] = [];
  for (let w = 0; w < 6; w++) {
    const row = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(gridStart, w * 7 + i);
      return cell(d.getTime(), today, counts, d.getMonth() !== first.getMonth());
    });
    // Sexta e sétima linhas só entram se tocam o mês.
    if (w >= 4 && row.every((c) => c.outside)) break;
    weeks.push(row);
  }
  return { month: first.getTime(), weeks };
}

/** Deslocamento em semanas de `day` em relação à semana de `now`. */
export function weekOffsetOf(day: number, now: number): number {
  const a = startOfWeek(now, { weekStartsOn: 1 });
  const b = startOfWeek(day, { weekStartsOn: 1 });
  return Math.round((b.getTime() - a.getTime()) / (7 * 24 * 3600 * 1000));
}

/** "Domingo, 20 dez." (sem o complemento de hoje/amanhã). */
export function dayLabel(day: number): string {
  const text = format(day, 'EEEE, d MMM', { locale: ptBR }).replace(/\.$/, '');
  return text.charAt(0).toUpperCase() + text.slice(1) + '.';
}

/** "Domingo, 20 dez. • Hoje" / "• Amanhã"; os outros dias só a data. */
export function dayHeading(day: number, now: number): string {
  const today = startOfDay(now).getTime();
  const base = dayLabel(day);
  if (day === today) return `${base} • Hoje`;
  if (day === addDays(today, 1).getTime()) return `${base} • Amanhã`;
  return base;
}

/**
 * Quantos dias mostrar a partir de `from`: até o último dia com tarefa ou evento,
 * no mínimo `min` e no máximo `max` (os vazios no meio entram, só ficam apagados).
 */
export function sequenceLength(
  days: readonly { day: number }[],
  from: number,
  options: { min?: number; max?: number } = {},
): number {
  const min = options.min ?? 14;
  const max = options.max ?? 120;
  const start = startOfDay(from).getTime();
  let last = 0;
  for (const d of days) {
    const n = Math.round((d.day - start) / 86_400_000) + 1;
    if (n > last) last = n;
  }
  return Math.min(max, Math.max(min, last));
}

/** Todos os dias em sequência (inclusive os vazios), de `from`, com o que cada um tem. */
export function daySequence<T, E>(
  groups: readonly DayGroup<T, E>[],
  from: number,
  count: number,
): DayGroup<T, E>[] {
  const byKey = new Map(groups.map((g) => [g.key, g]));
  const start = startOfDay(from);
  return Array.from({ length: Math.max(0, count) }, (_, i) => {
    const day = addDays(start, i).getTime();
    const key = dayKey(day);
    return byKey.get(key) ?? { key, day, tasks: [], events: [] };
  });
}

/** Item da lista compacta: um dia com conteúdo ou uma lacuna de dias vazios. */
export type CompactItem<T, E> =
  { type: 'day'; day: DayGroup<T, E> } | { type: 'gap'; key: string; from: number; until: number };

export interface CompactDays<T, E> {
  items: CompactItem<T, E>[];
  /** Dias com conteúdo que ficaram além da janela (carregar mais mostra). */
  hiddenDays: number;
  /** Primeiro dia com conteúdo além da janela, ou null. */
  nextDay: number | null;
}

/**
 * Só os dias com tarefa ou evento dentro de `windowDays` a partir de `from`; os vazios
 * entre eles viram uma lacuna ("Nada até 28 dez."). Sem lacuna final (depois do último
 * dia com conteúdo não há o que dizer).
 */
export function compactDays<T, E>(
  days: readonly DayGroup<T, E>[],
  from: number,
  windowDays: number,
): CompactDays<T, E> {
  const start = startOfDay(from).getTime();
  const limit = addDays(start, Math.max(0, windowDays)).getTime();
  const filled = days.filter((d) => d.day >= start && (d.tasks.length > 0 || d.events.length > 0));
  const visible = filled.filter((d) => d.day < limit);
  const hidden = filled.filter((d) => d.day >= limit);
  const items: CompactItem<T, E>[] = [];
  let cursor = start;
  for (const d of visible) {
    if (d.day > cursor) {
      items.push({
        type: 'gap',
        key: `gap-${dayKey(cursor)}`,
        from: cursor,
        until: addDays(d.day, -1).getTime(),
      });
    }
    items.push({ type: 'day', day: d });
    cursor = addDays(d.day, 1).getTime();
  }
  return { items, hiddenDays: hidden.length, nextDay: hidden[0]?.day ?? null };
}

/** "Nada até 28 dez." (vários dias) ou "Nada em 22 dez." (um dia só). */
export function gapLabel(from: number, until: number): string {
  const fmt = (d: number) => format(d, 'd MMM', { locale: ptBR }).replace(/\.$/, '') + '.';
  return from === until ? `Nada em ${fmt(until)}` : `Nada até ${fmt(until)}`;
}
