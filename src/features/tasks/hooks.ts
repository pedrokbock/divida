// Hooks reativos de tarefas. Atualizam quando o banco muda (useLiveQuery) e
// quando o tempo passa (fim do rascunho, vencimento), sem a tela precisar pedir.
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useEffect, useMemo, useState } from 'react';

import type { Task } from '@/core/rules-engine';
import {
  archivedTasksQuery,
  doneTasksQuery,
  openTasksQuery,
  rowToTask,
  taskByIdQuery,
  type TaskRow,
} from '@/data/tasks-repo';
import { now as clockNow } from '@/lib/clock';

import { delayUntilNextTick, toTaskView, type TaskView } from './view';

const EMPTY: TaskRow[] = [];

/**
 * Relógio da tela: devolve o instante atual e se atualiza a cada 30 s no máximo,
 * ou antes, exatamente quando a fase de alguma das tarefas muda.
 */
function useNow(tasks: readonly Task[]): number {
  const [current, setCurrent] = useState(clockNow);
  useEffect(() => {
    const timer = setTimeout(() => setCurrent(clockNow()), delayUntilNextTick(tasks, clockNow()));
    return () => clearTimeout(timer);
  }, [tasks, current]);
  return current;
}

function useTaskViews(rows: TaskRow[] | undefined): TaskView[] {
  const tasks = useMemo(() => (rows ?? EMPTY).map(rowToTask), [rows]);
  const current = useNow(tasks);
  return useMemo(() => tasks.map((t) => toTaskView(t, current)), [tasks, current]);
}

export function useOpenTasks(): TaskView[] {
  const { data } = useLiveQuery(openTasksQuery());
  return useTaskViews(data);
}

/**
 * Uma tarefa pelo id: undefined enquanto a primeira leitura não volta, null se
 * não existe (ou se a leitura falhou), a tarefa caso contrário.
 */
export function useTask(id: string): TaskView | null | undefined {
  const { data, error, updatedAt } = useLiveQuery(taskByIdQuery(id), [id]);
  const views = useTaskViews(data);
  if (error) return null;
  if (updatedAt === undefined) return undefined;
  return views[0] ?? null;
}

export function useShameList(): TaskView[] {
  const { data } = useLiveQuery(archivedTasksQuery());
  return useTaskViews(data);
}

export function useDoneTasks(): TaskView[] {
  const { data } = useLiveQuery(doneTasksQuery());
  return useTaskViews(data);
}

export function useDebt(): { hasDebt: boolean; overdue: TaskView[] } {
  const open = useOpenTasks();
  return useMemo(() => {
    const overdue = open.filter((t) => t.phase === 'overdue');
    return { hasDebt: overdue.length > 0, overdue };
  }, [open]);
}
