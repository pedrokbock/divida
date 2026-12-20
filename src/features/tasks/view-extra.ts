// Funções puras de apresentação dos recursos do modelo Todoist (ADR 0014):
// cor da prioridade, passos (sub-tarefas) e selos de data. Sem React nem banco.
import type { Priority, Task } from '@/core/rules-engine';
import { UNDO_WINDOW_MS } from '@/core/rules-engine';
import { priorityPalettes } from '@/constants/tokens.generated';

/**
 * Cor de cada prioridade, da paleta única (tokens.json). P4 (padrão) não tem destaque
 * aqui (null); quem precisa de cor também pra P4 usa `PriorityColors` do theme.
 * O laranja fica reservado pra dívida.
 */
export const PRIORITY_COLOR: Record<Priority, string | null> = {
  1: priorityPalettes.dark[1],
  2: priorityPalettes.dark[2],
  3: priorityPalettes.dark[3],
  4: null,
};

export function priorityName(priority: Priority): string {
  return `P${priority}`;
}

/** Passos (filhas diretas) da tarefa, pela ordem manual e, no empate, pela criação. */
export function stepsOf(parentId: string, tasks: readonly Task[]): Task[] {
  return tasks
    .filter((t) => t.parentId === parentId && t.status !== 'archived')
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt);
}

export interface StepStats {
  done: number;
  total: number;
}

/** Contagem de passos concluídos/total de cada tarefa que tem passos (arquivados não contam). */
export function stepStatsByParent(tasks: readonly Task[]): Map<string, StepStats> {
  const map = new Map<string, StepStats>();
  for (const t of tasks) {
    if (t.parentId === null || t.status === 'archived') continue;
    const stats = map.get(t.parentId) ?? { done: 0, total: 0 };
    stats.total += 1;
    if (t.status === 'done') stats.done += 1;
    map.set(t.parentId, stats);
  }
  return map;
}

/** "2/5" (concluídos/total). */
export function formatSteps(stats: StepStats): string {
  return `${stats.done}/${stats.total}`;
}

/** Quando a tarefa é planejada: a data planejada, ou o prazo se não houver. Nulo = sem data. */
export function plannedOrDue(task: Pick<Task, 'plannedAt' | 'dueAt'>): number | null {
  return task.plannedAt ?? task.dueAt;
}

export type DateHint = 'undated' | 'planned-passed' | null;

/**
 * Selo de data da linha da tarefa aberta:
 * - 'undated': sem data (não cobra);
 * - 'planned-passed': a data planejada já passou, mas o prazo final não (a tarefa
 *   pode ir pra outro dia de graça; só o prazo gera dívida).
 */
export function dateHint(
  task: Pick<Task, 'status' | 'plannedAt' | 'dueAt'>,
  now: number,
): DateHint {
  if (task.status !== 'open') return null;
  if (task.dueAt === null) return task.plannedAt === null ? 'undated' : null;
  if (task.plannedAt !== null && task.plannedAt !== task.dueAt) {
    if (task.plannedAt < now && task.dueAt >= now) return 'planned-passed';
  }
  return null;
}

/** Dentro dos 5 minutos em que desfazer a conclusão não custa nada? */
export function canUndoFree(task: Pick<Task, 'status' | 'doneAt'>, now: number): boolean {
  return task.status === 'done' && task.doneAt !== null && now <= task.doneAt + UNDO_WINDOW_MS;
}
