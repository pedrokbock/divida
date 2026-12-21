import { rowDate, shortDay, toneForDays } from './row-date';

const at = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();
const NOW = at(2026, 12, 17, 14, 26); // quinta-feira

const base = {
  status: 'open' as const,
  kind: 'end_of_day' as const,
  dueAt: null as number | null,
  plannedAt: null as number | null,
  doneAt: null as number | null,
  phase: 'locked',
};

describe('shortDay', () => {
  it('usa palavras pra perto e abreviações depois', () => {
    expect(shortDay(NOW, NOW)).toBe('Hoje');
    expect(shortDay(at(2026, 12, 18), NOW)).toBe('Amanhã');
    expect(shortDay(at(2026, 12, 16), NOW)).toBe('Ontem');
    expect(shortDay(at(2026, 12, 20), NOW)).toMatch(/^dom/);
    expect(shortDay(at(2026, 12, 28), NOW)).toMatch(/^28 dez/);
    expect(shortDay(at(2027, 1, 5), NOW)).toContain('2027');
  });
});

describe('toneForDays', () => {
  it('vermelho atrasada, verde hoje, âmbar amanhã, roxo 2 a 7, neutro depois', () => {
    expect(toneForDays(-1, false)).toBe('danger');
    expect(toneForDays(0, true)).toBe('danger');
    expect(toneForDays(0, false)).toBe('success');
    expect(toneForDays(1, false)).toBe('warning');
    expect(toneForDays(2, false)).toBe('violet');
    expect(toneForDays(7, false)).toBe('violet');
    expect(toneForDays(8, false)).toBe('muted');
  });
});

describe('rowDate', () => {
  it('sem data não mostra nada', () => {
    expect(rowDate(base, NOW)).toBeNull();
  });
  it('fim do dia de hoje: verde, sem hora', () => {
    expect(rowDate({ ...base, dueAt: at(2026, 12, 17, 23, 59) }, NOW)).toEqual({
      label: 'Hoje',
      tone: 'success',
    });
  });
  it('com horário mostra a hora', () => {
    const due = at(2026, 12, 17, 18, 0);
    expect(rowDate({ ...base, kind: 'timed', dueAt: due }, NOW)).toEqual({
      label: 'Hoje 18h',
      tone: 'success',
    });
  });
  it('atrasada fica vermelha, mesmo hoje', () => {
    const due = at(2026, 12, 17, 10, 0);
    expect(rowDate({ ...base, kind: 'timed', dueAt: due, phase: 'overdue' }, NOW)).toEqual({
      label: 'Hoje 10h',
      tone: 'danger',
    });
  });
  it('planejada que passou com o prazo valendo é âmbar, não dívida', () => {
    const r = rowDate(
      { ...base, dueAt: at(2026, 12, 20, 23, 59), plannedAt: at(2026, 12, 15, 23, 59) },
      NOW,
    );
    expect(r?.tone).toBe('warning');
  });
  it('usa a data planejada em vez do prazo', () => {
    const r = rowDate(
      { ...base, dueAt: at(2026, 12, 30, 23, 59), plannedAt: at(2026, 12, 19, 23, 59) },
      NOW,
    );
    expect(r?.tone).toBe('violet');
  });
  it('concluída mostra quando, neutro', () => {
    expect(
      rowDate({ ...base, status: 'done', doneAt: NOW, dueAt: NOW, phase: 'done' }, NOW),
    ).toEqual({ label: 'Concluída hoje', tone: 'muted' });
  });
});
