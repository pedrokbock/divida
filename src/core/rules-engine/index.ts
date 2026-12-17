// API pública do rules-engine. Quem está fora da pasta importa só daqui.
// Assinaturas fixadas no início da fase 2; as implementações marcadas com
// notImplemented são do agente do rules-engine.
import type {
  Contract,
  ContentTarget,
  AppTarget,
  NewTaskInput,
  Result,
  Task,
  TaskPhase,
  Timeline,
  UtcOffsetMinutes,
} from './types';

export * from './types';
export { isOverdue } from './overdue';

function notImplemented(name: string): never {
  throw new Error(`rules-engine: ${name} ainda não implementada`);
}

// ---------- Tarefas ----------

/**
 * Vencimento de uma tarefa nova. Fim do dia: 23h59min59.999s local do dia de `now`;
 * se criada a partir das 23h (local), vale o fim do dia seguinte.
 * Com horário: o `dueAt` informado, que precisa ser depois de `now` + 1h de rascunho.
 */
export function computeDueAt(
  input: NewTaskInput,
  now: number,
  offset: UtcOffsetMinutes,
): Result<number> {
  void input;
  void now;
  void offset;
  return notImplemented('computeDueAt');
}

/** Fase da tarefa no instante `now`. */
export function taskPhase(task: Task, now: number): TaskPhase {
  void task;
  void now;
  return notImplemented('taskPhase');
}

/** Editar título/tipo/prazo: só no rascunho (primeira hora). */
export function canEdit(task: Task, now: number): Result {
  void task;
  void now;
  return notImplemented('canEdit');
}

/** Apagar: só no rascunho. Tarefa travada não se apaga. */
export function canDelete(task: Task, now: number): Result {
  void task;
  void now;
  return notImplemented('canDelete');
}

/** Concluir: qualquer tarefa aberta (rascunho, travada ou atrasada). Devolve a tarefa concluída. */
export function completeTask(task: Task, now: number): Result<Task> {
  void task;
  void now;
  return notImplemented('completeTask');
}

/** Arquivar: só tarefa atrasada, com justificativa de pelo menos ARCHIVE_REASON_MIN_LENGTH (sem contar espaços nas pontas). */
export function archiveOverdue(task: Task, reason: string, now: number): Result<Task> {
  void task;
  void reason;
  void now;
  return notImplemented('archiveOverdue');
}

/**
 * Reagendar: só travada e antes de vencer, no máximo MAX_RESCHEDULES vezes,
 * novo prazo depois do atual. (No rascunho, muda o prazo editando.)
 */
export function rescheduleTask(task: Task, newDueAt: number, now: number): Result<Task> {
  void task;
  void newDueAt;
  void now;
  return notImplemented('rescheduleTask');
}

/** Existe alguma tarefa atrasada em `now`? (um degrau só: qualquer uma bloqueia) */
export function hasDebt(tasks: readonly Task[], now: number): boolean {
  void tasks;
  void now;
  return notImplemented('hasDebt');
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
