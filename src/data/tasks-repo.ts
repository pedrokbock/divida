// Repositório de tarefas e do histórico delas (task_events).
// Converte as linhas do SQLite no tipo Task do rules-engine e de volta.
// Só grava: quem decide se pode é o caso de uso, com as regras do rules-engine.
import { asc, desc, eq, sql } from 'drizzle-orm';

import { isPriority, DEFAULT_PRIORITY, type Task, type TaskEventType } from '@/core/rules-engine';

import { db } from './db';
import { taskEvents, taskLabels, tasks } from './schema';

export type TaskRow = typeof tasks.$inferSelect;

/** Evento pra gravar junto com a tarefa. `meta` vira JSON. */
export interface TaskEventInput {
  id: string;
  type: TaskEventType;
  at: number;
  meta?: Record<string, unknown>;
}

/** Data guardada como número finito; qualquer outra coisa (texto, NaN, undefined) vira null. */
function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function rowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    dueAt: finiteOrNull(row.dueAt),
    plannedAt: finiteOrNull(row.plannedAt),
    status: row.status,
    doneAt: row.doneAt ?? null,
    archivedAt: row.archivedAt ?? null,
    archiveReason: row.archiveReason ?? null,
    reschedules: row.reschedules,
    createdAt: row.createdAt,
    projectId: row.projectId,
    sectionId: row.sectionId ?? null,
    parentId: row.parentId ?? null,
    // Valor fora de 1 a 4 (banco editado à mão) cai no padrão em vez de quebrar a tela.
    priority: isPriority(row.priority) ? row.priority : DEFAULT_PRIORITY,
    recurrenceId: row.recurrenceId ?? null,
    sortOrder: row.sortOrder,
    description: row.description ?? null,
    durationMin: finiteOrNull(row.durationMin),
    reminderOffsetMin: finiteOrNull(row.reminderOffsetMin),
  };
}

export function taskToRow(task: Task): TaskRow {
  return {
    id: task.id,
    title: task.title,
    kind: task.kind,
    dueAt: task.dueAt,
    plannedAt: task.plannedAt,
    status: task.status,
    doneAt: task.doneAt,
    archivedAt: task.archivedAt,
    archiveReason: task.archiveReason,
    reschedules: task.reschedules,
    createdAt: task.createdAt,
    projectId: task.projectId,
    sectionId: task.sectionId,
    parentId: task.parentId,
    priority: task.priority,
    recurrenceId: task.recurrenceId,
    sortOrder: task.sortOrder,
    description: task.description ?? null,
    durationMin: task.durationMin ?? null,
    reminderOffsetMin: task.reminderOffsetMin ?? null,
  };
}

function eventRow(taskId: string, event: TaskEventInput): typeof taskEvents.$inferInsert {
  return {
    id: event.id,
    taskId,
    type: event.type,
    at: event.at,
    meta: event.meta === undefined ? null : JSON.stringify(event.meta),
  };
}

// ---------- Consultas (também usadas pelos hooks com useLiveQuery) ----------

/** Abertas: com prazo primeiro (mais cedo antes), sem data no fim, depois pela ordem manual. */
export const openTasksQuery = () =>
  db
    .select()
    .from(tasks)
    .where(eq(tasks.status, 'open'))
    .orderBy(
      sql`${tasks.dueAt} IS NULL`,
      asc(tasks.dueAt),
      asc(tasks.sortOrder),
      asc(tasks.createdAt),
    );

/** Todas as tarefas (qualquer status). */
export const allTasksQuery = () => db.select().from(tasks);

/** Etiquetas de todas as tarefas (taskId, labelId). */
export const taskLabelsQuery = () => db.select().from(taskLabels);

export const taskByIdQuery = (id: string) => db.select().from(tasks).where(eq(tasks.id, id));

export const archivedTasksQuery = () =>
  db.select().from(tasks).where(eq(tasks.status, 'archived')).orderBy(desc(tasks.archivedAt));

export const doneTasksQuery = () =>
  db.select().from(tasks).where(eq(tasks.status, 'done')).orderBy(desc(tasks.doneAt));

// ---------- Leitura ----------

export async function findTask(id: string): Promise<Task | null> {
  const row = await taskByIdQuery(id).get();
  return row ? rowToTask(row) : null;
}

export async function findOpenTasks(): Promise<Task[]> {
  const rows = await openTasksQuery().all();
  return rows.map(rowToTask);
}

/** Todas as tarefas, de qualquer status (pra regras que olham pais e filhas). */
export async function findAllTasks(): Promise<Task[]> {
  const rows = await allTasksQuery().all();
  return rows.map(rowToTask);
}

/** Ids das etiquetas de uma tarefa. */
export async function findTaskLabelIds(taskId: string): Promise<string[]> {
  const rows = await db.select().from(taskLabels).where(eq(taskLabels.taskId, taskId)).all();
  return rows.map((r) => r.labelId);
}

// ---------- Escrita (tarefa + evento na mesma transação) ----------

export async function insertTaskWithEvent(
  task: Task,
  event: TaskEventInput,
  labelIds: readonly string[] = [],
): Promise<void> {
  db.transaction((tx) => {
    tx.insert(tasks).values(taskToRow(task)).run();
    tx.insert(taskEvents).values(eventRow(task.id, event)).run();
    for (const labelId of new Set(labelIds)) {
      tx.insert(taskLabels).values({ taskId: task.id, labelId }).run();
    }
  });
}

/** Grava a tarefa sem registrar evento (mudanças só de organização: prioridade, projeto, ordem). */
export async function updateTask(task: Task): Promise<void> {
  const { id, ...fields } = taskToRow(task);
  db.update(tasks).set(fields).where(eq(tasks.id, id)).run();
}

/** Grava várias tarefas de uma vez, sem evento (mudanças só de organização). */
export async function updateTasks(list: readonly Task[]): Promise<void> {
  db.transaction((tx) => {
    for (const task of list) {
      const { id, ...fields } = taskToRow(task);
      tx.update(tasks).set(fields).where(eq(tasks.id, id)).run();
    }
  });
}

/** Várias tarefas e seus eventos numa transação (ex.: concluir a pai e os passos). */
export async function updateTasksWithEvents(
  items: readonly { task: Task; event: TaskEventInput }[],
): Promise<void> {
  db.transaction((tx) => {
    for (const { task, event } of items) {
      const { id, ...fields } = taskToRow(task);
      tx.update(tasks).set(fields).where(eq(tasks.id, id)).run();
      tx.insert(taskEvents).values(eventRow(id, event)).run();
    }
  });
}

/** Troca as etiquetas da tarefa pelas informadas. */
export async function replaceTaskLabels(
  taskId: string,
  labelIds: readonly string[],
): Promise<void> {
  db.transaction((tx) => {
    tx.delete(taskLabels).where(eq(taskLabels.taskId, taskId)).run();
    for (const labelId of new Set(labelIds)) {
      tx.insert(taskLabels).values({ taskId, labelId }).run();
    }
  });
}

export async function updateTaskWithEvent(task: Task, event: TaskEventInput): Promise<void> {
  const { id, ...fields } = taskToRow(task);
  db.transaction((tx) => {
    tx.update(tasks).set(fields).where(eq(tasks.id, id)).run();
    tx.insert(taskEvents).values(eventRow(id, event)).run();
  });
}

/**
 * Apaga a tarefa e o histórico dela. Só rascunho chega aqui (o caso de uso
 * confere com canDelete): apagar rascunho não tem custo nem deixa rastro.
 * O histórico sai junto porque task_events.task_id referencia tasks.id.
 */
export async function deleteTaskWithEvents(id: string): Promise<void> {
  db.transaction((tx) => {
    // Passos da tarefa apagada viram tarefas comuns (sem pai).
    tx.update(tasks).set({ parentId: null }).where(eq(tasks.parentId, id)).run();
    tx.delete(taskLabels).where(eq(taskLabels.taskId, id)).run();
    tx.delete(taskEvents).where(eq(taskEvents.taskId, id)).run();
    tx.delete(tasks).where(eq(tasks.id, id)).run();
  });
}
