// API de tarefas para as telas. Assinaturas fixadas no início da fase 2;
// as telas usam só o que está aqui. Implementação:
// - use-cases.ts: escritas (validam no rules-engine, gravam, registram em task_events);
// - hooks.ts: leituras reativas (banco + relógio);
// - guard/snapshot.ts: snapshot do bloqueio, recompilado a cada mudança.
import { startGuardSnapshotSync } from '@/features/guard/snapshot';

export { subscribeTasksChanged } from './events';
export type { TaskView } from './view';
export type { EditTaskPatch } from './use-cases';

// ---------- Leitura (hooks reativos: atualizam quando o banco muda e com o relógio) ----------
// useOpenTasks: abertas (rascunho, travadas e atrasadas), por vencimento.
// useTask: uma tarefa pelo id; undefined enquanto carrega, null se não existe.
// useShameList: tela Acertos, arquivadas mais recentes primeiro.
// useDoneTasks: concluídas, mais recentes primeiro.
// useDebt: dívida agora (há tarefa atrasada? um degrau só).
export { useDebt, useDoneTasks, useOpenTasks, useShameList, useTask } from './hooks';
// useProjects, useSections(projectId?), useLabels: organização (Entrada primeiro; etiquetas em ordem alfabética).
// useTaskLabelMap: { idDaTarefa: [idsDasEtiquetas] }.
// TaskView ganhou isStep (passo de pai aberto: não cobra) e undoEndsAt (fim dos 5 min de desfazer).
export { useLabels, useProjects, useSections, useTaskLabelMap } from './hooks';

// ---------- Escrita (cada uma grava, registra em task_events e recompila o snapshot) ----------
// listOpenTasks: abertas sem hook (notificações e serviços, fora de componente).
// repeatTaskTomorrow: cria a mesma tarefa pra amanhã (ver repeatTomorrowInput).
// previewDueAt: vencimento que a tarefa teria se criada agora ("vence hoje às 23h59").
// createSubtask: passo de outra tarefa. uncompleteTask: desfaz conclusão (5 min livre; depois, vencida = dívida volta).
// setTaskDate: data planejada (livre; sem data ganha a primeira e passa a cobrar). rescheduleTask: o PRAZO (1x, antes de vencer).
// setTaskPriority, moveTask (projeto/seção), setTaskLabels, setTaskParent, reorderTasks: organização livre.
export {
  archiveTask,
  completeTask,
  createSubtask,
  createTask,
  deleteTask,
  editTask,
  listChargingTasks,
  listOpenTasks,
  moveTask,
  previewDueAt,
  reorderTasks,
  repeatTaskTomorrow,
  rescheduleTask,
  setTaskDate,
  setTaskDetails,
  setTaskLabels,
  setTaskParent,
  setTaskPriority,
  uncompleteTask,
} from './use-cases';
export type { TaskDetailsPatch, UncompleteResult } from './use-cases';

// Projetos, seções e etiquetas (a Entrada é fixa: não renomeia nem apaga).
export {
  createLabel,
  createProject,
  createSection,
  deleteLabel,
  deleteProject,
  deleteSection,
  ensureInboxProject,
  listLabels,
  listProjects,
  listSections,
  renameSection,
  updateLabel,
  updateProject,
} from './organization';

// quickAddInput: texto do campo rápido da tela Hoje vira tarefa (fim do dia ou com horário).
// quickTimes: atalhos de horário do formulário ("em 2h", "hoje 18h", "amanhã 9h").
export { quickAddInput, quickTimes } from './quick';
export type { QuickTime } from './quick';

/** Recompila e grava o snapshot do bloqueio (chamado ao abrir o app e depois de mudanças). */
export { refreshGuardSnapshot } from '@/features/guard/snapshot';

// Toda escrita emite "tarefas mudaram"; o snapshot do bloqueio se inscreve uma vez só.
startGuardSnapshotSync();
