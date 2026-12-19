import { quickAddInput, quickTimes } from './quick';

const local = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).getTime();
const offsetAt = (at: number) => -new Date(at).getTimezoneOffset();

describe('quickAddInput', () => {
  it('sem pista de horário vira fim do dia', () => {
    const now = local(19, 10);
    expect(quickAddInput('Mandar o relatório', now, offsetAt(now))).toEqual({
      title: 'Mandar o relatório',
      kind: 'end_of_day',
    });
  });

  it('com horário vira tarefa com horário e tira a pista do título', () => {
    const now = local(19, 10);
    const input = quickAddInput('ligar pro banco às 18h', now, offsetAt(now));
    expect(input.kind).toBe('timed');
    expect(input.kind === 'timed' && input.dueAt).toBe(local(19, 18));
    expect(input.title.toLowerCase()).toBe('ligar pro banco');
  });
});

describe('quickTimes', () => {
  it('de manhã: em 2h, meio-dia, 18h e amanhã 9h', () => {
    const times = quickTimes(local(19, 8));
    expect(times.map((t) => t.label)).toEqual(['Em 2h', 'Hoje 12h', 'Hoje 18h', 'Amanhã 9h']);
    expect(times[0].at).toBe(local(19, 10));
  });

  it('não repete horário igual (em 2h = 12h)', () => {
    const times = quickTimes(local(19, 10));
    expect(times.filter((t) => t.at === local(19, 12))).toHaveLength(1);
  });

  it('à noite sobra só o que cabe depois da hora de rascunho', () => {
    expect(quickTimes(local(19, 20, 30)).map((t) => t.label)).toEqual(['Em 2h', 'Amanhã 9h']);
  });
});
