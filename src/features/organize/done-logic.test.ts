import { doneDayLabel, groupDoneByDay } from './done-logic';

const at = (m: number, d: number, h = 12) => new Date(2026, m - 1, d, h).getTime();
const NOW = at(12, 20, 10);
const done = (id: string, doneAt: number | null, projectId = 'p') => ({ id, doneAt, projectId });

describe('doneDayLabel', () => {
  it('hoje, ontem e data', () => {
    expect(doneDayLabel(at(12, 20, 0), NOW)).toBe('Hoje');
    expect(doneDayLabel(at(12, 19, 0), NOW)).toBe('Ontem');
    expect(doneDayLabel(at(12, 14, 0), NOW)).toMatch(/^Segunda, 14 dez\.$/);
  });
});

describe('groupDoneByDay', () => {
  const tasks = [
    done('a', at(12, 20, 9)),
    done('b', at(12, 19, 22)),
    done('c', at(12, 20, 11)),
    done('d', at(12, 10, 8), 'outro'),
    done('sem', null),
  ];

  it('agrupa por dia, mais recente primeiro, e ignora sem data', () => {
    const { days, total, shown } = groupDoneByDay(tasks, NOW);
    expect(days.map((d) => d.label)).toEqual(['Hoje', 'Ontem', expect.stringMatching(/10 dez/)]);
    expect(days[0].tasks.map((t) => t.id)).toEqual(['c', 'a']);
    expect(total).toBe(4);
    expect(shown).toBe(4);
  });

  it('filtra por projeto', () => {
    const { days, total } = groupDoneByDay(tasks, NOW, { projectId: 'outro' });
    expect(total).toBe(1);
    expect(days[0].tasks[0].id).toBe('d');
  });

  it('pagina com limit e informa o total', () => {
    const { days, total, shown } = groupDoneByDay(tasks, NOW, { limit: 2 });
    expect(shown).toBe(2);
    expect(total).toBe(4);
    expect(days).toHaveLength(1);
  });
});
