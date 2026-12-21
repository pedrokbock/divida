import { TASK_DEFAULTS } from '@/core/rules-engine';

import { swipeActions } from './swipe';

const HOUR = 3_600_000;
const NOW = new Date(2026, 11, 17, 14, 0).getTime();

function task(over: Record<string, unknown> = {}) {
  return {
    ...TASK_DEFAULTS,
    id: 'x',
    title: 'T',
    kind: 'end_of_day' as const,
    dueAt: new Date(2026, 11, 17, 23, 59).getTime(),
    status: 'open' as const,
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: NOW - 10 * 60_000,
    phase: 'draft',
    ...over,
  } as Parameters<typeof swipeActions>[0];
}

describe('swipeActions', () => {
  it('rascunho: conclui, adia pra amanhã e exclui', () => {
    expect(swipeActions(task(), NOW)).toEqual({
      complete: true,
      tomorrow: true,
      remove: true,
      overdueHint: false,
    });
  });
  it('travada (mais de 1h): não exclui', () => {
    const a = swipeActions(task({ createdAt: NOW - 2 * HOUR, phase: 'locked' }), NOW);
    expect(a.remove).toBe(false);
    expect(a.complete).toBe(true);
  });
  it('atrasada: só conclui', () => {
    const a = swipeActions(task({ createdAt: NOW - 5 * HOUR, phase: 'overdue' }), NOW);
    expect(a).toEqual({
      complete: true,
      tomorrow: false,
      remove: false,
      overdueHint: true,
    });
  });
  it('sem data: não oferece amanhã (criaria dívida) mas exclui', () => {
    const a = swipeActions(task({ dueAt: null, phase: 'undated' }), NOW);
    expect(a.tomorrow).toBe(false);
    expect(a.remove).toBe(true);
  });
  it('já planejada pra amanhã: não oferece amanhã de novo', () => {
    const tomorrow = new Date(2026, 11, 18, 23, 59).getTime();
    expect(swipeActions(task({ plannedAt: tomorrow, phase: 'locked' }), NOW).tomorrow).toBe(false);
  });
  it('concluída: nada', () => {
    expect(swipeActions(task({ status: 'done', phase: 'done' }), NOW)).toEqual({
      complete: false,
      tomorrow: false,
      remove: false,
      overdueHint: false,
    });
  });
});
