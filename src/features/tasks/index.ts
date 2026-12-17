// API de tarefas para as telas. Assinaturas fixadas no início da fase 2.
// Implementação (casos de uso + repositórios + snapshot) é do agente de dados;
// as telas usam só o que está aqui.
import type { NewTaskInput, Result, Task, TaskPhase } from '@/core/rules-engine';

export { subscribeTasksChanged } from './events';

/** Tarefa pronta pra tela: fase calculada no instante atual. */
export interface TaskView extends Task {
  phase: TaskPhase;
  /** Fim da janela de rascunho (createdAt + 1h). */
  draftEndsAt: number;
}

export interface EditTaskPatch {
  title?: string;
  kind?: Task['kind'];
  /** Só para kind 'timed'. */
  dueAt?: number;
}

// ---------- Leitura (hooks reativos: atualizam quando o banco muda e com o relógio) ----------

/** Tarefas abertas (rascunho, travadas e atrasadas), ordenadas por vencimento. */
export function useOpenTasks(): TaskView[] {
  return [];
}

/** Uma tarefa pelo id, ou null se não existe (ou ainda carregando). */
export function useTask(id: string): TaskView | null {
  void id;
  return null;
}

/** Área da vergonha: arquivadas, mais recentes primeiro. */
export function useShameList(): TaskView[] {
  return [];
}

/** Tarefas concluídas, mais recentes primeiro. */
export function useDoneTasks(): TaskView[] {
  return [];
}

/** Dívida agora: há tarefa atrasada? (um degrau só) */
export function useDebt(): { hasDebt: boolean; overdue: TaskView[] } {
  return { hasDebt: false, overdue: [] };
}

/** Tarefas abertas sem hook (pra notificações e serviços, fora de componente). */
export function listOpenTasks(): Promise<Task[]> {
  return Promise.resolve([]);
}

// ---------- Escrita (cada uma grava, registra em task_events e recompila o snapshot) ----------

const pending = <T>(): Promise<Result<T>> =>
  Promise.resolve({ ok: false, error: 'Ainda não implementado.' });

/** Vencimento que a tarefa teria se criada agora (pra mostrar "vence hoje às 23h59"). */
export function previewDueAt(input: NewTaskInput): Result<number> {
  void input;
  return { ok: false, error: 'Ainda não implementado.' };
}

export function createTask(input: NewTaskInput): Promise<Result<Task>> {
  void input;
  return pending();
}

export function editTask(id: string, patch: EditTaskPatch): Promise<Result<Task>> {
  void id;
  void patch;
  return pending();
}

export function deleteTask(id: string): Promise<Result> {
  void id;
  return pending();
}

export function completeTask(id: string): Promise<Result<Task>> {
  void id;
  return pending();
}

export function archiveTask(id: string, reason: string): Promise<Result<Task>> {
  void id;
  void reason;
  return pending();
}

export function rescheduleTask(id: string, newDueAt: number): Promise<Result<Task>> {
  void id;
  void newDueAt;
  return pending();
}

/** Recompila e grava o snapshot do bloqueio (chamado ao abrir o app e depois de mudanças). */
export function refreshGuardSnapshot(): Promise<void> {
  return Promise.resolve();
}
