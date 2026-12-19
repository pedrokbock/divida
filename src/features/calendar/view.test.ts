import { CONTRACT_LOCK_MS, type Contract, legacyRules } from '@/core/rules-engine';

import type { CalendarEvent } from './calendar-port';
import { nextAgendaTick, todayAgenda } from './view';

const HOUR = 60 * 60 * 1000;
const at = (h: number, m = 0, day = 17) => new Date(2026, 11, day, h, m).getTime();
const now = at(10);

const ev = (id: string, start: number, end: number, title: string, allDay = false) =>
  ({ id, title, start, end, allDay }) satisfies CalendarEvent;

const contract: Contract = {
  id: 'c1',
  rules: legacyRules(['tiktok'], ['instagram_reels']),
  effectiveAt: now - 24 * HOUR,
  lockedUntil: now + CONTRACT_LOCK_MS,
  createdAt: now - 24 * HOUR,
};

describe('todayAgenda', () => {
  it('só eventos que tocam o dia, dia inteiro primeiro, depois por início', () => {
    const events = [
      ev('tarde', at(15), at(16), 'Dentista'),
      ev('ontem', at(9, 0, 16), at(10, 0, 16), 'Ontem'),
      ev('amanha', at(9, 0, 18), at(10, 0, 18), 'Amanhã'),
      ev('madrugada', at(23, 0, 16), at(1), 'Vira a noite'),
      ev('dia', at(0), at(0, 0, 18), 'Feriado', true),
      ev('foco', at(9), at(11), '[Foco] estudar'),
    ];
    const { items } = todayAgenda(events, [contract], now);
    expect(items.map((i) => i.id)).toEqual(['dia', 'madrugada', 'foco', 'tarde']);
    expect(items.find((i) => i.id === 'foco')).toMatchObject({ focus: true, now: true });
    expect(items.find((i) => i.id === 'tarde')).toMatchObject({ focus: false, now: false });
    expect(items.find((i) => i.id === 'dia')).toMatchObject({ focus: false });
  });

  it('foco valendo com contrato: bloqueando até o fim do bloco contínuo', () => {
    const events = [
      ev('a', at(9), at(11), '[foco] a'),
      ev('b', at(11), at(12, 30), '[foco] b'),
      ev('c', at(14), at(15), '[foco] c'),
    ];
    const { focus } = todayAgenda(events, [contract], now);
    expect(focus.blocking).toBe(true);
    expect(focus.until).toBe(at(12, 30));
  });

  it('sem contrato o foco aparece, mas não bloqueia', () => {
    const { focus } = todayAgenda([ev('a', at(9), at(11), '[foco] a')], [], now);
    expect(focus).toMatchObject({ blocking: false, until: at(11) });
  });

  it('sem eventos: vazio', () => {
    expect(todayAgenda([], [contract], now)).toEqual({
      items: [],
      focus: { active: [], blocking: false, until: null },
    });
  });
});

describe('nextAgendaTick', () => {
  it('próximo início ou fim depois de agora', () => {
    const events = [ev('a', at(9), at(11), 'a'), ev('b', at(10, 30), at(12), 'b')];
    expect(nextAgendaTick(events, now)).toBe(at(10, 30));
    expect(nextAgendaTick(events, at(11, 30))).toBe(at(12));
    expect(nextAgendaTick(events, at(12))).toBeNull();
  });
});
