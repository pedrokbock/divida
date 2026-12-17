// API pública do rules-engine. Quem está fora da pasta importa só daqui.
// Assinaturas fixadas no início da fase 2; as implementações marcadas com
// notImplemented são do agente do rules-engine.
import type { AppTarget, ContentTarget, Contract, Result, Task, Timeline } from './types';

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

function notImplemented(name: string): never {
  throw new Error(`rules-engine: ${name} ainda não implementada`);
}

// ---------- Contrato ----------

/** Contrato que vale em `now` (o mais recente com effectiveAt <= now), ou null. */
export function activeContract(contracts: readonly Contract[], now: number): Contract | null {
  void contracts;
  void now;
  return notImplemented('activeContract');
}

/** Pedido de mudança de alvos. */
export interface ContractChange {
  apps: AppTarget[];
  content: ContentTarget[];
}

/**
 * Decide como aplicar uma mudança de alvos:
 * - sem contrato ativo: vale na hora, trava 21 dias;
 * - só endurece (adiciona alvos, não remove): vale na hora e renova a trava de 21 dias;
 * - afrouxa (remove algum alvo): vale em max(lockedUntil, now + 24h); a trava do novo
 *   contrato conta 21 dias a partir do effectiveAt.
 * Devolve o contrato novo (id fornecido por quem chama).
 */
export function planContractChange(
  contracts: readonly Contract[],
  change: ContractChange,
  id: string,
  now: number,
): Result<Contract> {
  void contracts;
  void change;
  void id;
  void now;
  return notImplemented('planContractChange');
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
