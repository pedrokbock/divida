// Recorrência (REDESENHO-2026-12-20.md, seção 5; ADR 0014; rotinas em routine.ts).
// Cada ocorrência é uma tarefa própria, ligada à rotina por `recurrenceId`. Cada
// ocorrência vencida é uma dívida separada: três dias sem estudar são três
// dívidas, e cada uma fica até concluir ou arquivar com justificativa. A próxima
// ocorrência nasce no dia certo (routine.ts) e nunca apaga a atrasada.
import { overdueTasks } from './subtasks';
import type { Task } from './types';

/** Dívida de cada recorrência: { idDaRotina: [ocorrências atrasadas, mais antiga primeiro] }. */
export function overdueByRecurrence(tasks: readonly Task[], now: number): Record<string, Task[]> {
  const out: Record<string, Task[]> = {};
  for (const task of overdueTasks(tasks, now)) {
    if (task.recurrenceId === null) continue;
    (out[task.recurrenceId] ??= []).push(task);
  }
  for (const list of Object.values(out)) list.sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0));
  return out;
}
