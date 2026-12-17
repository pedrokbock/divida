import {
  planContractChange,
  type Contract,
  type ContractChange,
  type Result,
} from '@/core/rules-engine';
import { refreshGuardSnapshot } from '@/features/tasks';
import { now } from '@/lib/clock';

import { contractToRow, type ContractRow } from './mapping';
import { applyContractChange, loadContracts, previewContractChange } from './use-cases';

// jest.mock abaixo é içado pro topo pelo babel-jest, antes desses imports.

// ---------- Mocks ----------

// Banco falso: select().from() devolve as linhas; a transação registra o que fez.
const mockDb = {
  rows: [] as ContractRow[],
  deletes: [] as unknown[],
  inserts: [] as ContractRow[],
  failInsert: false,
};

jest.mock('@/data/db', () => {
  const tx = {
    delete: () => ({
      where: (cond: unknown) => {
        mockDb.deletes.push(cond);
        return Promise.resolve();
      },
    }),
    insert: () => ({
      values: (row: ContractRow) => {
        if (mockDb.failInsert) return Promise.reject(new Error('disco cheio'));
        mockDb.inserts.push(row);
        return Promise.resolve();
      },
    }),
  };
  return {
    db: {
      select: () => ({ from: () => Promise.resolve(mockDb.rows) }),
      transaction: (cb: (t: typeof tx) => Promise<void>) => cb(tx),
    },
  };
});

jest.mock('@/core/rules-engine', () => ({
  ...jest.requireActual('@/core/rules-engine'),
  planContractChange: jest.fn(),
}));

jest.mock('@/features/tasks', () => ({ refreshGuardSnapshot: jest.fn() }));
jest.mock('@/lib/clock', () => ({ now: jest.fn() }));
jest.mock('@/lib/id', () => ({ newId: () => 'novo-id' }));

const plan = planContractChange as jest.MockedFunction<typeof planContractChange>;
const refresh = refreshGuardSnapshot as jest.MockedFunction<typeof refreshGuardSnapshot>;
const clock = now as jest.MockedFunction<typeof now>;

const NOW = 1_000_000;
const DAY = 24 * 60 * 60 * 1000;

const contract = (patch: Partial<Contract>): Contract => ({
  id: 'c',
  apps: ['tiktok', 'kwai'],
  content: ['instagram_reels', 'youtube_shorts'],
  effectiveAt: NOW - DAY,
  lockedUntil: NOW + 20 * DAY,
  createdAt: NOW - DAY,
  ...patch,
});

const ok = (c: Contract): Result<Contract> => ({ ok: true, value: c });

beforeEach(() => {
  mockDb.rows = [];
  mockDb.deletes = [];
  mockDb.inserts = [];
  mockDb.failInsert = false;
  plan.mockReset();
  refresh.mockReset().mockResolvedValue(undefined);
  clock.mockReturnValue(NOW);
});

describe('loadContracts', () => {
  it('devolve os contratos válidos em ordem e ignora a linha corrompida', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockDb.rows = [
      contractToRow(contract({ id: 'b', createdAt: 20 })),
      { ...contractToRow(contract({ id: 'ruim' })), contentJson: 'lixo' },
      contractToRow(contract({ id: 'a', createdAt: 10 })),
    ];
    const list = await loadContracts();
    expect(list.map((c) => c.id)).toEqual(['a', 'b']);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('previewContractChange', () => {
  it('chama a regra só com o histórico que já vale e não grava nada', async () => {
    const vigente = contract({ id: 'vigente' });
    const agendado = contract({ id: 'agendado', effectiveAt: NOW + DAY, createdAt: NOW - 10 });
    mockDb.rows = [contractToRow(vigente), contractToRow(agendado)];
    const planned = contract({ id: 'preview', apps: ['tiktok'], effectiveAt: NOW + DAY });
    plan.mockReturnValue(ok(planned));

    const change: ContractChange = { apps: ['tiktok'], content: [] };
    const res = await previewContractChange(change);

    expect(res).toEqual(ok(planned));
    expect(plan).toHaveBeenCalledWith([vigente], { apps: ['tiktok'], content: [] }, 'preview', NOW);
    expect(mockDb.inserts).toHaveLength(0);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('normaliza os alvos antes de pedir a decisão', async () => {
    plan.mockReturnValue(ok(contract({})));
    await previewContractChange({ apps: ['kwai', 'tiktok', 'kwai'], content: [] });
    expect(plan.mock.calls[0][1]).toEqual({ apps: ['tiktok', 'kwai'], content: [] });
  });

  it('recusa assinar contrato sem nenhum alvo', async () => {
    const res = await previewContractChange({ apps: [], content: [] });
    expect(res.ok).toBe(false);
    expect(plan).not.toHaveBeenCalled();
  });
});

describe('applyContractChange', () => {
  it('grava o contrato devolvido pela regra, troca o agendado e recompila o snapshot', async () => {
    const planned = contract({ id: 'novo-id', effectiveAt: NOW, lockedUntil: NOW + 21 * DAY });
    plan.mockReturnValue(ok(planned));

    const res = await applyContractChange({ apps: ['tiktok', 'kwai'], content: [] });

    expect(res).toEqual(ok(planned));
    expect(plan.mock.calls[0][2]).toBe('novo-id');
    expect(mockDb.deletes).toHaveLength(1);
    expect(mockDb.inserts).toEqual([contractToRow(planned)]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('quando a regra recusa, não grava nem recompila', async () => {
    plan.mockReturnValue({ ok: false, error: 'Não pode.' });
    const res = await applyContractChange({ apps: ['tiktok'], content: [] });
    expect(res).toEqual({ ok: false, error: 'Não pode.' });
    expect(mockDb.inserts).toHaveLength(0);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('falha ao gravar vira erro amigável e não recompila', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    plan.mockReturnValue(ok(contract({ id: 'novo-id' })));
    mockDb.failInsert = true;
    const res = await applyContractChange({ apps: ['tiktok'], content: [] });
    expect(res.ok).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('falha ao recompilar o snapshot não desfaz a mudança gravada', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const planned = contract({ id: 'novo-id' });
    plan.mockReturnValue(ok(planned));
    refresh.mockRejectedValue(new Error('sem disco'));
    const res = await applyContractChange({ apps: ['tiktok'], content: [] });
    expect(res).toEqual(ok(planned));
    expect(mockDb.inserts).toHaveLength(1);
    warn.mockRestore();
  });

  it('pedidos seguidos rodam em fila, um depois do outro', async () => {
    const order: string[] = [];
    plan.mockImplementation((_h, change) => {
      order.push(`plan:${change.apps.join()}`);
      return ok(contract({ apps: change.apps }));
    });
    refresh.mockImplementation(async () => {
      order.push('refresh');
    });
    await Promise.all([
      applyContractChange({ apps: ['tiktok'], content: [] }),
      applyContractChange({ apps: ['kwai'], content: [] }),
    ]);
    expect(order).toEqual(['plan:tiktok', 'refresh', 'plan:kwai', 'refresh']);
  });
});
