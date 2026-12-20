// Orquestração dos casos de uso: as regras do rules-engine, o repositório, o
// relógio e o aviso de mudança entram como mocks.
import * as rules from '@/core/rules-engine';
import type { Task } from '@/core/rules-engine';
import * as repo from '@/data/tasks-repo';

import { emitTasksChanged } from './events';
import {
  archiveTask,
  completeTask,
  createTask,
  deleteTask,
  editTask,
  listOpenTasks,
  previewDueAt,
  repeatTaskTomorrow,
  rescheduleTask,
} from './use-cases';

jest.mock('@/core/rules-engine', () => ({
  ...jest.requireActual('@/core/rules-engine'),
  computeDueAt: jest.fn(),
  dueAtFor: jest.fn(),
  canEdit: jest.fn(),
  canDelete: jest.fn(),
  completeTask: jest.fn(),
  archiveOverdue: jest.fn(),
  rescheduleTask: jest.fn(),
}));
jest.mock('@/data/tasks-repo', () => ({
  findTask: jest.fn(),
  findOpenTasks: jest.fn(),
  insertTaskWithEvent: jest.fn(),
  updateTaskWithEvent: jest.fn(),
  deleteTaskWithEvents: jest.fn(),
}));
jest.mock('@/lib/clock', () => ({ now: () => 1_000_000, utcOffset: () => -180 }));
jest.mock('@/lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
jest.mock('./events', () => ({ emitTasksChanged: jest.fn() }));

const r = jest.mocked(rules);
const db = jest.mocked(repo);
const emit = jest.mocked(emitTasksChanged);

const NOW = 1_000_000;

function task(over: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Mandar o relatório',
    kind: 'end_of_day',
    dueAt: 5_000_000,
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: 900_000,
    ...over,
  };
}

const ok = <T>(value: T) => ({ ok: true as const, value });
const no = (error: string) => ({ ok: false as const, error });

beforeEach(() => {
  jest.clearAllMocks();
  db.findTask.mockResolvedValue(task());
  emit.mockResolvedValue();
});

describe('previewDueAt', () => {
  it('pergunta ao rules-engine com o relógio e o fuso', () => {
    r.dueAtFor.mockReturnValue(ok(42));
    expect(previewDueAt({ kind: 'end_of_day' })).toEqual(ok(42));
    expect(r.dueAtFor).toHaveBeenCalledWith({ kind: 'end_of_day' }, NOW, -180);
    expect(r.computeDueAt).not.toHaveBeenCalled();
  });

  it('erro inesperado vira mensagem, não exceção', () => {
    r.dueAtFor.mockImplementation(() => {
      throw new Error('boom');
    });
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(previewDueAt({ kind: 'end_of_day' }).ok).toBe(false);
  });
});

describe('createTask', () => {
  it('grava a tarefa aberta com o evento created e avisa a mudança', async () => {
    r.computeDueAt.mockReturnValue(ok(5_000_000));
    const res = await createTask({ title: '  Mandar o relatório ', kind: 'end_of_day' });
    expect(res.ok).toBe(true);
    const saved = db.insertTaskWithEvent.mock.calls[0];
    expect(saved[0]).toMatchObject({
      title: 'Mandar o relatório',
      kind: 'end_of_day',
      dueAt: 5_000_000,
      status: 'open',
      reschedules: 0,
      createdAt: NOW,
      doneAt: null,
    });
    expect(saved[1]).toMatchObject({
      type: 'created',
      at: NOW,
      meta: { kind: 'end_of_day', dueAt: 5_000_000 },
    });
    expect(emit).toHaveBeenCalledTimes(1);
  });

  it('recusa título vazio sem gravar', async () => {
    const res = await createTask({ title: '   ', kind: 'end_of_day' });
    expect(res.ok).toBe(false);
    expect(db.insertTaskWithEvent).not.toHaveBeenCalled();
  });

  it('repassa a recusa do rules-engine', async () => {
    r.computeDueAt.mockReturnValue(no('Prazo cedo demais.'));
    const res = await createTask({ title: 'x', kind: 'timed', dueAt: NOW });
    expect(res).toEqual(no('Prazo cedo demais.'));
    expect(db.insertTaskWithEvent).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('falha do banco vira mensagem', async () => {
    r.computeDueAt.mockReturnValue(ok(5_000_000));
    db.insertTaskWithEvent.mockRejectedValueOnce(new Error('disco cheio'));
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await createTask({ title: 'x', kind: 'end_of_day' });
    expect(res.ok).toBe(false);
    expect(emit).not.toHaveBeenCalled();
  });
});

describe('editTask', () => {
  beforeEach(() => r.canEdit.mockReturnValue(ok(undefined)));

  it('só título: mantém o prazo e não recalcula', async () => {
    const res = await editTask('t1', { title: 'Novo título' });
    expect(res).toEqual(ok(task({ title: 'Novo título' })));
    expect(r.computeDueAt).not.toHaveBeenCalled();
    expect(db.updateTaskWithEvent.mock.calls[0][1]).toMatchObject({
      type: 'edited',
      meta: {
        before: { title: 'Mandar o relatório' },
        after: { title: 'Novo título', dueAt: 5_000_000 },
      },
    });
    expect(emit).toHaveBeenCalled();
  });

  it('trocar o tipo pra com horário recalcula com o horário informado', async () => {
    r.computeDueAt.mockReturnValue(ok(9_000_000));
    const res = await editTask('t1', { kind: 'timed', dueAt: 8_999_999 });
    expect(r.computeDueAt).toHaveBeenCalledWith(
      { title: 'Mandar o relatório', kind: 'timed', dueAt: 8_999_999 },
      NOW,
      -180,
    );
    expect(res).toEqual(ok(task({ kind: 'timed', dueAt: 9_000_000 })));
  });

  it('trocar pra com horário sem horário é recusado', async () => {
    const res = await editTask('t1', { kind: 'timed' });
    expect(res.ok).toBe(false);
    expect(db.updateTaskWithEvent).not.toHaveBeenCalled();
  });

  it('trocar pra fim do dia recalcula o vencimento', async () => {
    db.findTask.mockResolvedValue(task({ kind: 'timed', dueAt: 7_000_000 }));
    r.computeDueAt.mockReturnValue(ok(6_000_000));
    const res = await editTask('t1', { kind: 'end_of_day' });
    expect(r.computeDueAt).toHaveBeenCalledWith(
      { title: 'Mandar o relatório', kind: 'end_of_day' },
      NOW,
      -180,
    );
    expect(res).toEqual(ok(task({ kind: 'end_of_day', dueAt: 6_000_000 })));
  });

  it('fora do rascunho: recusa do canEdit, sem gravar', async () => {
    r.canEdit.mockReturnValue(no('Tarefa travada.'));
    expect(await editTask('t1', { title: 'x' })).toEqual(no('Tarefa travada.'));
    expect(db.updateTaskWithEvent).not.toHaveBeenCalled();
  });

  it('sem mudança real não grava evento', async () => {
    const res = await editTask('t1', { title: 'Mandar o relatório' });
    expect(res.ok).toBe(true);
    expect(db.updateTaskWithEvent).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('tarefa inexistente', async () => {
    db.findTask.mockResolvedValue(null);
    expect((await editTask('zz', { title: 'x' })).ok).toBe(false);
  });
});

describe('deleteTask', () => {
  it('rascunho: apaga e avisa', async () => {
    r.canDelete.mockReturnValue(ok(undefined));
    expect(await deleteTask('t1')).toEqual(ok(undefined));
    expect(db.deleteTaskWithEvents).toHaveBeenCalledWith('t1');
    expect(emit).toHaveBeenCalled();
  });

  it('travada: recusa', async () => {
    r.canDelete.mockReturnValue(no('Tarefa travada não se apaga.'));
    expect(await deleteTask('t1')).toEqual(no('Tarefa travada não se apaga.'));
    expect(db.deleteTaskWithEvents).not.toHaveBeenCalled();
  });
});

describe('completeTask', () => {
  it('grava a tarefa concluída com o evento done', async () => {
    const done = task({ status: 'done', doneAt: NOW });
    r.completeTask.mockReturnValue(ok(done));
    expect(await completeTask('t1')).toEqual(ok(done));
    expect(r.completeTask).toHaveBeenCalledWith(task(), NOW);
    expect(db.updateTaskWithEvent).toHaveBeenCalledWith(
      done,
      expect.objectContaining({ type: 'done', at: NOW, meta: { dueAt: 5_000_000, late: false } }),
    );
    expect(emit).toHaveBeenCalled();
  });

  it('concluída atrasada marca late', async () => {
    db.findTask.mockResolvedValue(task({ dueAt: 10 }));
    r.completeTask.mockReturnValue(ok(task({ dueAt: 10, status: 'done', doneAt: NOW })));
    await completeTask('t1');
    expect(db.updateTaskWithEvent.mock.calls[0][1].meta).toEqual({ dueAt: 10, late: true });
  });
});

describe('archiveTask', () => {
  it('grava a arquivada com a justificativa no evento', async () => {
    const reason = 'x'.repeat(60);
    const archived = task({ status: 'archived', archivedAt: NOW, archiveReason: reason });
    r.archiveOverdue.mockReturnValue(ok(archived));
    expect(await archiveTask('t1', reason)).toEqual(ok(archived));
    expect(r.archiveOverdue).toHaveBeenCalledWith(task(), reason, NOW);
    expect(db.updateTaskWithEvent.mock.calls[0][1]).toMatchObject({
      type: 'archived',
      meta: { dueAt: 5_000_000, reason },
    });
  });

  it('justificativa curta: recusa', async () => {
    r.archiveOverdue.mockReturnValue(no('Justificativa curta.'));
    expect((await archiveTask('t1', 'curta')).ok).toBe(false);
    expect(db.updateTaskWithEvent).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });
});

describe('rescheduleTask', () => {
  it('grava prazo antigo e novo no evento', async () => {
    const moved = task({ dueAt: 6_000_000, reschedules: 1 });
    r.rescheduleTask.mockReturnValue(ok(moved));
    expect(await rescheduleTask('t1', 6_000_000)).toEqual(ok(moved));
    expect(r.rescheduleTask).toHaveBeenCalledWith(task(), 6_000_000, NOW);
    expect(db.updateTaskWithEvent.mock.calls[0][1]).toMatchObject({
      type: 'rescheduled',
      meta: { from: 5_000_000, to: 6_000_000 },
    });
    expect(emit).toHaveBeenCalled();
  });
});

describe('repeatTaskTomorrow', () => {
  it('cria tarefa nova com o pedido do rules-engine e não mexe na original', async () => {
    db.findTask.mockResolvedValue(task({ status: 'done', doneAt: NOW }));
    r.computeDueAt.mockReturnValue(ok(9_000_000));
    const res = await repeatTaskTomorrow('t1');
    expect(res.ok).toBe(true);
    // Fim do dia vira "com horário" amanhã (repeatTomorrowInput real, sem mock).
    expect(r.computeDueAt.mock.calls[0][0]).toMatchObject({
      title: 'Mandar o relatório',
      kind: 'timed',
    });
    expect(db.insertTaskWithEvent).toHaveBeenCalledTimes(1);
    expect(db.updateTaskWithEvent).not.toHaveBeenCalled();
  });

  it('tarefa que não existe', async () => {
    db.findTask.mockResolvedValue(null);
    expect((await repeatTaskTomorrow('x')).ok).toBe(false);
  });
});

describe('listOpenTasks', () => {
  it('lê do repositório', async () => {
    db.findOpenTasks.mockResolvedValue([task()]);
    expect(await listOpenTasks()).toEqual([task()]);
  });
});
