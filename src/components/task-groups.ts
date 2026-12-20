import { endOfDay } from 'date-fns';

import type { TaskView } from '@/features/tasks';
import { plannedOrDue } from '@/features/tasks/view-extra';

export interface OpenTaskGroups {
  /** Dívida: prazo vencido. */
  overdue: TaskView[];
  /** Planejadas pra hoje, ou pra um dia que já passou (prazo ainda valendo). */
  today: TaskView[];
  /** Planejadas pra depois de hoje. */
  upcoming: TaskView[];
  /** Sem data (não cobram). */
  undated: TaskView[];
}

/**
 * Separa as tarefas abertas em Atrasadas, Hoje (dia planejado de hoje ou anterior),
 * Próximas e Sem data, mantendo a ordem de entrada. Passos (sub-tarefas de tarefa
 * aberta) não entram: aparecem só dentro da tarefa pai.
 */
export function groupOpenTasks(tasks: readonly TaskView[], now: number): OpenTaskGroups {
  const groups: OpenTaskGroups = { overdue: [], today: [], upcoming: [], undated: [] };
  const endOfToday = endOfDay(now).getTime();
  for (const task of tasks) {
    if (task.isStep) continue;
    const when = plannedOrDue(task);
    if (task.phase === 'overdue') groups.overdue.push(task);
    else if (when === null) groups.undated.push(task);
    else if (when <= endOfToday) groups.today.push(task);
    else groups.upcoming.push(task);
  }
  return groups;
}

/** "1 tarefa atrasada", "3 tarefas atrasadas". */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
