import { insertGuardEvents } from '@/data/guard-events-repo';
import { syncPort } from '@/sync';

import { syncNativeGuardEvents } from './events-sync';
import { guardNative } from './native';

jest.mock('./native', () => ({ guardNative: { drainGuardEvents: jest.fn() } }));
jest.mock('@/data/guard-events-repo', () => ({ insertGuardEvents: jest.fn() }));
jest.mock('@/lib/id', () => {
  let n = 0;
  return { newId: () => `g${++n}` };
});

const drain = jest.mocked(guardNative.drainGuardEvents);
const insert = jest.mocked(insertGuardEvents);

beforeEach(() => jest.clearAllMocks());

it('copia os eventos drenados pro banco e pra porta de sincronização', async () => {
  const send = jest.spyOn(syncPort, 'sendEvents');
  drain.mockReturnValue([
    { type: 'service_started', at: 10 },
    { type: 'blocked_app', at: 20, meta: '{"package":"com.kwai.video"}' },
  ]);
  await syncNativeGuardEvents();
  expect(insert).toHaveBeenCalledWith([
    { id: 'g1', type: 'service_started', at: 10, meta: null },
    { id: 'g2', type: 'blocked_app', at: 20, meta: '{"package":"com.kwai.video"}' },
  ]);
  expect(send).toHaveBeenCalledWith([
    { type: 'service_started', at: 10, meta: undefined },
    { type: 'blocked_app', at: 20, meta: { package: 'com.kwai.video' } },
  ]);
});

it('sem eventos não grava', async () => {
  drain.mockReturnValue([]);
  await syncNativeGuardEvents();
  expect(insert).not.toHaveBeenCalled();
});

it('falha no banco não rejeita', async () => {
  drain.mockReturnValue([{ type: 'time_changed', at: 1 }]);
  insert.mockRejectedValueOnce(new Error('falhou'));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await expect(syncNativeGuardEvents()).resolves.toBeUndefined();
});
