import type { Contract } from '@/core/rules-engine';

import { nextChangeAt, scheduledContract } from './schedule';

const c = (id: string, effectiveAt: number, createdAt: number): Contract => ({
  id,
  apps: ['tiktok'],
  content: [],
  effectiveAt,
  lockedUntil: effectiveAt + 1,
  createdAt,
});

describe('scheduledContract e nextChangeAt', () => {
  const list = [c('a', 0, 0), c('b', 500, 100), c('c', 300, 50)];

  it('agendado é o mais novo com effectiveAt no futuro', () => {
    expect(scheduledContract(list, 100)?.id).toBe('b');
    expect(scheduledContract(list, 500)).toBeNull();
  });

  it('próxima mudança é o agendado mais cedo', () => {
    expect(nextChangeAt(list, 100)).toBe(300);
    expect(nextChangeAt(list, 300)).toBe(500);
    expect(nextChangeAt(list, 500)).toBeNull();
  });
});
