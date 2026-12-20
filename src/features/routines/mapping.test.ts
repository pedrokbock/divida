import type { Routine } from '@/core/rules-engine';

import { parseCreatedDays, parseRoutines, serializeRoutines } from './mapping';

const routine: Routine = {
  id: 'r1',
  title: 'Treinar',
  kind: 'timed',
  time: { hour: 7, minute: 0 },
  days: [1, 3, 5],
  active: true,
  createdAt: 1,
};

describe('parseRoutines', () => {
  it('lê o que gravou', () => {
    expect(parseRoutines(serializeRoutines([routine]))).toEqual({
      routines: [routine],
      dropped: 0,
    });
  });

  it('descarta item inválido e conta', () => {
    const text = JSON.stringify([routine, { ...routine, id: 'r2', days: [] }, { lixo: true }]);
    expect(parseRoutines(text)).toEqual({ routines: [routine], dropped: 2 });
  });

  it('ausente ou estragado vira lista vazia', () => {
    expect(parseRoutines(null)).toEqual({ routines: [], dropped: 0 });
    expect(parseRoutines('{')).toEqual({ routines: [], dropped: 1 });
  });
});

describe('parseCreatedDays', () => {
  it('lê o registro e ignora o estragado', () => {
    expect(parseCreatedDays('{"r1":["2026-12-20"]}')).toEqual({ r1: ['2026-12-20'] });
    expect(parseCreatedDays('{"r1":3}')).toEqual({});
    expect(parseCreatedDays('x')).toEqual({});
    expect(parseCreatedDays(null)).toEqual({});
  });
});
