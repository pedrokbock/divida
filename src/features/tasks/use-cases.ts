// Casos de uso de tarefas: cada escrita pergunta ao rules-engine se pode,
// grava a tarefa e o evento no histórico (task_events) e avisa que as
// tarefas mudaram (o snapshot do bloqueio e as notificações reagem).
import * as rules from '@/core/rules-engine';
import type { DueInput, NewTaskInput, Result, Task, TaskEventType } from '@/core/rules-engine';
import * as repo from '@/data/tasks-repo';
import { now, utcOffset } from '@/lib/clock';
import { newId } from '@/lib/id';

import { emitTasksChanged } from './events';

export interface EditTaskPatch {
  title?: string;
  kind?: Task['kind'];
  /** Só para kind 'timed'. */
  dueAt?: number;
}

const NOT_FOUND = 'Tarefa não encontrada.';
const SAVE_FAILED = 'Não foi possível salvar. Tente de novo.';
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

export function createTask(input: NewTaskInput): Promise<Result<Task>> {
  return guarded('createTask', async () => {
    const title = input.title.trim();
    if (!title) return fail(EMPTY_TITLE);
    const at = now();
    const due = rules.computeDueAt({ ...input, title }, at, utcOffset(at));
    if (!due.ok) return due;
    const task: Task = {
      id: newId(),
      title,
      kind: input.kind,
      dueAt: due.value,
      status: 'open',
      doneAt: null,
      archivedAt: null,
      archiveReason: null,
      reschedules: 0,
      createdAt: at,
    };
    await repo.insertTaskWithEvent(
      task,
      event('created', at, { kind: task.kind, dueAt: task.dueAt }),
    );
    await emitTasksChanged();
    return { ok: true, value: task };
  });
}

/**
 * Edita título, tipo ou prazo (só no rascunho). Mudar tipo ou prazo recalcula
 * o vencimento com computeDueAt a partir de agora, com as mesmas regras de criar.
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

    let dueAt = task.dueAt;
    const deadlineChanged = kind !== task.kind || patch.dueAt !== undefined;
    if (deadlineChanged) {
      let input: NewTaskInput;
      if (kind === 'timed') {
        // Trocar pra "com horário" exige o horário novo; sem trocar, vale o atual.
        const wanted = patch.dueAt ?? (task.kind === 'timed' ? task.dueAt : undefined);
        if (wanted === undefined) return fail('Escolha o horário da tarefa.');
        input = { title, kind, dueAt: wanted };
      } else {
        input = { title, kind };
      }
      const due = rules.computeDueAt(input, at, utcOffset(at));
      if (!due.ok) return due;
      dueAt = due.value;
    }

    if (title === task.title && kind === task.kind && dueAt === task.dueAt) {
      return { ok: true, value: task };
    }

    const edited: Task = { ...task, title, kind, dueAt };
    await repo.updateTaskWithEvent(
      edited,
      event('edited', at, {
        before: { title: task.title, kind: task.kind, dueAt: task.dueAt },
        after: { title, kind, dueAt },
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

export function completeTask(id: string): Promise<Result<Task>> {
  return guarded('completeTask', async () => {
    const task = await repo.findTask(id);
    if (!task) return fail(NOT_FOUND);
    const at = now();
    const done = rules.completeTask(task, at);
    if (!done.ok) return done;
    await repo.updateTaskWithEvent(
      done.value,
      event('done', at, { dueAt: task.dueAt, late: at > task.dueAt }),
    );
    await emitTasksChanged();
    return done;
  });
}

export function archiveTask(id: string, reason: string): Promise<Result<Task>> {
  return guarded('archiveTask', async () => {
    const task = await repo.findTask(id);
    if (!task) return fail(NOT_FOUND);
    const at = now();
    const archived = rules.archiveOverdue(task, reason, at);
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
    return createTask(rules.repeatTomorrowInput(task, at, utcOffset(at)));
  });
}

export function rescheduleTask(id: string, newDueAt: number): Promise<Result<Task>> {
  return guarded('rescheduleTask', async () => {
    const task = await repo.findTask(id);
    if (!task) return fail(NOT_FOUND);
    const at = now();
    const moved = rules.rescheduleTask(task, newDueAt, at);
    if (!moved.ok) return moved;
    await repo.updateTaskWithEvent(
      moved.value,
      event('rescheduled', at, { from: task.dueAt, to: moved.value.dueAt }),
    );
    await emitTasksChanged();
    return moved;
  });
}
