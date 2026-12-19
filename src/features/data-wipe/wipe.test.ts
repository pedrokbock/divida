import {
  computeWipeStatus,
  createDataWipe,
  isConfirmationValid,
  WIPE_STEPS,
  type WipePorts,
  type WipeStep,
} from './wipe';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 11, 17, 12, 0);

function fakePorts(opts: { fail?: WipeStep[]; requestedAt?: number | null } = {}) {
  const calls: string[] = [];
  let requestedAt = opts.requestedAt ?? null;
  const step = (name: WipeStep) => async () => {
    calls.push(name);
    if (opts.fail?.includes(name)) throw new Error(`${name} quebrou`);
    if (name === 'database') requestedAt = null; // o pedido mora no banco
  };
  const ports: WipePorts = {
    stopGuard: step('stopGuard'),
    clearGuardFiles: step('guardFiles'),
    clearNotifications: step('notifications'),
    clearDatabase: step('database'),
    getRequestedAt: async () => requestedAt,
    setRequestedAt: async (at) => {
      requestedAt = at;
    },
  };
  return { ports, calls, requested: () => requestedAt };
}

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('isConfirmationValid', () => {
  it('só aceita APAGAR em maiúsculas', () => {
    expect(isConfirmationValid('APAGAR')).toBe(true);
    expect(isConfirmationValid('  APAGAR ')).toBe(true);
    expect(isConfirmationValid('apagar')).toBe(false);
    expect(isConfirmationValid('APAGA')).toBe(false);
    expect(isConfirmationValid('')).toBe(false);
  });
});

describe('computeWipeStatus', () => {
  it('sem espera: sempre pronto', () => {
    expect(computeWipeStatus(null, T0, 0)).toEqual({ kind: 'ready' });
  });

  it('com espera e sem pedido: ocioso', () => {
    expect(computeWipeStatus(null, T0, DAY)).toEqual({ kind: 'idle', delayMs: DAY });
  });

  it('com espera: aguardando até 24h depois do pedido, pronto a partir daí', () => {
    expect(computeWipeStatus(T0, T0 + DAY - 1, DAY)).toEqual({
      kind: 'waiting',
      requestedAt: T0,
      availableAt: T0 + DAY,
    });
    expect(computeWipeStatus(T0, T0 + DAY, DAY)).toEqual({ kind: 'ready' });
  });

  it('relógio voltado pra antes do pedido não libera', () => {
    expect(computeWipeStatus(T0, T0 - 5 * HOUR, DAY).kind).toBe('waiting');
  });
});

describe('createDataWipe sem espera (loja)', () => {
  it('apaga tudo na ordem: serviço, arquivos, notificações, banco', async () => {
    const f = fakePorts();
    const wipe = createDataWipe(f.ports, 0);
    const result = await wipe.execute('APAGAR', T0);
    expect(result).toEqual({ ok: true, value: { failed: [] } });
    expect(f.calls).toEqual([...WIPE_STEPS]);
  });

  it('palavra errada não apaga nada', async () => {
    const f = fakePorts();
    const result = await createDataWipe(f.ports, 0).execute('apagar', T0);
    expect(result.ok).toBe(false);
    expect(f.calls).toEqual([]);
  });

  it('passo que falha não impede os outros e aparece no relatório', async () => {
    const f = fakePorts({ fail: ['guardFiles', 'notifications'] });
    const result = await createDataWipe(f.ports, 0).execute('APAGAR', T0);
    expect(result).toEqual({ ok: true, value: { failed: ['guardFiles', 'notifications'] } });
    expect(f.calls).toEqual([...WIPE_STEPS]);
  });
});

describe('createDataWipe com espera de 24h (pessoal)', () => {
  it('sem pedido: recusa e não apaga', async () => {
    const f = fakePorts();
    const result = await createDataWipe(f.ports, DAY).execute('APAGAR', T0);
    expect(result.ok).toBe(false);
    expect(f.calls).toEqual([]);
  });

  it('pedido grava o instante; antes de 24h recusa', async () => {
    const f = fakePorts();
    const wipe = createDataWipe(f.ports, DAY);
    expect(await wipe.request(T0)).toEqual({
      kind: 'waiting',
      requestedAt: T0,
      availableAt: T0 + DAY,
    });
    const early = await wipe.execute('APAGAR', T0 + 23 * HOUR);
    expect(early.ok).toBe(false);
    expect(f.calls).toEqual([]);
  });

  it('pedir de novo não reinicia a contagem', async () => {
    const f = fakePorts();
    const wipe = createDataWipe(f.ports, DAY);
    await wipe.request(T0);
    await wipe.request(T0 + 10 * HOUR);
    expect(f.requested()).toBe(T0);
  });

  it('depois de 24h apaga, e o pedido some junto com o banco', async () => {
    const f = fakePorts();
    const wipe = createDataWipe(f.ports, DAY);
    await wipe.request(T0);
    const result = await wipe.execute('APAGAR', T0 + DAY);
    expect(result).toEqual({ ok: true, value: { failed: [] } });
    expect(f.calls).toEqual([...WIPE_STEPS]);
    expect(f.requested()).toBeNull();
  });

  it('banco falhou: o pedido fica pra tentar de novo sem esperar', async () => {
    const f = fakePorts({ fail: ['database'] });
    const wipe = createDataWipe(f.ports, DAY);
    await wipe.request(T0);
    await wipe.execute('APAGAR', T0 + DAY);
    expect(await wipe.status(T0 + DAY)).toEqual({ kind: 'ready' });
  });

  it('cancelar volta ao estado ocioso', async () => {
    const f = fakePorts({ requestedAt: T0 });
    const wipe = createDataWipe(f.ports, DAY);
    await wipe.cancel();
    expect(await wipe.status(T0 + DAY)).toEqual({ kind: 'idle', delayMs: DAY });
  });
});
