// "Repetir amanhã" (proposta de 19/12/2026, ideia 4).
import { computeDueAt, repeatTomorrowInput } from './index';

const BRT = -180;
/** Instante de um horário em Brasília. */
const brt = (day: number, hour: number, minute = 0) => Date.UTC(2026, 11, day, hour + 3, minute);

describe('repeatTomorrowInput', () => {
  it('fim do dia vira com horário às 23h59 de amanhã', () => {
    const input = repeatTomorrowInput(
      { title: 'Ler 10 páginas', kind: 'end_of_day', dueAt: brt(19, 23, 59) },
      brt(19, 15),
      BRT,
    );
    expect(input).toEqual({
      title: 'Ler 10 páginas',
      kind: 'timed',
      dueAt: brt(20, 23, 59) + 59_999,
    });
  });

  it('com horário mantém a hora local, amanhã', () => {
    const input = repeatTomorrowInput(
      { title: 'Academia', kind: 'timed', dueAt: brt(19, 18, 30) },
      brt(19, 19),
      BRT,
    );
    expect(input.kind === 'timed' && input.dueAt).toBe(brt(20, 18, 30));
  });

  it('pula mais um dia se cair dentro da hora de rascunho', () => {
    const input = repeatTomorrowInput(
      { title: 'Remédio', kind: 'timed', dueAt: brt(19, 0, 30) },
      brt(19, 23, 50),
      BRT,
    );
    expect(input.kind === 'timed' && input.dueAt).toBe(brt(21, 0, 30));
  });

  it('o resultado sempre passa no computeDueAt', () => {
    const now = brt(19, 23, 30);
    for (const task of [
      { title: 'a', kind: 'end_of_day' as const, dueAt: brt(19, 23, 59) },
      { title: 'b', kind: 'timed' as const, dueAt: brt(18, 9) },
    ]) {
      expect(computeDueAt(repeatTomorrowInput(task, now, BRT), now, BRT).ok).toBe(true);
    }
  });
});
