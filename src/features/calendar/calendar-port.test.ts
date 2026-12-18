import { demoCalendar, FakeCalendar, NoopCalendar, type CalendarEvent } from './calendar-port';

const HOUR = 60 * 60 * 1000;
const t0 = Date.UTC(2026, 11, 17, 13, 0);

const ev = (id: string, start: number, end: number, title = id): CalendarEvent => ({
  id,
  title,
  start,
  end,
  allDay: false,
});

describe('NoopCalendar', () => {
  it('sem agenda: não conectado e nenhum evento', async () => {
    const port = new NoopCalendar();
    expect(port.connected).toBe(false);
    await expect(port.listEvents(0, Number.MAX_SAFE_INTEGER)).resolves.toEqual([]);
  });
});

describe('FakeCalendar', () => {
  const a = ev('a', t0, t0 + HOUR);
  const b = ev('b', t0 + 2 * HOUR, t0 + 3 * HOUR);
  const c = ev('c', t0 - 2 * HOUR, t0 - HOUR);

  it('devolve os que se sobrepõem à janela [from, to), por início', async () => {
    const port = new FakeCalendar([b, c, a]);
    await expect(port.listEvents(t0 - 90 * 60 * 1000, t0 + 2 * HOUR)).resolves.toEqual([c, a]);
  });

  it('janela meio aberta: evento que termina em from ou começa em to fica fora', async () => {
    const port = new FakeCalendar([a]);
    await expect(port.listEvents(a.end, a.end + HOUR)).resolves.toEqual([]);
    await expect(port.listEvents(a.start - HOUR, a.start)).resolves.toEqual([]);
  });

  it('failNext rejeita uma vez só e registra as janelas pedidas', async () => {
    const port = new FakeCalendar([a]);
    port.failNext = new Error('sem rede');
    await expect(port.listEvents(0, t0 * 2)).rejects.toThrow('sem rede');
    await expect(port.listEvents(0, t0 * 2)).resolves.toEqual([a]);
    expect(port.calls).toEqual([
      { from: 0, to: t0 * 2 },
      { from: 0, to: t0 * 2 },
    ]);
  });

  it('setEvents troca os eventos', async () => {
    const port = new FakeCalendar([a]);
    port.setEvents([b]);
    await expect(port.listEvents(0, t0 * 2)).resolves.toEqual([b]);
  });

  it('agenda de demonstração tem um foco valendo agora', async () => {
    const port = demoCalendar(t0);
    const events = await port.listEvents(t0 - 1, t0 + 1);
    expect(events.some((e) => /\[foco\]/i.test(e.title))).toBe(true);
  });
});
