import type { Change } from './protocol';
import { NoopSync, type SyncPort } from './sync-port';

const port: SyncPort = new NoopSync();

const change = (id: string): Change => ({
  kind: 'guard_event',
  id,
  op: 'insert',
  seq: 1,
  at: { wall: 1, elapsed: null, bootId: null },
  data: { type: 'service_started' },
});

describe('NoopSync', () => {
  it('mantém os três métodos da v1', async () => {
    const before = Date.now();
    expect(await port.getTrustedTime()).toBeGreaterThanOrEqual(before);
    await expect(port.sendEvents([{ type: 'x', at: 1 }])).resolves.toBeUndefined();
    await expect(port.heartbeat()).resolves.toEqual({ serverTime: null, pullSuggested: false });
  });

  it('hora confiável é a do aparelho', async () => {
    const t = await port.trustedTime();
    expect(t.source).toBe('device');
    expect(t.uncertaintyMs).toBeNull();
  });

  it('push aceita tudo pela chave kind:id, pra o outbox não crescer', async () => {
    expect(await port.push([change('a'), change('b')])).toEqual({
      accepted: ['guard_event:a', 'guard_event:b'],
      rejected: [],
      serverTime: null,
    });
  });

  it('pull não traz nada e devolve o mesmo cursor', async () => {
    expect(await port.pull('c1')).toEqual({
      changes: [],
      cursor: 'c1',
      hasMore: false,
      serverTime: null,
    });
  });
});
