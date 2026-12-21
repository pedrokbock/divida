import {
  compactDays,
  countByDay,
  dayHeading,
  dayKey,
  dayLabel,
  gapLabel,
  daySequence,
  groupByDay,
  monthGrid,
  sequenceLength,
  taskDay,
  weekOffsetOf,
  weekStrip,
} from './group-by-day';

const at = (m: number, d: number, h = 12, min = 0) => new Date(2026, m - 1, d, h, min).getTime();
// 20/12/2026 é domingo.
const NOW = at(12, 20, 10);

const task = (id: string, plannedAt: number | null, dueAt: number | null) => ({
  id,
  plannedAt,
  dueAt,
});
const event = (id: string, start: number, end: number, allDay = false) => ({
  id,
  start,
  end,
  allDay,
});

describe('taskDay', () => {
  it('prefere a data planejada ao prazo', () => {
    expect(taskDay(task('a', at(12, 22), at(12, 25)))).toBe(at(12, 22, 0));
  });
  it('usa o prazo sem data planejada e null sem nada', () => {
    expect(taskDay(task('a', null, at(12, 25, 23, 59)))).toBe(at(12, 25, 0));
    expect(taskDay(task('a', null, null))).toBeNull();
  });
});

describe('taskDay com data corrompida', () => {
  const bad = (plannedAt: unknown, dueAt: unknown) =>
    ({ plannedAt, dueAt }) as unknown as Parameters<typeof taskDay>[0];
  it('NaN, Infinity e texto viram "sem data" (não derrubam a aba)', () => {
    expect(taskDay(bad(Number.NaN, null))).toBeNull();
    expect(taskDay(bad(Infinity, null))).toBeNull();
    expect(taskDay(bad('2026-12-20', null))).toBeNull();
    expect(taskDay(bad(undefined, undefined))).toBeNull();
  });
  it('groupByDay manda a tarefa corrompida pra "sem data"', () => {
    const t = bad(Number.NaN, null) as ReturnType<typeof task>;
    expect(groupByDay([t], [], NOW).undated).toEqual([t]);
    expect(countByDay([t]).size).toBe(0);
  });
});

describe('groupByDay', () => {
  it('agrupa por dia, ordena e separa atrasadas e sem data', () => {
    const g = groupByDay(
      [
        task('late', null, at(12, 18, 23, 59)),
        task('b', null, at(12, 23, 23, 59)),
        task('a', at(12, 21), at(12, 30)),
        task('c', at(12, 21), null),
        task('none', null, null),
      ],
      [],
      NOW,
    );
    expect(g.earlier.map((t) => t.id)).toEqual(['late']);
    expect(g.undated.map((t) => t.id)).toEqual(['none']);
    expect(g.days.map((d) => [d.key, d.tasks.map((t) => t.id)])).toEqual([
      ['2026-12-21', ['a', 'c']],
      ['2026-12-23', ['b']],
    ]);
  });

  it('põe evento no meio, dia inteiro primeiro, e repete o que cruza dias', () => {
    const g = groupByDay(
      [task('t', at(12, 21), null)],
      [
        event('x', at(12, 21, 15), at(12, 21, 16)),
        event('y', at(12, 21, 9), at(12, 21, 10)),
        event('d', at(12, 21, 0), at(12, 22, 0), true),
        event('multi', at(12, 24, 20), at(12, 26, 8)),
      ],
      NOW,
    );
    expect(g.days.map((d) => d.key)).toEqual([
      '2026-12-21',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
    ]);
    expect(g.days[0].events.map((e) => e.id)).toEqual(['d', 'y', 'x']);
    expect(g.days[0].tasks).toHaveLength(1);
  });

  it('evento que termina à meia-noite não toca o dia seguinte', () => {
    const g = groupByDay([], [event('e', at(12, 20, 22), at(12, 21, 0))], NOW);
    expect(g.days.map((d) => d.key)).toEqual(['2026-12-20']);
  });

  it('ignora o que vem antes de `from` e mantém o que já passou hoje', () => {
    const g = groupByDay(
      [task('a', at(12, 21), null), task('b', at(12, 23), null)],
      [event('e', at(12, 20, 8), at(12, 20, 9))],
      NOW,
      { from: at(12, 22) },
    );
    expect(g.days.map((d) => d.key)).toEqual(['2026-12-23']);
  });

  it('estado vazio', () => {
    expect(groupByDay([], [], NOW)).toEqual({ earlier: [], days: [], undated: [] });
  });
});

describe('weekStrip', () => {
  it('traz segunda a domingo com contagem e o dia de hoje', () => {
    const counts = countByDay([task('a', at(12, 21), null), task('b', null, at(12, 21, 23, 59))]);
    const week = weekStrip(NOW, 0, counts);
    expect(week.map((c) => c.key)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
    expect(week[6].isToday).toBe(true);
    expect(week[0].isPast).toBe(true);
    const next = weekStrip(NOW, 1, counts);
    expect(next[0].key).toBe('2026-12-21');
    expect(next[0].count).toBe(2);
  });
});

describe('monthGrid', () => {
  it('completa semanas e marca dias de fora', () => {
    const { weeks } = monthGrid(NOW, 0, new Map());
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0][0].key).toBe('2026-11-30');
    expect(weeks[0][0].outside).toBe(true);
    expect(weeks.flat().filter((c) => !c.outside)).toHaveLength(31);
    expect(weeks.flat().find((c) => c.isToday)?.key).toBe('2026-12-20');
  });
  it('desloca de mês', () => {
    const { month } = monthGrid(NOW, 1, new Map());
    expect(dayKey(month)).toBe('2027-01-01');
  });
});

describe('weekOffsetOf', () => {
  it('conta semanas a partir da de hoje', () => {
    expect(weekOffsetOf(at(12, 20), NOW)).toBe(0);
    expect(weekOffsetOf(at(12, 21), NOW)).toBe(1);
    expect(weekOffsetOf(at(12, 10), NOW)).toBe(-1);
  });
});

describe('dias em sequência', () => {
  it('cabeçalho com data e complemento de hoje e amanhã', () => {
    expect(dayLabel(at(12, 20, 0))).toBe('Domingo, 20 dez.');
    expect(dayHeading(at(12, 20, 0), NOW)).toBe('Domingo, 20 dez. • Hoje');
    expect(dayHeading(at(12, 21, 0), NOW)).toBe('Segunda-feira, 21 dez. • Amanhã');
    expect(dayHeading(at(12, 23, 0), NOW)).toBe('Quarta-feira, 23 dez.');
  });

  it('inclui os dias vazios no meio, de hoje em diante', () => {
    const groups = groupByDay([task('a', at(12, 23), null)], [], NOW);
    const seq = daySequence(groups.days, at(12, 20, 0), 5);
    expect(seq.map((d) => d.key)).toEqual([
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
    ]);
    expect(seq.map((d) => d.tasks.length)).toEqual([0, 0, 0, 1, 0]);
  });

  it('o tamanho cobre o último dia com algo, com mínimo e máximo', () => {
    const days = [{ day: at(12, 25, 0) }];
    expect(sequenceLength(days, at(12, 20, 0), { min: 3 })).toBe(6);
    expect(sequenceLength([], at(12, 20, 0))).toBe(14);
    expect(sequenceLength([{ day: at(12, 20, 0) + 400 * 86_400_000 }], at(12, 20, 0))).toBe(120);
  });

  it('atravessa a virada de mês e de ano', () => {
    const seq = daySequence([], at(12, 30, 0), 4);
    expect(seq.map((d) => d.key)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });
});

describe('compactDays', () => {
  const D = (n: number) => new Date(2026, 11, n).getTime();
  const g = (n: number, tasks = 1) => ({
    key: dayKey(D(n)),
    day: D(n),
    tasks: Array.from({ length: tasks }, () => ({})),
    events: [],
  });
  it('sem nada: vazio', () => {
    const r = compactDays([], D(20), 30);
    expect(r.items).toEqual([]);
    expect(r.nextDay).toBeNull();
  });
  it('lacuna entre dias com conteúdo e nenhuma depois do último', () => {
    const r = compactDays([g(20), g(25)], D(20), 30);
    expect(r.items.map((i) => i.type)).toEqual(['day', 'gap', 'day']);
    const gap = r.items[1];
    expect(gap.type === 'gap' && gap.until).toBe(D(24));
    expect(gap.type === 'gap' && gap.from).toBe(D(21));
  });
  it('lacuna no começo quando o primeiro dia não é o escolhido', () => {
    const r = compactDays([g(23)], D(20), 30);
    expect(r.items[0]).toMatchObject({ type: 'gap', from: D(20), until: D(22) });
  });
  it('dias além da janela ficam escondidos, com o próximo', () => {
    const r = compactDays([g(21), g(30)], D(20), 5);
    expect(r.items).toHaveLength(2);
    expect(r.hiddenDays).toBe(1);
    expect(r.nextDay).toBe(D(30));
  });
  it('ignora dias vazios do agrupamento', () => {
    expect(compactDays([g(21, 0)], D(20), 30).items).toEqual([]);
  });
});

describe('gapLabel', () => {
  it('um dia e vários dias', () => {
    expect(gapLabel(new Date(2026, 11, 22).getTime(), new Date(2026, 11, 22).getTime())).toBe(
      'Nada em 22 dez.',
    );
    expect(gapLabel(new Date(2026, 11, 21).getTime(), new Date(2026, 11, 28).getTime())).toBe(
      'Nada até 28 dez.',
    );
  });
});
