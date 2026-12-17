// API pública do rules-engine. Quem está fora da pasta importa só daqui.
// Assinaturas fixadas no início da fase 2; as implementações marcadas com
// notImplemented são do agente do rules-engine.
import type { Contract, Task, Timeline } from './types';

export * from './types';
export { isOverdue } from './overdue';
export {
  computeDueAt,
  taskPhase,
  canEdit,
  canDelete,
  completeTask,
  archiveOverdue,
  rescheduleTask,
  hasDebt,
} from './task';
export { activeContract, pendingContract, planContractChange } from './contract';
export type { ContractChange } from './contract';

function notImplemented(name: string): never {
  throw new Error(`rules-engine: ${name} ainda não implementada`);
}

// ---------- Timeline ----------

/**
 * Compila a timeline de bloqueio a partir de `now`: uma entrada em `now` com o
 * estado atual e uma entrada a cada instante em que o estado muda no futuro
 * (vencimento de tarefa aberta, contrato que passa a valer). Entradas seguidas
 * iguais se juntam. Sem contrato ativo, nada é bloqueado.
 */
export function compileTimeline(
  tasks: readonly Task[],
  contracts: readonly Contract[],
  now: number,
  version: number,
): Timeline {
  void tasks;
  void contracts;
  void now;
  void version;
  return notImplemented('compileTimeline');
}
