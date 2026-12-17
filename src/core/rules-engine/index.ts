// API pública do rules-engine. Quem está fora da pasta importa só daqui.
// Assinaturas fixadas no início da fase 2. Implementações por assunto:
// task.ts (tarefas), contract.ts (contrato de rigidez), timeline.ts (snapshot
// lido pelo Kotlin), time.ts (horário local com fuso explícito).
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
export { compileTimeline } from './timeline';
