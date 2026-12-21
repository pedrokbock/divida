import {
  addDaysIso,
  countByDay,
  daysBetweenIso,
  isoOfInstant,
  localInstant,
  monthGrid,
  monthTitle,
  scheduleShortcuts,
  shiftMonth,
} from './calendar-logic';

const OFFSET = -180;
// Sábado 19/12/2026, 10h em Brasília.
const SAT = Date.UTC(2026, 11, 19, 13, 0);

describe('monthGrid', () => {
  it('dezembro de 2026 começa numa terça e cobre 5 semanas', () => {
    const grid = monthGrid(2026, 11);
    expect(grid).toHaveLength(5);
    expect(grid[0][0].iso).toBe('2026-11-29'); // domingo anterior
    expect(grid[0][0].inMonth).toBe(false);
    expect(grid[0][2].iso).toBe('2026-12-01');
    expect(grid[0][2].inMonth).toBe(true);
    expect(grid[4][4]).toMatchObject({ iso: '2026-12-31', inMonth: true });
    for (const week of grid) expect(week).toHaveLength(7);
  });

  it('fevereiro de 2026 cabe em 4 semanas exatas', () => {
    const grid = monthGrid(2026, 1);
    expect(grid).toHaveLength(4);
    expect(grid[0][0].iso).toBe('2026-02-01');
    expect(grid[3][6].iso).toBe('2026-02-28');
  });

  it('mês que precisa de 6 semanas', () => {
    expect(monthGrid(2026, 7)).toHaveLength(6); // agosto/2026: começa no sábado
  });
});

describe('navegação de mês', () => {
  it('passa de dezembro pra janeiro e volta', () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftMonth(2026, 5, 14)).toEqual({ year: 2027, month: 7 });
  });
  it('título do mês', () => {
    expect(monthTitle(2026, 11)).toBe('dezembro de 2026');
    expect(monthTitle(2027, 2)).toBe('março de 2027');
  });
});

describe('countByDay', () => {
  it('conta por dia local e ignora sem data', () => {
    const t = (d: number, h: number, m = 0) => Date.UTC(2026, 11, d, h + 3, m); // hora de Brasília
    const counts = countByDay([t(20, 9), t(20, 23, 59), t(21, 0, 5), null], OFFSET);
    expect(counts).toEqual({ '2026-12-20': 2, '2026-12-21': 1 });
  });
  it('23h59 em Brasília ainda é o mesmo dia (não vira o dia seguinte em UTC)', () => {
    expect(isoOfInstant(Date.UTC(2026, 11, 21, 2, 59), OFFSET)).toBe('2026-12-20');
  });
});

describe('scheduleShortcuts', () => {
  it('num sábado, o fim de semana é hoje e a próxima semana é a segunda', () => {
    const list = scheduleShortcuts(SAT, OFFSET);
    expect(list.map((s) => [s.key, s.iso])).toEqual([
      ['today', '2026-12-19'],
      ['tomorrow', '2026-12-20'],
      ['next_week', '2026-12-21'],
    ]);
  });

  it('numa quinta, o fim de semana é o sábado', () => {
    const thu = Date.UTC(2026, 11, 17, 13, 0);
    const list = scheduleShortcuts(thu, OFFSET);
    expect(list.map((s) => [s.key, s.iso, s.hint])).toEqual([
      ['today', '2026-12-17', 'qui'],
      ['tomorrow', '2026-12-18', 'sex'],
      ['weekend', '2026-12-19', 'sáb'],
      ['next_week', '2026-12-21', 'seg'],
    ]);
  });

  it('numa segunda, a próxima semana é daqui a 7 dias', () => {
    const mon = Date.UTC(2026, 11, 21, 13, 0);
    const next = scheduleShortcuts(mon, OFFSET).find((s) => s.key === 'next_week');
    expect(next?.iso).toBe('2026-12-28');
  });
});

describe('datas auxiliares', () => {
  it('addDaysIso atravessa mês e ano', () => {
    expect(addDaysIso('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('daysBetweenIso', () => {
    expect(daysBetweenIso('2026-12-19', '2027-01-15')).toBe(27);
  });
  it('localInstant respeita o fuso', () => {
    expect(localInstant('2026-12-20', 18, 0, OFFSET)).toBe(Date.UTC(2026, 11, 20, 21, 0));
  });
});
