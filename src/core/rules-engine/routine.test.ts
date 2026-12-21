import {
  describeWeekdays,
  localDayKey,
  markRoutineDays,
  normalizeRoutine,
  routineOccurrences,
  type Routine,
} from './routine';

const BRT = -180;
const HOUR = 60 * 60 * 1000;
/** Instante local de Brasília. 20/12/2026 é domingo. */
const brt = (day: number, hour: number, minute = 0) => Date.UTC(2026, 11, day, hour + 3, minute);

const base: Routine = {
  id: 'r1',
  title: 'Estudar',
  kind: 'end_of_day',
  time: null,
  days: [0, 1, 2, 3, 4, 5, 6],
  active: true,
  createdAt: brt(1, 0),
};

describe('localDayKey', () => {
  it('usa o dia local, não o UTC', () => {
    // 22h de Brasília já é dia seguinte em UTC.
    expect(localDayKey(brt(20, 22), BRT)).toBe('2026-12-20');
    expect(localDayKey(brt(31, 22), BRT, 1)).toBe('2027-01-01');
  });
});

describe('routineOccurrences', () => {
  it('cria hoje (fim do dia) e amanhã (23h59 com horário)', () => {
    const out = routineOccurrences([base], {}, brt(20, 9), BRT);
    expect(out).toEqual([
      { routineId: 'r1', day: '2026-12-20', input: { title: 'Estudar', kind: 'end_of_day' } },
      {
        routineId: 'r1',
        day: '2026-12-21',
        input: { title: 'Estudar', kind: 'timed', dueAt: brt(21, 23, 59) + 59_999 },
      },
    ]);
  });

  it('não repete dia já criado', () => {
    const out = routineOccurrences([base], { r1: ['2026-12-20'] }, brt(20, 9), BRT);
    expect(out.map((o) => o.day)).toEqual(['2026-12-21']);
  });

  it('respeita os dias da semana', () => {
    // Domingo: só segunda (amanhã) entra numa rotina de dias úteis.
    const out = routineOccurrences([{ ...base, days: [1, 2, 3, 4, 5] }], {}, brt(20, 9), BRT);
    expect(out.map((o) => o.day)).toEqual(['2026-12-21']);
  });

  it('pula rotina pausada', () => {
    expect(routineOccurrences([{ ...base, active: false }], {}, brt(20, 9), BRT)).toEqual([]);
  });

  it('fim do dia depois das 23h não cria a de hoje', () => {
    const out = routineOccurrences([base], {}, brt(20, 23, 10), BRT);
    expect(out.map((o) => o.day)).toEqual(['2026-12-21']);
  });

  it('com horário: pula hoje se o prazo cai dentro da hora de rascunho', () => {
    const timed: Routine = { ...base, kind: 'timed', time: { hour: 10, minute: 30 } };
    expect(routineOccurrences([timed], {}, brt(20, 9, 30), BRT).map((o) => o.day)).toEqual([
      '2026-12-21',
    ]);
    const early = routineOccurrences([timed], {}, brt(20, 8), BRT);
    expect(early[0]).toEqual({
      routineId: 'r1',
      day: '2026-12-20',
      input: { title: 'Estudar', kind: 'timed', dueAt: brt(20, 10, 30) },
    });
    expect(early[0]!.input.kind === 'timed' && early[0]!.input.dueAt - brt(20, 8)).toBe(2.5 * HOUR);
  });
});

describe('markRoutineDays', () => {
  it('junta os dias novos, tira rotina apagada e dia velho', () => {
    const next = markRoutineDays(
      { r1: ['2026-12-01', '2026-12-19'], apagada: ['2026-12-19'] },
      [{ routineId: 'r1', day: '2026-12-20' }],
      ['r1', 'r2'],
      brt(20, 9),
      BRT,
    );
    expect(next).toEqual({ r1: ['2026-12-19', '2026-12-20'] });
  });
});

describe('normalizeRoutine', () => {
  it('exige título, dia e horário', () => {
    expect(normalizeRoutine({ ...base, title: '  ' }).ok).toBe(false);
    expect(normalizeRoutine({ ...base, days: [] }).ok).toBe(false);
    expect(normalizeRoutine({ ...base, kind: 'timed', time: null }).ok).toBe(false);
    expect(normalizeRoutine({ ...base, kind: 'timed', time: { hour: 24, minute: 0 } }).ok).toBe(
      false,
    );
  });

  it('ordena os dias, tira repetidos e limpa o horário do fim do dia', () => {
    const r = normalizeRoutine({
      ...base,
      title: ' Ler ',
      days: [5, 1, 1],
      time: { hour: 9, minute: 0 },
    });
    expect(r).toEqual({ ok: true, value: { ...base, title: 'Ler', days: [1, 5], time: null } });
  });
});

describe('describeWeekdays', () => {
  it('nomeia os conjuntos comuns', () => {
    expect(describeWeekdays([0, 1, 2, 3, 4, 5, 6])).toBe('Todo dia');
    expect(describeWeekdays([1, 2, 3, 4, 5])).toBe('Dias úteis');
    expect(describeWeekdays([6, 0])).toBe('Fim de semana');
    expect(describeWeekdays([5, 1, 3])).toBe('seg, qua, sex');
  });
});

describe('rotina com projeto e prioridade (criação rápida)', () => {
  const withExtras: Routine = {
    ...base,
    kind: 'timed',
    time: { hour: 18, minute: 0 },
    days: [1],
    projectId: 'p-saude',
    sectionId: 's-treino',
    priority: 2,
  };

  it('cada ocorrência nasce no projeto, na seção e com a prioridade da rotina', () => {
    // Domingo 20/12 9h: a ocorrência de amanhã (segunda) às 18h.
    const out = routineOccurrences([withExtras], {}, brt(20, 9), BRT);
    expect(out).toHaveLength(1);
    expect(out[0].input).toMatchObject({
      title: 'Estudar',
      kind: 'timed',
      projectId: 'p-saude',
      sectionId: 's-treino',
      priority: 2,
    });
  });

  it('rotina antiga (sem esses campos) segue igual', () => {
    const out = routineOccurrences([base], {}, brt(20, 9), BRT);
    expect(out[0].input).toEqual({ title: 'Estudar', kind: 'end_of_day' });
  });

  it('prioridade inválida some na normalização', () => {
    const r = normalizeRoutine({ ...withExtras, priority: 9 as never });
    expect(r.ok && r.value.priority).toBeUndefined();
  });
});
