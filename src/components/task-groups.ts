import { isSameDay } from 'date-fns';

import type { TaskView } from '@/features/tasks';

export interface OpenTaskGroups {
  overdue: TaskView[];
  today: TaskView[];
  upcoming: TaskView[];
}

/**
 * Separa as tarefas abertas em Atrasadas, Hoje (vence no dia de `now`) e
 * Próximas, mantendo a ordem de entrada (por vencimento).
 */
export function groupOpenTasks(tasks: readonly TaskView[], now: number): OpenTaskGroups {
  const groups: OpenTaskGroups = { overdue: [], today: [], upcoming: [] };
  for (const task of tasks) {
    if (task.phase === 'overdue') groups.overdue.push(task);
    else if (isSameDay(task.dueAt, now)) groups.today.push(task);
    else groups.upcoming.push(task);
  }
  return groups;
}

/** "1 tarefa atrasada", "3 tarefas atrasadas". */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
