// Repositório de tarefas e do histórico delas (task_events).
// Converte as linhas do SQLite no tipo Task do rules-engine e de volta.
// Só grava: quem decide se pode é o caso de uso, com as regras do rules-engine.
import { asc, desc, eq } from 'drizzle-orm';

import type { Task, TaskEventType } from '@/core/rules-engine';

import { db } from './db';
import { taskEvents, tasks } from './schema';

export type TaskRow = typeof tasks.$inferSelect;

/** Evento pra gravar junto com a tarefa. `meta` vira JSON. */
export interface TaskEventInput {
  id: string;
  type: TaskEventType;
  at: number;
  meta?: Record<string, unknown>;
}

export function rowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    dueAt: row.dueAt,
    status: row.status,
    doneAt: row.doneAt ?? null,
    archivedAt: row.archivedAt ?? null,
    archiveReason: row.archiveReason ?? null,
    reschedules: row.reschedules,
    createdAt: row.createdAt,
  };
}

export function taskToRow(task: Task): TaskRow {
  return {
    id: task.id,
    title: task.title,
    kind: task.kind,
    dueAt: task.dueAt,
    status: task.status,
    doneAt: task.doneAt,
    archivedAt: task.archivedAt,
    archiveReason: task.archiveReason,
    reschedules: task.reschedules,
    createdAt: task.createdAt,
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

export const openTasksQuery = () =>
  db.select().from(tasks).where(eq(tasks.status, 'open')).orderBy(asc(tasks.dueAt));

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

// ---------- Escrita (tarefa + evento na mesma transação) ----------

export async function insertTaskWithEvent(task: Task, event: TaskEventInput): Promise<void> {
  db.transaction((tx) => {
    tx.insert(tasks).values(taskToRow(task)).run();
    tx.insert(taskEvents).values(eventRow(task.id, event)).run();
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
    tx.delete(taskEvents).where(eq(taskEvents.taskId, id)).run();
    tx.delete(tasks).where(eq(tasks.id, id)).run();
  });
}
