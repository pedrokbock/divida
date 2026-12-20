import { TASK_DEFAULTS, type Task } from '@/core/rules-engine';

import { rowToTask, taskToRow } from './tasks-repo';

// O mapeamento não toca o banco; o módulo db fica de fora.
jest.mock('./db', () => ({ db: {} }));

const task: Task = {
  ...TASK_DEFAULTS,
  id: 't1',
  title: 'Mandar o relatório',
  kind: 'timed',
  dueAt: 2_000,
  status: 'archived',
  doneAt: null,
  archivedAt: 3_000,
  archiveReason: 'motivo',
  reschedules: 1,
  createdAt: 1_000,
};

it('linha e tarefa vão e voltam sem perder nada', () => {
  expect(rowToTask(taskToRow(task))).toEqual(task);
});

it('data corrompida (texto, NaN, Infinity) vira null em vez de chegar nas telas', () => {
  const row = taskToRow(task) as unknown as Record<string, unknown>;
  for (const bad of ['2026-12-20', Number.NaN, Infinity, undefined]) {
    const t = rowToTask({ ...row, dueAt: bad, plannedAt: bad } as never);
    expect(t.dueAt).toBeNull();
    expect(t.plannedAt).toBeNull();
  }
});
