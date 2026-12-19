// Repositório das dívidas por ausência (absence_debts, ADR 0007). A dívida é
// uma tarefa comum; esta tabela só liga a tarefa ao intervalo desligado, pra
// o mesmo intervalo nunca gerar duas dívidas.
import { desc, eq } from 'drizzle-orm';

import type { AbsenceRecord, Task } from '@/core/rules-engine';

import { db } from './db';
import { absenceDebts, taskEvents, tasks } from './schema';
import { taskToRow, type TaskEventInput } from './tasks-repo';

export type AbsenceDebtRow = typeof absenceDebts.$inferSelect;

export async function listAbsenceDebts(): Promise<AbsenceDebtRow[]> {
  return db.select().from(absenceDebts).orderBy(desc(absenceDebts.startedAt)).all();
}

export function toAbsenceRecord(row: AbsenceDebtRow): AbsenceRecord {
  return { key: row.id, from: row.startedAt, end: row.endedAt };
}

/**
 * Grava tarefa, evento de criação e o vínculo com o intervalo numa transação.
 * Devolve false (sem gravar nada) se a chave já existe.
 */
export async function insertAbsenceDebt(
  task: Task,
  event: TaskEventInput,
  debt: Omit<AbsenceDebtRow, 'taskId'>,
): Promise<boolean> {
  return db.transaction((tx) => {
    const existing = tx.select().from(absenceDebts).where(eq(absenceDebts.id, debt.id)).get();
    if (existing) return false;
    tx.insert(tasks).values(taskToRow(task)).run();
    tx.insert(taskEvents)
      .values({
        id: event.id,
        taskId: task.id,
        type: event.type,
        at: event.at,
        meta: event.meta === undefined ? null : JSON.stringify(event.meta),
      })
      .run();
    tx.insert(absenceDebts)
      .values({ ...debt, taskId: task.id })
      .run();
    return true;
  });
}
