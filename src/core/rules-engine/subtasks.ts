// Sub-tarefas: só a tarefa pai cobra; as filhas são passos, como um checklist
// (REDESENHO-2026-12-20.md, seção 5; ADR 0014). Funções puras sobre a lista de tarefas.
//
// - Filha de pai ABERTO (ativo) nunca está vencida nem entra na dívida.
// - Filha cujo pai não está aberto (concluído, arquivado ou apagado) não é
//   especial: volta a ser uma tarefa comum, com o prazo dela.
// - Concluir a pai conclui as filhas abertas (em qualquer nível).
import { isOverdue } from './overdue';
import type { Result, Task } from './types';

/** Tarefa com prazo (dueAt garantido). */
export type DatedTask = Task & { dueAt: number };

/** Pai da tarefa, se existe na lista e está aberto. */
export function activeParentOf(task: Task, tasks: readonly Task[]): Task | null {
  if (task.parentId === null) return null;
  const parent = tasks.find((t) => t.id === task.parentId);
  return parent !== undefined && parent.status === 'open' ? parent : null;
}

/** É passo de uma tarefa ativa (não cobra)? */
export function isActiveStep(task: Task, tasks: readonly Task[]): boolean {
  return activeParentOf(task, tasks) !== null;
}

/** Tarefas que podem cobrar: abertas, com prazo e que não são passo de pai ativo. */
export function chargingTasks(tasks: readonly Task[]): DatedTask[] {
  const openIds = new Set(tasks.filter((t) => t.status === 'open').map((t) => t.id));
  return tasks.filter(
    (t): t is DatedTask =>
      t.status === 'open' && t.dueAt !== null && !(t.parentId !== null && openIds.has(t.parentId)),
  );
}

/** Dívida em `now`: tarefas que cobram e já venceram. */
export function overdueTasks(tasks: readonly Task[], now: number): DatedTask[] {
  return chargingTasks(tasks).filter((t) => isOverdue(t, now));
}

/** Todas as descendentes (filhas, netas...) da tarefa `id`, sem a própria. */
export function descendantsOf(id: string, tasks: readonly Task[]): Task[] {
  const out: Task[] = [];
  const seen = new Set<string>([id]);
  let frontier = [id];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const t of tasks) {
      if (t.parentId !== null && frontier.includes(t.parentId) && !seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
        next.push(t.id);
      }
    }
    frontier = next;
  }
  return out;
}

/**
 * Conclui a tarefa e todas as descendentes abertas, no mesmo instante. Devolve a
 * tarefa e os passos concluídos junto (só os que estavam abertos).
 */
export function completeWithSteps(
  task: Task,
  tasks: readonly Task[],
  now: number,
): Result<{ task: Task; steps: Task[] }> {
  if (task.status === 'done') return { ok: false, error: 'A tarefa já foi concluída.' };
  if (task.status === 'archived') {
    return { ok: false, error: 'A tarefa foi arquivada e não pode ser concluída.' };
  }
  const steps = descendantsOf(task.id, tasks)
    .filter((t) => t.status === 'open')
    .map((t): Task => ({ ...t, status: 'done', doneAt: now }));
  return { ok: true, value: { task: { ...task, status: 'done', doneAt: now }, steps } };
}
