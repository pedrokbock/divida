// Concluídas agrupadas pelo dia da conclusão. Puro: recebe `now`.
import { format, isSameDay, startOfDay, subDays } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';

export interface DoneItem {
  id: string;
  doneAt: number | null;
  projectId: string;
}

export interface DoneDay<T> {
  /** "2026-12-20". */
  key: string;
  /** 00:00 local do dia. */
  day: number;
  label: string;
  tasks: T[];
}

/** "Hoje", "Ontem" ou "Segunda, 14 dez.". */
export function doneDayLabel(day: number, now: number): string {
  if (isSameDay(day, now)) return 'Hoje';
  if (isSameDay(day, subDays(now, 1))) return 'Ontem';
  const text = format(day, 'EEE, d MMM', { locale: ptBR }).replace(/\.$/, '');
  return text.charAt(0).toUpperCase() + text.slice(1) + '.';
}

/**
 * Concluídas (as mais recentes primeiro) em grupos por dia. `projectId` filtra um
 * projeto; `limit` corta a lista (paginação por "mostrar mais"). Sem data de
 * conclusão válida a tarefa fica de fora.
 */
export function groupDoneByDay<T extends DoneItem>(
  tasks: readonly T[],
  now: number,
  options: { projectId?: string | null; limit?: number } = {},
): { days: DoneDay<T>[]; total: number; shown: number } {
  const valid = tasks
    .filter(
      (t) =>
        typeof t.doneAt === 'number' &&
        Number.isFinite(t.doneAt) &&
        (!options.projectId || t.projectId === options.projectId),
    )
    .sort((a, b) => (b.doneAt as number) - (a.doneAt as number));
  const page = options.limit === undefined ? valid : valid.slice(0, options.limit);
  const days: DoneDay<T>[] = [];
  for (const t of page) {
    const day = startOfDay(t.doneAt as number).getTime();
    const key = format(day, 'yyyy-MM-dd');
    let group = days[days.length - 1];
    if (!group || group.key !== key) {
      group = { key, day, label: doneDayLabel(day, now), tasks: [] };
      days.push(group);
    }
    group.tasks.push(t);
  }
  return { days, total: valid.length, shown: page.length };
}
