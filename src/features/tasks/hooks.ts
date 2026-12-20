// Hooks reativos de tarefas. Atualizam quando o banco muda (useLiveQuery) e
// quando o tempo passa (fim do rascunho, vencimento), sem a tela precisar pedir.
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useEffect, useMemo, useState } from 'react';

import type { Label, Project, Section, Task } from '@/core/rules-engine';
import {
  labelsQuery,
  projectsQuery,
  rowToLabel,
  rowToProject,
  rowToSection,
  sectionsQuery,
} from '@/data/organization-repo';
import {
  archivedTasksQuery,
  doneTasksQuery,
  openTasksQuery,
  rowToTask,
  taskByIdQuery,
  taskLabelsQuery,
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

/** Ids das tarefas abertas: dizem se o pai de um passo está ativo (passo de pai ativo não cobra). */
function useOpenIds(): ReadonlySet<string> {
  const { data } = useLiveQuery(openTasksQuery());
  return useMemo(() => new Set((data ?? EMPTY).map((r) => r.id)), [data]);
}

function useTaskViews(rows: TaskRow[] | undefined, openIds: ReadonlySet<string>): TaskView[] {
  const tasks = useMemo(() => (rows ?? EMPTY).map(rowToTask), [rows]);
  const current = useNow(tasks);
  return useMemo(
    () => tasks.map((t) => toTaskView(t, current, openIds)),
    [tasks, current, openIds],
  );
}

/** Abertas: com prazo primeiro (mais cedo antes), sem data no fim. Inclui os passos (`isStep`). */
export function useOpenTasks(): TaskView[] {
  const { data } = useLiveQuery(openTasksQuery());
  const openIds = useMemo(() => new Set((data ?? EMPTY).map((r) => r.id)), [data]);
  return useTaskViews(data, openIds);
}

/**
 * Uma tarefa pelo id: undefined enquanto a primeira leitura não volta, null se
 * não existe (ou se a leitura falhou), a tarefa caso contrário.
 */
export function useTask(id: string): TaskView | null | undefined {
  const { data, error, updatedAt } = useLiveQuery(taskByIdQuery(id), [id]);
  const openIds = useOpenIds();
  const views = useTaskViews(data, openIds);
  if (error) return null;
  if (updatedAt === undefined) return undefined;
  return views[0] ?? null;
}

export function useShameList(): TaskView[] {
  const { data } = useLiveQuery(archivedTasksQuery());
  return useTaskViews(data, useOpenIds());
}

export function useDoneTasks(): TaskView[] {
  const { data } = useLiveQuery(doneTasksQuery());
  return useTaskViews(data, useOpenIds());
}

export function useDebt(): { hasDebt: boolean; overdue: TaskView[] } {
  const open = useOpenTasks();
  return useMemo(() => {
    const overdue = open.filter((t) => t.phase === 'overdue');
    return { hasDebt: overdue.length > 0, overdue };
  }, [open]);
}

// ---------- Organização: projetos, seções, etiquetas ----------

const NONE: never[] = [];

/** Projetos pela ordem manual (a Entrada vem primeiro). */
export function useProjects(): Project[] {
  const { data } = useLiveQuery(projectsQuery());
  return useMemo(() => (data ?? NONE).map(rowToProject), [data]);
}

/** Seções pela ordem manual; com `projectId`, só as desse projeto. */
export function useSections(projectId?: string): Section[] {
  const { data } = useLiveQuery(sectionsQuery());
  return useMemo(
    () =>
      (data ?? NONE)
        .map(rowToSection)
        .filter((s) => projectId === undefined || s.projectId === projectId),
    [data, projectId],
  );
}

/** Etiquetas em ordem alfabética. */
export function useLabels(): Label[] {
  const { data } = useLiveQuery(labelsQuery());
  return useMemo(() => (data ?? NONE).map(rowToLabel), [data]);
}

/** Etiquetas de cada tarefa: { idDaTarefa: [idDaEtiqueta, ...] } (tarefa sem etiqueta não aparece). */
export function useTaskLabelMap(): Record<string, string[]> {
  const { data } = useLiveQuery(taskLabelsQuery());
  return useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const row of data ?? NONE) (map[row.taskId] ??= []).push(row.labelId);
    return map;
  }, [data]);
}
