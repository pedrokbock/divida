import type { Task } from '@/core/rules-engine';

import { FakeCalendar } from './calendar-port';
import {
  DONE_EVENT_KEEP_MS,
  DONE_PREFIX,
  desiredEvents,
  parseEventMap,
  reconcileEvents,
  TASK_EVENT_DURATION_MS,
  type EventMap,
} from './write-sync';

const HOUR = 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 20, 12, 0);

const task = (id: string, over: Partial<Task> = {}): Task => ({
  id,
  title: `Tarefa ${id}`,
  kind: 'timed',
  dueAt: now + 5 * HOUR,
  plannedAt: null,
  status: 'open',
  doneAt: null,
  archivedAt: null,
  archiveReason: null,
  reschedules: 0,
  createdAt: now - HOUR,
  projectId: 'inbox',
  sectionId: null,
  parentId: null,
  priority: 4,
  recurrenceId: null,
  sortOrder: 0,
  description: null,
  durationMin: null,
  reminderOffsetMin: null,
  ...over,
});

describe('desiredEvents', () => {
  it('só tarefa pai, com prazo, aberta; o evento termina no prazo', () => {
    const wanted = desiredEvents(
      [
        task('a'),
        task('sem-data', { dueAt: null }),
        task('sub', { parentId: 'a' }),
        task('arq', { status: 'archived', archivedAt: now }),
      ],
      now,
    );
    expect([...wanted.keys()]).toEqual(['a']);
    const a = wanted.get('a')!;
    expect(a.end).toBe(now + 5 * HOUR);
    expect(a.end - a.start).toBe(TASK_EVENT_DURATION_MS);
    expect(a.title).toBe('Tarefa a');
  });

  it('concluída vira "✓ título" por um tempo e depois some', () => {
    const recent = task('r', { status: 'done', doneAt: now - HOUR });
    const old = task('o', { status: 'done', doneAt: now - DONE_EVENT_KEEP_MS - 1 });
    const wanted = desiredEvents([recent, old], now);
    expect(wanted.get('r')?.title).toBe(`${DONE_PREFIX}Tarefa r`);
    expect(wanted.has('o')).toBe(false);
  });
});

describe('reconcileEvents', () => {
  it('cria, grava o mapa e não refaz o que já está certo (idempotência)', async () => {
    const port = new FakeCalendar();
    const saved: EventMap[] = [];
    const tasks = [task('a'), task('b', { dueAt: null })];

    const first = await reconcileEvents(port, tasks, {}, now, async (m) => void saved.push(m));
    expect(first).toMatchObject({ created: 1, updated: 0, deleted: 0, failed: 0 });
    expect(port.written.size).toBe(1);
    expect(Object.keys(first.map)).toEqual(['a']);
    expect(saved.length).toBe(1);

    const log = port.writeLog.length;
    const second = await reconcileEvents(port, tasks, first.map, now);
    expect(second).toMatchObject({ created: 0, updated: 0, deleted: 0, failed: 0 });
    expect(port.writeLog.length).toBe(log);
  });

  it('reagendar ou renomear atualiza o mesmo evento', async () => {
    const port = new FakeCalendar();
    const { map } = await reconcileEvents(port, [task('a')], {}, now);
    const id = map.a.eventId;

    const r = await reconcileEvents(
      port,
      [task('a', { title: 'Novo', dueAt: now + 9 * HOUR })],
      map,
      now,
    );
    expect(r).toMatchObject({ created: 0, updated: 1 });
    expect(r.map.a.eventId).toBe(id);
    expect(port.written.get(id)).toMatchObject({ title: 'Novo', end: now + 9 * HOUR });
  });

  it('concluir põe o "✓"; arquivar, apagar ou tirar a data apagam o evento', async () => {
    const port = new FakeCalendar();
    let { map } = await reconcileEvents(
      port,
      [task('a'), task('b'), task('c'), task('d')],
      {},
      now,
    );
    expect(port.written.size).toBe(4);

    const r = await reconcileEvents(
      port,
      [
        task('a', { status: 'done', doneAt: now }),
        task('b', { status: 'archived', archivedAt: now }),
        // c foi apagada (não vem na lista)
        task('d', { dueAt: null }),
      ],
      map,
      now,
    );
    map = r.map;
    expect(r).toMatchObject({ updated: 1, deleted: 3 });
    expect(Object.keys(map)).toEqual(['a']);
    expect([...port.written.values()].map((e) => e.title)).toEqual([`${DONE_PREFIX}Tarefa a`]);
  });

  it('evento que sumiu do calendário é recriado', async () => {
    const port = new FakeCalendar();
    const { map } = await reconcileEvents(port, [task('a')], {}, now);
    port.written.clear(); // calendário apagado no Google Agenda

    const r = await reconcileEvents(port, [task('a', { title: 'Mudou' })], map, now);
    expect(r).toMatchObject({ created: 1, updated: 0 });
    expect(port.written.size).toBe(1);
  });

  it('falha de permissão não rejeita e deixa o mapa pra tentar de novo', async () => {
    const port = new FakeCalendar();
    port.failWriteNext = new Error('sem permissão');
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const r = await reconcileEvents(port, [task('a'), task('b')], {}, now);
    expect(r.failed).toBe(1);
    expect(r.created).toBe(1);
    expect(Object.keys(r.map)).toEqual(['b']);

    const retry = await reconcileEvents(port, [task('a'), task('b')], r.map, now);
    expect(retry).toMatchObject({ created: 1, failed: 0 });
    expect(Object.keys(retry.map).sort()).toEqual(['a', 'b']);
    warn.mockRestore();
  });

  it('falha ao apagar mantém a entrada no mapa', async () => {
    const port = new FakeCalendar();
    const { map } = await reconcileEvents(port, [task('a')], {}, now);
    port.failWriteNext = new Error('sem permissão');
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const r = await reconcileEvents(port, [], map, now);
    expect(r).toMatchObject({ deleted: 0, failed: 1 });
    expect(Object.keys(r.map)).toEqual(['a']);
    warn.mockRestore();
  });
});

describe('parseEventMap', () => {
  it('texto ausente ou estragado vira mapa vazio; entradas ruins caem', () => {
    expect(parseEventMap(null)).toEqual({});
    expect(parseEventMap('{{')).toEqual({});
    expect(parseEventMap('[1]')).toEqual({});
    expect(
      parseEventMap(JSON.stringify({ a: { eventId: 'e', sig: 's' }, b: { eventId: 1 } })),
    ).toEqual({ a: { eventId: 'e', sig: 's' } });
  });
});
