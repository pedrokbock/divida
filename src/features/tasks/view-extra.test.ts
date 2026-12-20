import { TASK_DEFAULTS, UNDO_WINDOW_MS, type Task } from '@/core/rules-engine';

import {
  canUndoFree,
  dateHint,
  formatSteps,
  plannedOrDue,
  priorityName,
  stepsOf,
  stepStatsByParent,
} from './view-extra';

const NOW = 1_800_000_000_000;
const H = 3_600_000;

function task(partial: Partial<Task>): Task {
  return {
    ...TASK_DEFAULTS,
    id: 'x',
    title: 'Tarefa',
    kind: 'end_of_day',
    dueAt: NOW + H,
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: NOW - 10 * H,
    ...partial,
  };
}

describe('passos', () => {
  const list = [
    task({ id: 'p' }),
    task({ id: 'b', parentId: 'p', sortOrder: 2, status: 'done', doneAt: NOW }),
    task({ id: 'a', parentId: 'p', sortOrder: 1 }),
    task({ id: 'z', parentId: 'p', sortOrder: 3, status: 'archived' }),
    task({ id: 'o', parentId: 'outra' }),
  ];

  it('lista os passos na ordem e sem arquivados', () => {
    expect(stepsOf('p', list).map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('conta concluídos e total por pai', () => {
    const stats = stepStatsByParent(list);
    expect(stats.get('p')).toEqual({ done: 1, total: 2 });
    expect(stats.get('outra')).toEqual({ done: 0, total: 1 });
    expect(stats.has('x')).toBe(false);
    expect(formatSteps({ done: 1, total: 2 })).toBe('1/2');
  });
});

describe('dateHint', () => {
  it('sem data: selo "undated"', () => {
    expect(dateHint(task({ dueAt: null }), NOW)).toBe('undated');
  });

  it('data planejada passada com prazo futuro: "planned-passed"', () => {
    expect(dateHint(task({ plannedAt: NOW - H, dueAt: NOW + H }), NOW)).toBe('planned-passed');
  });

  it('planejada igual ao prazo ou ainda no futuro: sem selo', () => {
    expect(dateHint(task({ plannedAt: NOW + H, dueAt: NOW + H }), NOW)).toBeNull();
    expect(dateHint(task({ plannedAt: NOW + 2 * H, dueAt: NOW + 3 * H }), NOW)).toBeNull();
  });

  it('prazo vencido não é selo de data planejada (é dívida)', () => {
    expect(dateHint(task({ plannedAt: NOW - 2 * H, dueAt: NOW - H }), NOW)).toBeNull();
  });

  it('tarefa concluída não ganha selo', () => {
    expect(dateHint(task({ dueAt: null, status: 'done', doneAt: NOW }), NOW)).toBeNull();
  });
});

describe('outros', () => {
  it('plannedOrDue prefere a data planejada', () => {
    expect(plannedOrDue({ plannedAt: 5, dueAt: 9 })).toBe(5);
    expect(plannedOrDue({ plannedAt: null, dueAt: 9 })).toBe(9);
    expect(plannedOrDue({ plannedAt: null, dueAt: null })).toBeNull();
  });

  it('canUndoFree vale só nos 5 minutos', () => {
    const done = { status: 'done', doneAt: NOW } as const;
    expect(canUndoFree(done, NOW + UNDO_WINDOW_MS)).toBe(true);
    expect(canUndoFree(done, NOW + UNDO_WINDOW_MS + 1)).toBe(false);
    expect(canUndoFree({ status: 'open', doneAt: null }, NOW)).toBe(false);
  });

  it('priorityName', () => {
    expect(priorityName(1)).toBe('P1');
  });
});
