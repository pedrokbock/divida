// Tarefa pronta pra tela e o cálculo de quando a tela precisa se atualizar
// sozinha (fim do rascunho, vencimento). Funções puras, testáveis sem React.
import { DRAFT_WINDOW_MS, taskPhase, undoWindowEndsAt } from '@/core/rules-engine';
import type { Task, TaskPhase } from '@/core/rules-engine';

/** Tarefa pronta pra tela: fase calculada no instante atual. */
export interface TaskView extends Task {
  phase: TaskPhase;
  /** Fim da janela de rascunho (createdAt + 1h). */
  draftEndsAt: number;
  /** Passo de uma tarefa aberta: não cobra (a fase nunca é 'overdue'). */
  isStep: boolean;
  /** Fim da janela livre de desfazer (só concluída), ou null. */
  undoEndsAt: number | null;
}

/**
 * `openIds`: ids das tarefas abertas, pra saber se o pai está ativo (passo de pai
 * ativo não cobra). Sem ele, a tarefa é tratada como comum.
 */
export function toTaskView(task: Task, now: number, openIds?: ReadonlySet<string>): TaskView {
  const isStep = task.parentId !== null && openIds?.has(task.parentId) === true;
  return {
    ...task,
    phase: taskPhase(task, now, { parentActive: isStep }),
    draftEndsAt: task.createdAt + DRAFT_WINDOW_MS,
    isStep,
    undoEndsAt: undoWindowEndsAt(task),
  };
}

/** Intervalo máximo entre atualizações do relógio da tela. */
export const CLOCK_TICK_MS = 30_000;

/**
 * Próximo instante, depois de `now`, em que a fase de alguma tarefa aberta muda:
 * fim do rascunho ou vencimento (atrasada vale a partir de dueAt + 1, ver isOverdue).
 * Null se nenhuma muda.
 */
export function nextPhaseChange(tasks: readonly Task[], now: number): number | null {
  let next: number | null = null;
  for (const t of tasks) {
    if (t.status !== 'open') continue;
    const changes = t.dueAt === null ? [] : [t.createdAt + DRAFT_WINDOW_MS, t.dueAt + 1];
    for (const at of changes) {
      if (at > now && (next === null || at < next)) next = at;
    }
  }
  return next;
}

/** Quanto esperar até a próxima atualização: no máximo CLOCK_TICK_MS, antes se uma fase mudar. */
export function delayUntilNextTick(tasks: readonly Task[], now: number): number {
  const next = nextPhaseChange(tasks, now);
  if (next === null) return CLOCK_TICK_MS;
  return Math.max(0, Math.min(CLOCK_TICK_MS, next - now));
}
