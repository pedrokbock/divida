// Hooks de leitura usados pelas linhas e pelo detalhe da tarefa: passos e
// os dados de projeto/etiquetas de cada linha.
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useCallback, useMemo } from 'react';

import type { Label, Project, Task } from '@/core/rules-engine';
import { INBOX_PROJECT_ID } from '@/core/rules-engine';
import { allTasksQuery, rowToTask } from '@/data/tasks-repo';
import { useLabels, useProjects, useTaskLabelMap } from '@/features/tasks';
import { stepsOf, stepStatsByParent, type StepStats } from '@/features/tasks/view-extra';

const NONE: never[] = [];

function useAllTasks(): Task[] {
  const { data } = useLiveQuery(allTasksQuery());
  return useMemo(() => (data ?? NONE).map(rowToTask), [data]);
}

/** Passos (filhas diretas) da tarefa, em ordem. Atualiza quando o banco muda. */
export function useSteps(parentId: string): Task[] {
  const all = useAllTasks();
  return useMemo(() => stepsOf(parentId, all), [all, parentId]);
}

/** O que a linha da tarefa mostra além do título. */
export interface RowMeta {
  /** Projeto, ou null se for a Entrada (não vale destacar). */
  project: Project | null;
  labels: Label[];
  steps: StepStats | null;
}

/** Devolve `meta(tarefa)`; chame uma vez por tela e passe o resultado pra cada TaskRow. */
export function useTaskRowMeta(): (task: Pick<Task, 'id' | 'projectId'>) => RowMeta {
  const all = useAllTasks();
  const projects = useProjects();
  const labels = useLabels();
  const labelMap = useTaskLabelMap();
  const stats = useMemo(() => stepStatsByParent(all), [all]);
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const labelById = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels]);

  return useCallback(
    (task) => {
      const project =
        task.projectId === INBOX_PROJECT_ID ? null : (projectById.get(task.projectId) ?? null);
      const ids = labelMap[task.id] ?? [];
      return {
        project,
        labels: ids.map((id) => labelById.get(id)).filter((l): l is Label => l !== undefined),
        steps: stats.get(task.id) ?? null,
      };
    },
    [projectById, labelById, labelMap, stats],
  );
}
