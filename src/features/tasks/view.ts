// Tarefa pronta pra tela e o cálculo de quando a tela precisa se atualizar
// sozinha (fim do rascunho, vencimento). Funções puras, testáveis sem React.
import { DRAFT_WINDOW_MS, taskPhase } from '@/core/rules-engine';
import type { Task, TaskPhase } from '@/core/rules-engine';

/** Tarefa pronta pra tela: fase calculada no instante atual. */
export interface TaskView extends Task {
  phase: TaskPhase;
  /** Fim da janela de rascunho (createdAt + 1h). */
  draftEndsAt: number;
}

export function toTaskView(task: Task, now: number): TaskView {
  return { ...task, phase: taskPhase(task, now), draftEndsAt: task.createdAt + DRAFT_WINDOW_MS };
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
    for (const at of [t.createdAt + DRAFT_WINDOW_MS, t.dueAt + 1]) {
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
