// TypeScript puro: nenhum import de React Native, Expo ou Node (ver eslint.config.js).
import type { TaskStatus } from './types';

export type { TaskStatus };

export interface OverdueInput {
  status: TaskStatus;
  /** Vencimento em epoch ms. */
  dueAt: number;
}

/** Tarefa aberta cujo prazo já passou. Concluída ou arquivada nunca está atrasada. */
export function isOverdue(task: OverdueInput, now: number): boolean {
  return task.status === 'open' && now > task.dueAt;
}
