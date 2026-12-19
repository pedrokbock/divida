import { CONTRACT_LOCK_MS, type Contract, legacyRules } from '@/core/rules-engine';

const mockHour = 60 * 60 * 1000;
const mockT0 = new Date(2026, 11, 17, 9, 0).getTime();
const mockNow = mockT0 + 6 * mockHour;

const mockRows: { type: string; at: number; meta: string | null }[] = [];
const mockDebts: {
  id: string;
  taskId: string;
  cause: string;
  startedAt: number;
  endedAt: number;
  chargedMs: number;
  createdAt: number;
}[] = [];
const mockInserted: { task: { title: string; dueAt: number }; debt: { id: string } }[] = [];
const mockEmit = jest.fn();

const mockContract: Contract = {
  id: 'c1',
  rules: legacyRules(['tiktok'], []),
  effectiveAt: mockT0 - 24 * mockHour,
  lockedUntil: mockT0 + CONTRACT_LOCK_MS,
  createdAt: mockT0 - 24 * mockHour,
};

jest.mock('@/data/guard-events-repo', () => ({
  listGuardEventsByType: async () => mockRows,
}));
jest.mock('@/data/absence-repo', () => ({
  listAbsenceDebts: async () => mockDebts,
  toAbsenceRecord: (r: { id: string; startedAt: number; endedAt: number }) => ({
    key: r.id,
    from: r.startedAt,
    end: r.endedAt,
  }),
  insertAbsenceDebt: async (
    task: { id: string; title: string; dueAt: number },
    _event: unknown,
    debt: { id: string; cause: string; startedAt: number; endedAt: number; chargedMs: number },
  ) => {
    if (mockDebts.some((d) => d.id === debt.id)) return false;
    mockDebts.push({ ...debt, taskId: task.id, createdAt: mockNow });
    mockInserted.push({ task, debt });
    return true;
  },
}));
jest.mock('@/features/contract', () => ({ loadContracts: async () => [mockContract] }));
jest.mock('@/features/tasks/events', () => ({ emitTasksChanged: () => mockEmit() }));
jest.mock('@/lib/clock', () => ({ now: () => mockNow }));
jest.mock('./native', () => ({ guardNative: { getScreenOnMs: () => null } }));

// eslint-disable-next-line import/first
import { evaluateAbsenceDebts, loadRecentOffIntervals, toGuardSignal } from './health';

beforeEach(() => {
  mockRows.length = 0;
  mockDebts.length = 0;
  mockInserted.length = 0;
  mockEmit.mockClear();
});

const row = (type: string, at: number, meta: Record<string, unknown>) => ({
  type,
  at,
  meta: JSON.stringify(meta),
});

it('toGuardSignal aceita meta ausente ou quebrado', () => {
  expect(toGuardSignal({ type: 'x', at: 1, meta: null }).meta).toBeNull();
  expect(toGuardSignal({ type: 'x', at: 1, meta: '{quebrado' }).meta).toBeNull();
  expect(toGuardSignal({ type: 'x', at: 1, meta: '{"a":1}' }).meta).toEqual({ a: 1 });
});

it('cria uma dívida por intervalo e não repete na segunda avaliação', async () => {
  mockRows.push(
    row('guard_off', mockT0, { cause: 'service_dead', since: mockT0 }),
    row('guard_on', mockT0 + 3 * mockHour, {
      cause: 'service_dead',
      since: mockT0,
      offMs: 3 * mockHour,
    }),
  );
  expect(await evaluateAbsenceDebts()).toBe(1);
  expect(mockInserted[0].task.title).toBe(
    'Explicar ausência do bloqueio (17/12, de 09:00 a 12:00)',
  );
  expect(mockInserted[0].task.dueAt).toBe(mockT0 + 3 * mockHour);
  expect(mockEmit).toHaveBeenCalledTimes(1);

  expect(await evaluateAbsenceDebts()).toBe(0);
  expect(mockInserted).toHaveLength(1);
  expect(mockEmit).toHaveBeenCalledTimes(1);
});

it('intervalo curto ou com tela apagada não vira dívida, mas aparece na lista', async () => {
  mockRows.push(
    row('guard_on', mockT0 + 3 * mockHour, {
      cause: 'service_dead',
      since: mockT0,
      offMs: 3 * mockHour,
      screenOnMs: mockHour / 2,
    }),
  );
  expect(await evaluateAbsenceDebts()).toBe(0);
  const recent = await loadRecentOffIntervals(mockNow);
  expect(recent).toHaveLength(1);
  expect(recent[0]).toMatchObject({ charged: false, verdict: { status: 'below' } });
});
