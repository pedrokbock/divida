// Desfazer conclusão (REDESENHO-2026-12-20.md, seção 5; ADR 0014).
// - Até UNDO_WINDOW_MS (5 min) depois de concluir: livre, é só um toque errado.
// - Depois disso ainda dá pra desfazer, mas a tarefa volta ao que o relógio diz:
//   prazo já vencido = a dívida volta na hora; prazo no futuro = volta a aberta.
// Funções puras; o caso de uso grava o evento 'uncompleted'.
import { UNDO_WINDOW_MS, type Result, type Task } from './types';

/** 'free' = dentro dos 5 minutos; 'late' = depois da janela. */
export type UndoKind = 'free' | 'late';

export interface UndoOutcome {
  task: Task;
  kind: UndoKind;
  /** A tarefa reabriu já vencida: a dívida (e o bloqueio) voltam agora. */
  returnsDebt: boolean;
}

/** Fim da janela livre de desfazer, ou null se a tarefa não está concluída. */
export function undoWindowEndsAt(task: Task): number | null {
  return task.status === 'done' && task.doneAt !== null ? task.doneAt + UNDO_WINDOW_MS : null;
}

/** Ainda dá pra desfazer sem consequência? */
export function isUndoFree(task: Task, now: number): boolean {
  const end = undoWindowEndsAt(task);
  return end !== null && now <= end;
}

/**
 * Desfaz a conclusão: a tarefa volta a 'open' sem `doneAt`. `returnsDebt` diz se
 * ela reabre vencida (só vale pra quem tem prazo). Arquivada não se desfaz:
 * os Acertos são definitivos.
 */
export function uncompleteTask(task: Task, now: number): Result<UndoOutcome> {
  if (task.status === 'open') return { ok: false, error: 'A tarefa já está aberta.' };
  if (task.status === 'archived') {
    return { ok: false, error: 'Tarefa arquivada não volta: ela fica nos Acertos.' };
  }
  const reopened: Task = { ...task, status: 'open', doneAt: null };
  return {
    ok: true,
    value: {
      task: reopened,
      kind: isUndoFree(task, now) ? 'free' : 'late',
      returnsDebt: task.dueAt !== null && now > task.dueAt,
    },
  };
}

/**
 * Passos que foram concluídos junto com a pai (mesmo instante de conclusão) e
 * voltam a abrir com ela. Passo concluído antes, à mão, continua concluído.
 */
export function stepsToReopen(parent: Task, descendants: readonly Task[]): Task[] {
  if (parent.status !== 'done' || parent.doneAt === null) return [];
  return descendants.filter((t) => t.status === 'done' && t.doneAt === parent.doneAt);
}
