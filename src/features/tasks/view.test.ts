import * as rules from '@/core/rules-engine';
import { DRAFT_WINDOW_MS, type Task } from '@/core/rules-engine';

import { CLOCK_TICK_MS, delayUntilNextTick, nextPhaseChange, toTaskView } from './view';

jest.mock('@/core/rules-engine', () => ({
  ...jest.requireActual('@/core/rules-engine'),
  taskPhase: jest.fn(() => 'locked'),
}));

function task(over: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'x',
    kind: 'timed',
    dueAt: 10 * DRAFT_WINDOW_MS,
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: 0,
    ...over,
  };
}

describe('toTaskView', () => {
  it('fase pelo rules-engine e fim do rascunho', () => {
    const v = toTaskView(task({ createdAt: 100 }), 500);
    expect(rules.taskPhase).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }), 500);
    expect(v.phase).toBe('locked');
    expect(v.draftEndsAt).toBe(100 + DRAFT_WINDOW_MS);
  });
});

describe('nextPhaseChange', () => {
  it('fim do rascunho vem antes do vencimento', () => {
    expect(nextPhaseChange([task()], 10)).toBe(DRAFT_WINDOW_MS);
  });

  it('depois do rascunho, o instante em que vira atrasada', () => {
    const t = task();
    expect(nextPhaseChange([t], DRAFT_WINDOW_MS + 1)).toBe(t.dueAt + 1);
  });

  it('ignora fechadas e instantes passados', () => {
    expect(nextPhaseChange([task({ status: 'done' })], 10)).toBeNull();
    expect(nextPhaseChange([task()], 11 * DRAFT_WINDOW_MS)).toBeNull();
  });
});

describe('delayUntilNextTick', () => {
  it('no máximo o tique padrão', () => {
    expect(delayUntilNextTick([], 0)).toBe(CLOCK_TICK_MS);
    expect(delayUntilNextTick([task()], 10)).toBe(CLOCK_TICK_MS);
  });

  it('antes, se a fase muda logo', () => {
    expect(delayUntilNextTick([task()], DRAFT_WINDOW_MS - 1000)).toBe(1000);
  });
});
