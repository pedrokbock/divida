// Casos de uso das rotinas com settings em memória e createTask simulado.
import { getSetting, setSetting } from '@/data/settings-repo';
import { createTask } from '@/features/tasks';

import { ROUTINES_CREATED_KEY, ROUTINES_KEY } from './mapping';
import { deleteRoutine, loadRoutines, materializeRoutines, saveRoutine } from './use-cases';

// Domingo, 20/12/2026, 9h de Brasília.
const MOCK_NOW = Date.UTC(2026, 11, 20, 12, 0);

const mockStore = new Map<string, string>();
jest.mock('@/data/settings-repo', () => ({
  getSetting: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setSetting: jest.fn(async (k: string, v: string) => {
    mockStore.set(k, v);
  }),
}));
jest.mock('@/features/tasks', () => ({ createTask: jest.fn() }));
jest.mock('@/lib/clock', () => ({ now: () => MOCK_NOW, utcOffset: () => -180 }));
let mockSeq = 0;
jest.mock('@/lib/id', () => ({ newId: () => `id-${++mockSeq}` }));

const create = jest.mocked(createTask);

beforeEach(() => {
  mockStore.clear();
  mockSeq = 0;
  create.mockReset();
  create.mockResolvedValue({ ok: true, value: {} as never });
  jest.mocked(getSetting).mockClear();
  jest.mocked(setSetting).mockClear();
});

const draft = {
  title: 'Estudar',
  kind: 'end_of_day' as const,
  time: null,
  days: [0, 1, 2, 3, 4, 5, 6] as (0 | 1 | 2 | 3 | 4 | 5 | 6)[],
  active: true,
};

describe('saveRoutine', () => {
  it('grava e já cria as tarefas de hoje e amanhã', async () => {
    const result = await saveRoutine(draft);
    expect(result.ok).toBe(true);
    expect(await loadRoutines()).toHaveLength(1);
    expect(create).toHaveBeenCalledTimes(2);
    expect(JSON.parse(mockStore.get(ROUTINES_CREATED_KEY)!)).toEqual({
      'id-1': ['2026-12-20', '2026-12-21'],
    });
  });

  it('recusa rotina sem dia', async () => {
    const result = await saveRoutine({ ...draft, days: [] });
    expect(result).toEqual({ ok: false, error: 'Escolha pelo menos um dia da semana.' });
    expect(mockStore.has(ROUTINES_KEY)).toBe(false);
  });

  it('editar mantém id e data de criação', async () => {
    const first = await saveRoutine(draft);
    if (!first.ok) throw new Error('falhou');
    const second = await saveRoutine({ ...draft, id: first.value.id, title: 'Ler' });
    expect(second).toEqual({ ok: true, value: { ...first.value, title: 'Ler' } });
    expect(await loadRoutines()).toHaveLength(1);
  });
});

describe('materializeRoutines', () => {
  it('não cria de novo o que já criou', async () => {
    await saveRoutine(draft);
    create.mockClear();
    expect(await materializeRoutines()).toBe(0);
    expect(create).not.toHaveBeenCalled();
  });

  it('chamadas ao mesmo tempo dividem a execução', async () => {
    mockStore.set(ROUTINES_KEY, JSON.stringify([{ ...draft, id: 'r1', createdAt: 1 }]));
    const [a, b] = await Promise.all([materializeRoutines(), materializeRoutines()]);
    expect(a).toBe(2);
    expect(b).toBe(2);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('tarefa recusada não entra no registro (tenta de novo depois)', async () => {
    mockStore.set(ROUTINES_KEY, JSON.stringify([{ ...draft, id: 'r1', createdAt: 1 }]));
    create.mockResolvedValueOnce({ ok: false, error: 'x' });
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await materializeRoutines()).toBe(1);
    expect(JSON.parse(mockStore.get(ROUTINES_CREATED_KEY)!)).toEqual({ r1: ['2026-12-21'] });
  });
});

describe('deleteRoutine', () => {
  it('tira da lista', async () => {
    const saved = await saveRoutine(draft);
    if (!saved.ok) throw new Error('falhou');
    await deleteRoutine(saved.value.id);
    expect(await loadRoutines()).toEqual([]);
  });
});
