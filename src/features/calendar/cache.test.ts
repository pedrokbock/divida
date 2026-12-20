import { getSetting, setSetting } from '@/data/settings-repo';

import { FakeCalendar, type CalendarEvent } from './calendar-port';
import {
  CALENDAR_CACHE_KEY,
  calendarWindow,
  loadFocusEvents,
  parseCache,
  subscribeCalendarChanged,
  syncCalendar,
} from './cache';

jest.mock('@/data/settings-repo', () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    getSetting: jest.fn(async (key: string) => store.get(key) ?? null),
    setSetting: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
  };
});

const store = (jest.requireMock('@/data/settings-repo') as { __store: Map<string, string> })
  .__store;

const HOUR = 60 * 60 * 1000;
const now = new Date(2026, 11, 17, 10, 0).getTime(); // horário local da máquina

const ev = (id: string, start: number, end: number, title = `[foco] ${id}`): CalendarEvent => ({
  id,
  title,
  start,
  end,
  allDay: false,
});

beforeEach(() => {
  store.clear();
  jest.clearAllMocks();
});

describe('calendarWindow', () => {
  it('do começo de hoje até o fim do 60º dia depois (local)', () => {
    const { from, to } = calendarWindow(now);
    expect(from).toBe(new Date(2026, 11, 17).getTime());
    expect(to).toBe(new Date(2027, 1, 16).getTime());
  });
});

describe('parseCache', () => {
  it('ausente ou estragado vira null', () => {
    expect(parseCache(null)).toBeNull();
    expect(parseCache('{ quebrado')).toBeNull();
    expect(parseCache('null')).toBeNull();
    expect(parseCache('{"events": 3}')).toBeNull();
  });

  it('descarta eventos malformados e mantém os bons', () => {
    const good = ev('a', now, now + HOUR);
    const raw = JSON.stringify({
      fetchedAt: 1,
      from: 2,
      to: 3,
      events: [good, { id: 'x' }, null, { ...good, start: 'ontem' }],
    });
    expect(parseCache(raw)).toEqual({ fetchedAt: 1, from: 2, to: 3, events: [good] });
  });
});

describe('syncCalendar', () => {
  it('busca a janela, grava o cache e avisa que mudou', async () => {
    const a = ev('a', now + HOUR, now + 2 * HOUR);
    const port = new FakeCalendar([a]);
    const listener = jest.fn();
    const unsubscribe = subscribeCalendarChanged(listener);

    await expect(syncCalendar(port, now)).resolves.toBe(true);
    expect(port.calls).toEqual([calendarWindow(now)]);
    const saved = JSON.parse(store.get(CALENDAR_CACHE_KEY)!);
    expect(saved).toEqual({ fetchedAt: now, ...calendarWindow(now), events: [a] });
    expect(listener).toHaveBeenCalledTimes(1);

    // Mesmos eventos: não avisa e devolve false.
    await expect(syncCalendar(port, now + HOUR)).resolves.toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('falha da porta mantém o cache anterior e não rejeita', async () => {
    const a = ev('a', now + HOUR, now + 2 * HOUR);
    const port = new FakeCalendar([a]);
    await syncCalendar(port, now);
    const before = store.get(CALENDAR_CACHE_KEY);

    port.failNext = new Error('sem rede');
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(syncCalendar(port, now + HOUR)).resolves.toBe(false);
    expect(warn).toHaveBeenCalled();
    expect(store.get(CALENDAR_CACHE_KEY)).toBe(before);
    warn.mockRestore();
  });

  it('agenda esvaziada conta como mudança (o bloqueio de foco precisa sair)', async () => {
    const port = new FakeCalendar([ev('a', now + HOUR, now + 2 * HOUR)]);
    await syncCalendar(port, now);
    port.setEvents([]);
    await expect(syncCalendar(port, now)).resolves.toBe(true);
  });
});

describe('loadFocusEvents', () => {
  it('sem cache: lista vazia', async () => {
    await expect(loadFocusEvents()).resolves.toEqual([]);
  });

  it('devolve os eventos do cache no formato do rules-engine', async () => {
    const a = { ...ev('a', now, now + HOUR), allDay: true };
    await syncCalendar(new FakeCalendar([a]), now);
    await expect(loadFocusEvents()).resolves.toEqual([
      { id: 'a', title: a.title, start: a.start, end: a.end, allDay: true },
    ]);
  });

  it('o bloqueio só enxerga os 7 dias de antes, mesmo com o cache de 60', async () => {
    const near = ev('perto', now + HOUR, now + 2 * HOUR);
    const far = ev('longe', now + 30 * 24 * HOUR, now + 30 * 24 * HOUR + HOUR);
    await syncCalendar(new FakeCalendar([near, far]), now);
    const ids = (await loadFocusEvents()).map((e) => e.id);
    expect(ids).toEqual(['perto']);
  });

  it('erro ao ler o banco vira lista vazia (nunca impede o snapshot)', async () => {
    jest.mocked(getSetting).mockRejectedValueOnce(new Error('banco travado'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(loadFocusEvents()).resolves.toEqual([]);
    warn.mockRestore();
    expect(setSetting).not.toHaveBeenCalled();
  });
});
