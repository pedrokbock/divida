// Casos de uso de tarefas: cada escrita pergunta ao rules-engine se pode,
// grava a tarefa e o evento no histórico (task_events) e avisa que as
// tarefas mudaram (o snapshot do bloqueio e as notificações reagem).
// Modelo no estilo Todoist: ADR 0014.
import * as rules from '@/core/rules-engine';
import type {
  DueInput,
  NewTaskInput,
  Priority,
  Result,
  Task,
  TaskEventType,
  UndoKind,
} from '@/core/rules-engine';
import * as orgRepo from '@/data/organization-repo';
import * as repo from '@/data/tasks-repo';
import { now, utcOffset } from '@/lib/clock';
import { newId } from '@/lib/id';

import { emitTasksChanged } from './events';
import { undoStore } from './undo-store';

export interface EditTaskPatch {
  title?: string;
  kind?: Task['kind'];
  /** Só para kind 'timed'. */
  dueAt?: number;
  /** Só para kind 'end_of_day': outro dia que não hoje ("AAAA-MM-DD"). */
  day?: string;
  /** Tira a data da tarefa (vira "sem data"; só no rascunho). */
  clearDate?: boolean;
}

const NOT_FOUND = 'Tarefa não encontrada.';
const SAVE_FAILED = 'Não foi possível salvar. Tente de novo.';
/** Maior antecedência do lembrete próprio: 7 dias. */
const MAX_REMINDER_OFFSET_MIN = 7 * 24 * 60;
const EMPTY_TITLE = 'Escreva o título da tarefa.';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** Erro inesperado (banco, regra quebrada) vira mensagem na tela, nunca derruba o app. */
async function guarded<T>(name: string, fn: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await fn();
  } catch (e) {
    console.warn(`[tasks] ${name} falhou`, e);
    return fail(SAVE_FAILED);
  }
}

function event(type: TaskEventType, at: number, meta?: Record<string, unknown>) {
  return { id: newId(), type, at, meta };
}

// ---------- Leitura fora de componente ----------

export function listOpenTasks(): Promise<Task[]> {
  return repo.findOpenTasks();
}

/** Tarefas abertas que cobram em algum momento (com prazo, fora os passos de pai ativo). */
export async function listChargingTasks(): Promise<rules.DatedTask[]> {
  return rules.chargingTasks(await repo.findOpenTasks());
}

// ---------- Escrita ----------

/** Vencimento que a tarefa teria se criada agora. Não exige título (a prévia aparece antes de digitar). */
export function previewDueAt(input: DueInput): Result<number> {
  try {
    const at = now();
    return rules.dueAtFor(input, at, utcOffset(at));
  } catch (e) {
    console.warn('[tasks] previewDueAt falhou', e);
    return fail('Não foi possível calcular o vencimento.');
  }
}

/** Confere projeto, seção, pai e etiquetas informados na criação. Devolve o que valer de padrão. */
async function resolvePlacement(input: NewTaskInput): Promise<
  Result<{
    projectId: string;
    sectionId: string | null;
    parentId: string | null;
    labelIds: string[];
  }>
> {
  const parentId = input.parentId ?? null;
  const parent = parentId === null ? null : await repo.findTask(parentId);
  if (parentId !== null) {
    if (!parent) return fail('A tarefa principal não existe mais.');
    if (parent.status !== 'open') return fail('A tarefa principal precisa estar aberta.');
  }
  // Sub-tarefa sem projeto escolhido fica junto da pai.
  const projectId = input.projectId ?? parent?.projectId ?? rules.INBOX_PROJECT_ID;
  const sectionId =
    input.sectionId !== undefined
      ? input.sectionId
      : input.projectId === undefined && parent
        ? parent.sectionId
        : null;
  if (!(await orgRepo.findProject(projectId))) return fail('Esse projeto não existe mais.');
  if (sectionId !== null) {
    const section = await orgRepo.findSection(sectionId);
    if (!section || section.projectId !== projectId) {
      return fail('Essa seção não existe nesse projeto.');
    }
  }
  const labelIds = [...new Set(input.labelIds ?? [])];
  if (labelIds.length > 0) {
    const known = new Set((await orgRepo.findLabels()).map((l) => l.id));
    if (labelIds.some((id) => !known.has(id))) return fail('Uma das etiquetas não existe mais.');
  }
  return { ok: true, value: { projectId, sectionId, parentId, labelIds } };
}

export function createTask(input: NewTaskInput): Promise<Result<Task>> {
  return guarded('createTask', async () => {
    const title = input.title.trim();
    if (!title) return fail(EMPTY_TITLE);
    const at = now();
    const offset = utcOffset(at);
    const due = rules.computeDueAt({ ...input, title }, at, offset);
    if (!due.ok) return due;
    const priority = input.priority ?? rules.DEFAULT_PRIORITY;
    if (!rules.isPriority(priority)) return fail('A prioridade vai de P1 a P4.');
    await orgRepo.ensureInbox(at);
    const placement = await resolvePlacement(input);
    if (!placement.ok) return placement;
    const description = rules.normalizeDescription(input.description);
    if (!description.ok) return description;
    const duration = rules.normalizeDuration(input.durationMin);
    if (!duration.ok) return duration;

    // Só data, sem prazo: a data vale como prazo (ADR 0014). Por isso o prazo é sempre
    // preenchido junto e a data planejada, quando não vem, é igual a ele.
    let plannedAt: number | null = due.value;
    if (due.value !== null && input.plannedAt !== undefined && input.plannedAt !== null) {
      if (!Number.isFinite(input.plannedAt)) return fail('Escolha uma data válida.');
      plannedAt = input.plannedAt;
    } else if (due.value !== null && input.plannedAt === null) {
      plannedAt = null;
    }

    const task: Task = {
      id: newId(),
      title,
      kind: input.kind === 'none' ? 'end_of_day' : input.kind,
      dueAt: due.value,
      plannedAt,
      status: 'open',
      doneAt: null,
      archivedAt: null,
      archiveReason: null,
      reschedules: 0,
      createdAt: at,
      projectId: placement.value.projectId,
      sectionId: placement.value.sectionId,
      parentId: placement.value.parentId,
      priority,
      recurrenceId: input.recurrenceId ?? null,
      // Novas vão pro fim da lista manual (o instante só cresce).
      sortOrder: at,
      description: description.value,
      durationMin: duration.value,
      reminderOffsetMin: null,
    };
    await repo.insertTaskWithEvent(
      task,
      event('created', at, {
        kind: task.kind,
        dueAt: task.dueAt,
        plannedAt: task.plannedAt,
        projectId: task.projectId,
        parentId: task.parentId,
        recurrenceId: task.recurrenceId,
      }),
      placement.value.labelIds,
    );
    await emitTasksChanged();
    return { ok: true, value: task };
  });
}

export interface TaskDetailsPatch {
  /** Texto simples com Markdown básico; vazio ou null apaga. */
  description?: string | null;
  /** Minutos; null apaga. */
  durationMin?: number | null;
  /** Lembrete próprio: minutos antes do prazo (0 = na hora); null apaga. */
  reminderOffsetMin?: number | null;
}

/**
 * Descrição e duração: campos livres, valem em qualquer fase (não mexem em prazo nem
 * em dívida) e ficam no histórico como "edited".
 */
export function setTaskDetails(id: string, patch: TaskDetailsPatch): Promise<Result<Task>> {
  return guarded('setTaskDetails', async () => {
    const task = await repo.findTask(id);
    if (!task) return fail(NOT_FOUND);
    let { description, durationMin } = task;
    let reminderOffsetMin = task.reminderOffsetMin ?? null;
    if (patch.description !== undefined) {
      const d = rules.normalizeDescription(patch.description);
      if (!d.ok) return d;
      description = d.value;
    }
    if (patch.durationMin !== undefined) {
      const d = rules.normalizeDuration(patch.durationMin);
      if (!d.ok) return d;
      durationMin = d.value;
    }
    if (patch.reminderOffsetMin !== undefined) {
      const r = patch.reminderOffsetMin;
      if (r !== null && (!Number.isInteger(r) || r < 0 || r > MAX_REMINDER_OFFSET_MIN)) {
        return fail('Escolha um lembrete válido.');
      }
      reminderOffsetMin = r;
    }
    if (
      description === (task.description ?? null) &&
      durationMin === (task.durationMin ?? null) &&
      reminderOffsetMin === (task.reminderOffsetMin ?? null)
    ) {
      return { ok: true, value: task };
    }
    const changed: string[] = [];
    if (description !== (task.description ?? null)) changed.push('description');
    if (durationMin !== (task.durationMin ?? null)) changed.push('durationMin');
    if (reminderOffsetMin !== (task.reminderOffsetMin ?? null)) changed.push('reminderOffsetMin');
    const at = now();
    const next: Task = { ...task, description, durationMin, reminderOffsetMin };
    await repo.updateTaskWithEvent(
      next,
      event('edited', at, {
        fields: changed,
        before: { durationMin: task.durationMin ?? null },
        after: { durationMin },
      }),
    );
    await emitTasksChanged();
    return { ok: true, value: next };
  });
}

/** Cria um passo (sub-tarefa) de `parentId`. Atalho de `createTask` com `parentId`. */
export function createSubtask(
  parentId: string,
  input: Omit<NewTaskInput, 'parentId'>,
): Promise<Result<Task>> {
  return createTask({ ...input, parentId } as NewTaskInput);
}

/**
 * Edita título, tipo ou prazo (só no rascunho, ou em tarefa sem data). Mudar tipo
 * ou prazo recalcula o vencimento com as mesmas regras de criar. Tarefa sem data
 * ganha data por `setTaskDate`, não por aqui.
 */
export function editTask(id: string, patch: EditTaskPatch): Promise<Result<Task>> {
  return guarded('editTask', async () => {
    const task = await repo.findTask(id);
    if (!task) return fail(NOT_FOUND);
    const at = now();
    const allowed = rules.canEdit(task, at);
    if (!allowed.ok) return allowed;

    const title = patch.title === undefined ? task.title : patch.title.trim();
    if (!title) return fail(EMPTY_TITLE);
    const kind = patch.kind ?? task.kind;

    let { dueAt, plannedAt } = task;
    const wantsDate =
      (patch.kind !== undefined && patch.kind !== task.kind) ||
      patch.dueAt !== undefined ||
      patch.day !== undefined;
    if (patch.clearDate) {
      dueAt = null;
      plannedAt = null;
    } else if (wantsDate) {
      if (task.dueAt === null) return fail('Pra dar uma data à tarefa, escolha a data dela.');
      const deadlineChanged =
        kind !== task.kind || patch.dueAt !== undefined || patch.day !== undefined;
      if (deadlineChanged) {
        let input: DueInput;
        if (kind === 'timed') {
          // Trocar pra "com horário" exige o horário novo; sem trocar, vale o atual.
          const wanted = patch.dueAt ?? (task.kind === 'timed' ? task.dueAt : undefined);
          if (wanted === undefined) return fail('Escolha o horário da tarefa.');
          input = { kind, dueAt: wanted };
        } else {
          input = { kind, day: patch.day };
        }
        const due = rules.dueAtFor(input, at, utcOffset(at));
        if (!due.ok) return due;
        // A data planejada acompanha o prazo quando eram o mesmo instante (só data).
        if (plannedAt === task.dueAt) plannedAt = due.value;
        dueAt = due.value;
      }
    }

    if (
      title === task.title &&
      kind === task.kind &&
      dueAt === task.dueAt &&
      plannedAt === task.plannedAt
    ) {
      return { ok: true, value: task };
    }

    const edited: Task = { ...task, title, kind, dueAt, plannedAt };
    await repo.updateTaskWithEvent(
      edited,
      event('edited', at, {
        before: {
          title: task.title,
          kind: task.kind,
          dueAt: task.dueAt,
          plannedAt: task.plannedAt,
        },
        after: { title, kind, dueAt, plannedAt },
      }),
    );
    await emitTasksChanged();
    return { ok: true, value: edited };
  });
}

export function deleteTask(id: string): Promise<Result> {
  return guarded('deleteTask', async () => {
    const task = await repo.findTask(id);
    if (!task) return fail(NOT_FOUND);
    const allowed = rules.canDelete(task, now());
    if (!allowed.ok) return allowed;
    await repo.deleteTaskWithEvents(id);
    await emitTasksChanged();
    return { ok: true, value: undefined };
  });
}

/** Concluir. Concluir a pai conclui também os passos abertos (um evento 'done' pra cada). */
export function completeTask(id: string): Promise<Result<Task>> {
  return guarded('completeTask', async () => {
    const all = await repo.findAllTasks();
    const task = all.find((t) => t.id === id);
    if (!task) return fail(NOT_FOUND);
    const at = now();
    const done = rules.completeWithSteps(task, all, at);
    if (!done.ok) return done;
    await repo.updateTasksWithEvents([
      {
        task: done.value.task,
        event: event('done', at, {
          dueAt: task.dueAt,
          late: task.dueAt !== null && at > task.dueAt,
          steps: done.value.steps.length,
        }),
      },
      ...done.value.steps.map((step) => ({
        task: step,
        event: event('done', at, { dueAt: step.dueAt, viaParent: task.id }),
      })),
    ]);
    await emitTasksChanged();
    undoStore.recordCompleted(done.value.task, done.value.task.doneAt ?? at, at);
    return { ok: true, value: done.value.task };
  });
}

export interface UncompleteResult {
  task: Task;
  /** 'free' = dentro dos 5 minutos; 'late' = depois. */
  kind: UndoKind;
  /** Reabriu vencida: a dívida voltou na hora. */
  returnsDebt: boolean;
}

/**
 * Desfaz a conclusão (livre por 5 minutos; depois, se o prazo venceu, a dívida
 * volta na hora). Reabre também os passos que foram concluídos junto com a pai.
 */
export function uncompleteTask(id: string): Promise<Result<UncompleteResult>> {
  return guarded('uncompleteTask', async () => {
    const all = await repo.findAllTasks();
    const task = all.find((t) => t.id === id);
    if (!task) return fail(NOT_FOUND);
    const at = now();
    const undone = rules.uncompleteTask(task, at);
    if (!undone.ok) return undone;
    const steps = rules.stepsToReopen(task, rules.descendantsOf(task.id, all));
    const meta = {
      kind: undone.value.kind,
      returnsDebt: undone.value.returnsDebt,
      doneAt: task.doneAt,
      steps: steps.length,
    };
    await repo.updateTasksWithEvents([
      { task: undone.value.task, event: event('uncompleted', at, meta) },
      ...steps.map((step) => ({
        task: { ...step, status: 'open' as const, doneAt: null },
        event: event('uncompleted', at, { ...meta, viaParent: task.id, steps: 0 }),
      })),
    ]);
    await emitTasksChanged();
    undoStore.recordReopened(id);
    return { ok: true, value: undone.value };
  });
}

export function archiveTask(id: string, reason: string): Promise<Result<Task>> {
  return guarded('archiveTask', async () => {
    const all = await repo.findAllTasks();
    const task = all.find((t) => t.id === id);
    if (!task) return fail(NOT_FOUND);
    const at = now();
    const archived = rules.archiveOverdue(task, reason, at, {
      parentActive: rules.isActiveStep(task, all),
    });
    if (!archived.ok) return archived;
    await repo.updateTaskWithEvent(
      archived.value,
      event('archived', at, { dueAt: task.dueAt, reason: archived.value.archiveReason }),
    );
    await emitTasksChanged();
    return archived;
  });
}

/** Cria a mesma tarefa pra amanhã ("repetir amanhã"). A original não muda. */
export function repeatTaskTomorrow(id: string): Promise<Result<Task>> {
  return guarded('repeatTaskTomorrow', async () => {
    const task = await repo.findTask(id);
    if (!task) return fail(NOT_FOUND);
    const at = now();
    return createTask({
      ...rules.repeatTomorrowInput(task, at, utcOffset(at)),
      projectId: task.projectId,
      sectionId: task.sectionId,
      priority: task.priority,
      labelIds: await repo.findTaskLabelIds(task.id),
    });
  });
}

/** Reagendar o PRAZO: 1 vez por tarefa, só antes de vencer (a data planejada é livre: `setTaskDate`). */
export function rescheduleTask(id: string, newDueAt: number): Promise<Result<Task>> {
  return guarded('rescheduleTask', async () => {
    const all = await repo.findAllTasks();
    const task = all.find((t) => t.id === id);
    if (!task) return fail(NOT_FOUND);
    const at = now();
    const moved = rules.rescheduleTask(task, newDueAt, at, {
      parentActive: rules.isActiveStep(task, all),
    });
    if (!moved.ok) return moved;
    await repo.updateTaskWithEvent(
      moved.value,
      event('rescheduled', at, { from: task.dueAt, to: moved.value.dueAt }),
    );
    await emitTasksChanged();
    return moved;
  });
}

/**
 * Data da tarefa.
 * - Tarefa com prazo: muda só a data planejada (livre, quantas vezes quiser, não
 *   conta como reagendamento, não mexe no prazo). `null` tira a data planejada.
 * - Tarefa sem data: a primeira data vira prazo e a tarefa passa a cobrar.
 * Registra 'date_changed'.
 */
export function setTaskDate(id: string, input: DueInput | null): Promise<Result<Task>> {
  return guarded('setTaskDate', async () => {
    const task = await repo.findTask(id);
    if (!task) return fail(NOT_FOUND);
    const at = now();
    const offset = utcOffset(at);

    let changed: Result<Task>;
    let meta: Record<string, unknown>;
    if (task.dueAt === null) {
      if (input === null) return { ok: true, value: task };
      const due = rules.firstDeadlineFor(input, at, offset);
      if (!due.ok) return due;
      changed = rules.giveFirstDate(task, {
        kind: input.kind,
        dueAt: due.value,
      });
      meta = { from: null, to: due.value, deadlineSet: true };
    } else {
      let planned: number | null = null;
      if (input !== null) {
        const instant = rules.plannedAtFor(input, at, offset);
        if (!instant.ok) return instant;
        planned = instant.value;
      }
      changed = rules.changePlannedAt(task, planned);
      meta = { from: task.plannedAt, to: planned };
    }
    if (!changed.ok) return changed;
    await repo.updateTaskWithEvent(changed.value, event('date_changed', at, meta));
    await emitTasksChanged();
    return changed;
  });
}

/** Prioridade P1 a P4 (livre em tarefa aberta). */
export function setTaskPriority(id: string, priority: Priority): Promise<Result<Task>> {
  return guarded('setTaskPriority', async () => {
    const task = await repo.findTask(id);
    if (!task) return fail(NOT_FOUND);
    const next = rules.setPriority(task, priority);
    if (!next.ok) return next;
    await repo.updateTask(next.value);
    return next;
  });
}

/**
 * Move a tarefa de projeto e/ou seção (livre em tarefa aberta). Os passos abertos
 * vão junto, pra não ficarem soltos num projeto diferente da pai.
 */
export function moveTask(
  id: string,
  projectId: string,
  sectionId: string | null = null,
): Promise<Result<Task>> {
  return guarded('moveTask', async () => {
    const all = await repo.findAllTasks();
    const task = all.find((t) => t.id === id);
    if (!task) return fail(NOT_FOUND);
    if (!(await orgRepo.findProject(projectId))) return fail('Esse projeto não existe mais.');
    if (sectionId !== null) {
      const section = await orgRepo.findSection(sectionId);
      if (!section || section.projectId !== projectId) {
        return fail('Essa seção não existe nesse projeto.');
      }
    }
    const moved = rules.moveTask(task, projectId, sectionId);
    if (!moved.ok) return moved;
    const steps = rules
      .descendantsOf(task.id, all)
      .filter((t) => t.status === 'open')
      .map((t) => ({ ...t, projectId, sectionId }));
    await repo.updateTasks([moved.value, ...steps]);
    return moved;
  });
}

/** Troca as etiquetas da tarefa (ids; lista vazia tira todas). */
export function setTaskLabels(id: string, labelIds: readonly string[]): Promise<Result> {
  return guarded('setTaskLabels', async () => {
    const task = await repo.findTask(id);
    if (!task) return fail(NOT_FOUND);
    if (task.status !== 'open') return fail('Só tarefa aberta muda de etiqueta.');
    const known = new Set((await orgRepo.findLabels()).map((l) => l.id));
    if (labelIds.some((l) => !known.has(l))) return fail('Uma das etiquetas não existe mais.');
    await repo.replaceTaskLabels(id, labelIds);
    return { ok: true, value: undefined };
  });
}

/**
 * Vira passo de `parentId` (ou sai do pai, com `null`). Tarefa com prazo já
 * travada não vira passo (o prazo sumiria da dívida); ver canSetParent.
 */
export function setTaskParent(id: string, parentId: string | null): Promise<Result<Task>> {
  return guarded('setTaskParent', async () => {
    const all = await repo.findAllTasks();
    const task = all.find((t) => t.id === id);
    if (!task) return fail(NOT_FOUND);
    const parent = parentId === null ? null : (all.find((t) => t.id === parentId) ?? null);
    if (parentId !== null && !parent) return fail('A tarefa principal não existe mais.');
    const allowed = rules.canSetParent(task, parent, all, now());
    if (!allowed.ok) return allowed;
    const moved: Task = parent
      ? { ...task, parentId: parent.id, projectId: parent.projectId, sectionId: parent.sectionId }
      : { ...task, parentId: null };
    await repo.updateTask(moved);
    await emitTasksChanged();
    return { ok: true, value: moved };
  });
}

/** Ordem manual: a posição de cada id na lista vira o `sortOrder` (ids de fora ficam como estão). */
export function reorderTasks(orderedIds: readonly string[]): Promise<Result> {
  return guarded('reorderTasks', async () => {
    const all = await repo.findAllTasks();
    const byId = new Map(all.map((t) => [t.id, t]));
    const changed: Task[] = [];
    orderedIds.forEach((id, index) => {
      const task = byId.get(id);
      if (task && task.sortOrder !== index) changed.push({ ...task, sortOrder: index });
    });
    if (changed.length > 0) await repo.updateTasks(changed);
    return { ok: true, value: undefined };
  });
}
