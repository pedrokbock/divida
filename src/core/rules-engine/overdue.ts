// TypeScript puro: nenhum import de React Native, Expo ou Node (ver eslint.config.js).
import type { TaskStatus } from './types';

export type { TaskStatus };

export interface OverdueInput {
  status: TaskStatus;
  /** Prazo final em epoch ms. Nulo = sem data: nunca vence. */
  dueAt: number | null;
}

/**
 * Tarefa aberta, com prazo, cujo prazo já passou. Concluída, arquivada ou sem
 * prazo nunca está atrasada. (Sub-tarefa de pai ativo também nunca cobra, mas
 * isso depende da lista inteira: ver subtasks.ts.)
 */
export function isOverdue(task: OverdueInput, now: number): boolean {
  return task.status === 'open' && task.dueAt !== null && now > task.dueAt;
}
