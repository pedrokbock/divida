// Casos de uso com o rules-engine de verdade: só o banco (repositórios em memória),
// o relógio, o gerador de ids e o aviso de mudança são trocados.
import { TASK_DEFAULTS, UNDO_WINDOW_MS, type Task } from '@/core/rules-engine';

import { emitTasksChanged } from './events';
import {
  archiveTask,
  completeTask,
  createSubtask,
  createTask,
  deleteTask,
  editTask,
  moveTask,
  previewDueAt,
  rescheduleTask,
  setTaskDate,
  setTaskDetails,
  setTaskLabels,
  setTaskParent,
  setTaskPriority,
  uncompleteTask,
} from './use-cases';

interface FakeDb {
  tasks: Map<string, Task>;
  events: { taskId: string; type: string; at: number; meta?: Record<string, unknown> }[];
  labels: Map<string, string[]>;
  projects: Set<string>;
  sections: Map<string, string>;
  labelIds: Set<string>;
}

jest.mock('@/data/tasks-repo', () => {
  const db: FakeDb = {
    tasks: new Map(),
    events: [],
    labels: new Map(),
    projects: new Set(),
    sections: new Map(),
    labelIds: new Set(),
  };
  const save = (
    task: Task,
    event?: { type: string; at: number; meta?: Record<string, unknown> },
  ) => {
    db.tasks.set(task.id, task);
    if (event) db.events.push({ taskId: task.id, ...event });
  };
  return {
    __db: db,
    findTask: async (id: string) => db.tasks.get(id) ?? null,
    findOpenTasks: async () => [...db.tasks.values()].filter((t) => t.status === 'open'),
    findAllTasks: async () => [...db.tasks.values()],
    findTaskLabelIds: async (id: string) => db.labels.get(id) ?? [],
    insertTaskWithEvent: async (task: Task, event: never, labelIds: string[] = []) => {
      save(task, event);
      db.labels.set(task.id, labelIds);
    },
    updateTaskWithEvent: async (task: Task, event: never) => save(task, event),
    updateTask: async (task: Task) => save(task),
    updateTasks: async (list: Task[]) => list.forEach((t) => save(t)),
    updateTasksWithEvents: async (items: { task: Task; event: never }[]) =>
      items.forEach((i) => save(i.task, i.event)),
    replaceTaskLabels: async (id: string, ids: string[]) => void db.labels.set(id, ids),
    deleteTaskWithEvents: async (id: string) => void db.tasks.delete(id),
  };
});
jest.mock('@/data/organization-repo', () => {
  // Mesmo estado da fake de tarefas, alcançado pelo mock acima.
  const { __db: db } = jest.requireMock('@/data/tasks-repo') as { __db: FakeDb };
  return {
    ensureInbox: async () => void db.projects.add('inbox'),
    findProject: async (id: string) => (db.projects.has(id) ? { id } : null),
    findSection: async (id: string) =>
      db.sections.has(id) ? { id, projectId: db.sections.get(id) } : null,
    findLabels: async () => [...db.labelIds].map((id) => ({ id })),
  };
});
jest.mock('@/lib/clock', () => ({ now: () => mockNow.value, utcOffset: () => -180 }));
jest.mock('@/lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
jest.mock('./events', () => ({ emitTasksChanged: jest.fn() }));

const mockNow = { value: 0 };
const fakeDb = (jest.requireMock('@/data/tasks-repo') as { __db: FakeDb }).__db;
const emit = jest.mocked(emitTasksChanged);

const MIN = 60_000;
const HOUR = 60 * MIN;
// 17/12/2026 10h em Brasília.
const NOW = Date.UTC(2026, 11, 17, 13, 0);

function put(over: Partial<Task> = {}): Task {
  const task: Task = {
    ...TASK_DEFAULTS,
    id: 't1',
    title: 'Mandar o relatório',
    kind: 'timed',
    dueAt: NOW + 5 * HOUR,
    plannedAt: NOW + 5 * HOUR,
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: NOW - 2 * HOUR,
    ...over,
  };
  fakeDb.tasks.set(task.id, task);
  return task;
}

const eventTypes = () => fakeDb.events.map((e) => e.type);

beforeEach(() => {
  jest.clearAllMocks();
  mockNow.value = NOW;
  fakeDb.tasks.clear();
  fakeDb.events.length = 0;
  fakeDb.labels.clear();
  fakeDb.projects = new Set(['inbox', 'p1']);
  fakeDb.sections = new Map([['s1', 'p1']]);
  fakeDb.labelIds = new Set(['l1', 'l2']);
  emit.mockResolvedValue();
});

describe('previewDueAt', () => {
  it('calcula com o relógio e o fuso', () => {
    const r = previewDueAt({ kind: 'end_of_day' });
    expect(r).toEqual({ ok: true, value: Date.UTC(2026, 11, 18, 2, 59, 59, 999) });
  });
});

describe('createTask', () => {
  it('fim do dia: prazo e data planejada iguais, Entrada, P4, evento created', async () => {
    const res = await createTask({ title: '  Relatório ', kind: 'end_of_day' });
    expect(res.ok).toBe(true);
    const task = [...fakeDb.tasks.values()][0];
    expect(task).toMatchObject({
      title: 'Relatório',
      dueAt: Date.UTC(2026, 11, 18, 2, 59, 59, 999),
      projectId: 'inbox',
      sectionId: null,
      parentId: null,
      priority: 4,
      status: 'open',
    });
    // Só data: a data vale como prazo (ADR 0014).
    expect(task.plannedAt).toBe(task.dueAt);
    expect(eventTypes()).toEqual(['created']);
    expect(emit).toHaveBeenCalledTimes(1);
  });

  it('sem data: nasce sem prazo e sem data planejada, e não cobra', async () => {
    const res = await createTask({ title: 'Algum dia', kind: 'none', plannedAt: NOW + HOUR });
    expect(res.ok && res.value).toMatchObject({ dueAt: null, plannedAt: null });
  });

  it('data planejada diferente do prazo', async () => {
    const planned = NOW + 2 * HOUR;
    const res = await createTask({
      title: 'x',
      kind: 'timed',
      dueAt: NOW + 24 * HOUR,
      plannedAt: planned,
    });
    expect(res.ok && res.value).toMatchObject({ dueAt: NOW + 24 * HOUR, plannedAt: planned });
  });

  it('projeto, seção, prioridade, etiquetas e recorrência', async () => {
    const res = await createTask({
      title: 'Treino',
      kind: 'end_of_day',
      projectId: 'p1',
      sectionId: 's1',
      priority: 1,
      labelIds: ['l1', 'l2', 'l1'],
      recurrenceId: 'rot-1',
    });
    expect(res.ok && res.value).toMatchObject({
      projectId: 'p1',
      sectionId: 's1',
      priority: 1,
      recurrenceId: 'rot-1',
    });
    const id = res.ok ? res.value.id : '';
    expect(fakeDb.labels.get(id)).toEqual(['l1', 'l2']);
  });

  it('recusa seção de outro projeto, projeto e etiqueta inexistentes, prioridade inválida', async () => {
    expect((await createTask({ title: 'x', kind: 'none', sectionId: 's1' })).ok).toBe(false);
    expect((await createTask({ title: 'x', kind: 'none', projectId: 'zz' })).ok).toBe(false);
    expect((await createTask({ title: 'x', kind: 'none', labelIds: ['zz'] })).ok).toBe(false);
    expect((await createTask({ title: 'x', kind: 'none', priority: 9 as unknown as 1 })).ok).toBe(
      false,
    );
    expect(fakeDb.tasks.size).toBe(0);
  });

  it('recusa título vazio e prazo cedo demais', async () => {
    expect((await createTask({ title: '  ', kind: 'none' })).ok).toBe(false);
    expect((await createTask({ title: 'x', kind: 'timed', dueAt: NOW })).ok).toBe(false);
    expect(emit).not.toHaveBeenCalled();
  });

  it('sub-tarefa herda o projeto e a seção da pai', async () => {
    put({ id: 'pai', projectId: 'p1', sectionId: 's1' });
    const res = await createSubtask('pai', { title: 'passo', kind: 'none' });
    expect(res.ok && res.value).toMatchObject({
      parentId: 'pai',
      projectId: 'p1',
      sectionId: 's1',
    });
  });

  it('pai concluída não aceita passo novo', async () => {
    put({ id: 'pai', status: 'done', doneAt: NOW });
    expect((await createSubtask('pai', { title: 'passo', kind: 'none' })).ok).toBe(false);
  });
});

describe('editTask', () => {
  it('só título na primeira hora, com evento edited', async () => {
    put({ createdAt: NOW - 10 * MIN });
    const res = await editTask('t1', { title: 'Novo título' });
    expect(res.ok && res.value.title).toBe('Novo título');
    expect(eventTypes()).toEqual(['edited']);
  });

  it('travada: recusa', async () => {
    put();
    expect((await editTask('t1', { title: 'x' })).ok).toBe(false);
    expect(fakeDb.events).toHaveLength(0);
  });

  it('sem mudança real não grava evento', async () => {
    put({ createdAt: NOW - 10 * MIN });
    await editTask('t1', { title: 'Mandar o relatório' });
    expect(fakeDb.events).toHaveLength(0);
  });

  it('trocar pra fim do dia leva a data planejada junto quando era igual ao prazo', async () => {
    put({ createdAt: NOW - 10 * MIN });
    const res = await editTask('t1', { kind: 'end_of_day' });
    expect(res.ok && res.value.dueAt).toBe(Date.UTC(2026, 11, 18, 2, 59, 59, 999));
    expect(res.ok && res.value.plannedAt).toBe(Date.UTC(2026, 11, 18, 2, 59, 59, 999));
  });

  it('rascunho: tirar a data deixa a tarefa sem data', async () => {
    put({ createdAt: NOW - 10 * MIN });
    const res = await editTask('t1', { clearDate: true });
    expect(res.ok && res.value).toMatchObject({ dueAt: null, plannedAt: null });
  });

  it('tarefa sem data edita o título (nunca trava), mas não ganha data por aqui', async () => {
    put({ dueAt: null, plannedAt: null, createdAt: NOW - 30 * HOUR });
    expect((await editTask('t1', { title: 'Outro' })).ok).toBe(true);
    expect((await editTask('t1', { kind: 'timed', dueAt: NOW + 5 * HOUR })).ok).toBe(false);
  });
});

describe('deleteTask', () => {
  it('rascunho e tarefa sem data apagam; travada não', async () => {
    put({ id: 'a', createdAt: NOW - 10 * MIN });
    put({ id: 'b', dueAt: null, plannedAt: null, createdAt: NOW - 30 * HOUR });
    put({ id: 'c' });
    expect((await deleteTask('a')).ok).toBe(true);
    expect((await deleteTask('b')).ok).toBe(true);
    expect((await deleteTask('c')).ok).toBe(false);
    expect([...fakeDb.tasks.keys()]).toEqual(['c']);
  });
});

describe('completeTask e uncompleteTask', () => {
  it('concluir a pai conclui os passos abertos, cada um com seu evento', async () => {
    put({ id: 'pai' });
    put({ id: 'f1', parentId: 'pai' });
    put({ id: 'f2', parentId: 'pai', status: 'done', doneAt: NOW - HOUR });
    const res = await completeTask('pai');
    expect(res.ok).toBe(true);
    expect(fakeDb.tasks.get('f1')).toMatchObject({ status: 'done', doneAt: NOW });
    // O passo concluído antes continua com a hora dele.
    expect(fakeDb.tasks.get('f2')?.doneAt).toBe(NOW - HOUR);
    expect(fakeDb.events.filter((e) => e.type === 'done').map((e) => e.taskId)).toEqual([
      'pai',
      'f1',
    ]);
  });

  it('desfazer em até 5 min: livre; reabre os passos que foram junto', async () => {
    put({ id: 'pai' });
    put({ id: 'f1', parentId: 'pai' });
    put({ id: 'f2', parentId: 'pai', status: 'done', doneAt: NOW - HOUR });
    await completeTask('pai');
    mockNow.value = NOW + 4 * MIN;
    const res = await uncompleteTask('pai');
    expect(res.ok && res.value).toMatchObject({ kind: 'free', returnsDebt: false });
    expect(fakeDb.tasks.get('pai')).toMatchObject({ status: 'open', doneAt: null });
    expect(fakeDb.tasks.get('f1')?.status).toBe('open');
    expect(fakeDb.tasks.get('f2')?.status).toBe('done');
    expect(eventTypes().filter((t) => t === 'uncompleted')).toHaveLength(2);
  });

  it('desfazer depois dos 5 min com prazo vencido: a dívida volta na hora', async () => {
    put({ dueAt: NOW + HOUR, plannedAt: NOW + HOUR });
    await completeTask('t1');
    mockNow.value = NOW + HOUR + 1 + UNDO_WINDOW_MS;
    const res = await uncompleteTask('t1');
    expect(res.ok && res.value).toMatchObject({ kind: 'late', returnsDebt: true });
    expect(fakeDb.events.at(-1)?.meta).toMatchObject({ returnsDebt: true });
  });

  it('desfazer depois dos 5 min com prazo no futuro: volta a aberta, sem dívida', async () => {
    put();
    await completeTask('t1');
    mockNow.value = NOW + 10 * MIN;
    const res = await uncompleteTask('t1');
    expect(res.ok && res.value).toMatchObject({ kind: 'late', returnsDebt: false });
  });

  it('não desfaz arquivada nem tarefa aberta', async () => {
    put({ id: 'a', status: 'archived', archivedAt: NOW, archiveReason: 'x'.repeat(60) });
    put({ id: 'b' });
    expect((await uncompleteTask('a')).ok).toBe(false);
    expect((await uncompleteTask('b')).ok).toBe(false);
  });
});

describe('archiveTask', () => {
  it('arquiva tarefa atrasada com justificativa e registra', async () => {
    put({ dueAt: NOW - HOUR, plannedAt: NOW - HOUR });
    const res = await archiveTask('t1', 'x'.repeat(60));
    expect(res.ok).toBe(true);
    expect(eventTypes()).toEqual(['archived']);
  });

  it('passo de pai ativo não cobra: não arquiva', async () => {
    put({ id: 'pai' });
    put({ id: 'f', parentId: 'pai', dueAt: NOW - HOUR });
    expect((await archiveTask('f', 'x'.repeat(60))).ok).toBe(false);
  });

  it('passo cujo pai não está mais aberto é tarefa comum', async () => {
    put({ id: 'pai', status: 'done', doneAt: NOW - 2 * HOUR });
    put({ id: 'f', parentId: 'pai', dueAt: NOW - HOUR });
    expect((await archiveTask('f', 'x'.repeat(60))).ok).toBe(true);
  });
});

describe('rescheduleTask e setTaskDate', () => {
  it('reagendar o prazo: 1 vez; a data planejada acompanha quando eram iguais', async () => {
    put();
    const res = await rescheduleTask('t1', NOW + 8 * HOUR);
    expect(res.ok && res.value).toMatchObject({
      dueAt: NOW + 8 * HOUR,
      plannedAt: NOW + 8 * HOUR,
      reschedules: 1,
    });
    expect((await rescheduleTask('t1', NOW + 9 * HOUR)).ok).toBe(false);
  });

  it('mudar a data planejada é livre, não conta reagendamento e não mexe no prazo', async () => {
    put();
    for (let i = 1; i <= 3; i++) {
      const res = await setTaskDate('t1', { kind: 'timed', dueAt: NOW + i * HOUR });
      expect(res.ok).toBe(true);
    }
    expect(fakeDb.tasks.get('t1')).toMatchObject({
      dueAt: NOW + 5 * HOUR,
      plannedAt: NOW + 3 * HOUR,
      reschedules: 0,
    });
    expect(eventTypes()).toEqual(['date_changed', 'date_changed', 'date_changed']);
  });

  it('data planejada em dia (fim do dia) e tirar a data planejada', async () => {
    put();
    await setTaskDate('t1', { kind: 'end_of_day', day: '2026-12-20' });
    expect(fakeDb.tasks.get('t1')?.plannedAt).toBe(Date.UTC(2026, 11, 21, 2, 59, 59, 999));
    await setTaskDate('t1', null);
    expect(fakeDb.tasks.get('t1')).toMatchObject({ plannedAt: null, dueAt: NOW + 5 * HOUR });
    expect((await setTaskDate('t1', { kind: 'end_of_day', day: '2026-12-01' })).ok).toBe(false);
  });

  it('tarefa vencida pode mudar a data planejada (de graça), nunca o prazo', async () => {
    put({ dueAt: NOW - HOUR, plannedAt: NOW - HOUR });
    expect((await setTaskDate('t1', { kind: 'timed', dueAt: NOW + HOUR })).ok).toBe(true);
    expect((await rescheduleTask('t1', NOW + 8 * HOUR)).ok).toBe(false);
    expect(fakeDb.tasks.get('t1')?.dueAt).toBe(NOW - HOUR);
  });

  it('sem data que ganha a primeira data: vira prazo e passa a cobrar', async () => {
    put({ dueAt: null, plannedAt: null });
    const res = await setTaskDate('t1', { kind: 'timed', dueAt: NOW + 3 * HOUR });
    expect(res.ok && res.value).toMatchObject({
      kind: 'timed',
      dueAt: NOW + 3 * HOUR,
      plannedAt: NOW + 3 * HOUR,
      reschedules: 0,
    });
    expect(fakeDb.events[0].meta).toMatchObject({ deadlineSet: true });
  });

  it('sem data não aceita data no passado', async () => {
    put({ dueAt: null, plannedAt: null });
    expect((await setTaskDate('t1', { kind: 'timed', dueAt: NOW - HOUR })).ok).toBe(false);
  });
});

describe('organização', () => {
  it('prioridade vale em qualquer tarefa aberta, inclusive atrasada', async () => {
    put({ dueAt: NOW - HOUR });
    expect((await setTaskPriority('t1', 1)).ok).toBe(true);
    expect(fakeDb.tasks.get('t1')?.priority).toBe(1);
    expect((await setTaskPriority('t1', 7 as unknown as 1)).ok).toBe(false);
  });

  it('mover leva os passos abertos junto', async () => {
    put({ id: 'pai' });
    put({ id: 'f', parentId: 'pai' });
    const res = await moveTask('pai', 'p1', 's1');
    expect(res.ok).toBe(true);
    expect(fakeDb.tasks.get('f')).toMatchObject({ projectId: 'p1', sectionId: 's1' });
  });

  it('mover pra seção de outro projeto ou projeto que não existe: recusa', async () => {
    put();
    expect((await moveTask('t1', 'inbox', 's1')).ok).toBe(false);
    expect((await moveTask('t1', 'zz')).ok).toBe(false);
  });

  it('etiquetas: troca a lista e recusa etiqueta que não existe', async () => {
    put();
    expect((await setTaskLabels('t1', ['l1', 'l2'])).ok).toBe(true);
    expect(fakeDb.labels.get('t1')).toEqual(['l1', 'l2']);
    expect((await setTaskLabels('t1', ['zz'])).ok).toBe(false);
  });

  it('virar passo: livre em rascunho e sem data; travada com prazo não (sumiria da dívida)', async () => {
    put({ id: 'pai' });
    put({ id: 'rasc', createdAt: NOW - 10 * MIN });
    put({ id: 'sem', dueAt: null, plannedAt: null });
    put({ id: 'trav' });
    expect((await setTaskParent('rasc', 'pai')).ok).toBe(true);
    expect((await setTaskParent('sem', 'pai')).ok).toBe(true);
    expect((await setTaskParent('trav', 'pai')).ok).toBe(false);
    // Sair do pai sempre pode.
    expect((await setTaskParent('rasc', null)).ok).toBe(true);
  });

  it('não vira passo de si mesma nem de descendente', async () => {
    put({ id: 'a', dueAt: null, plannedAt: null });
    put({ id: 'b', dueAt: null, plannedAt: null, parentId: 'a' });
    expect((await setTaskParent('a', 'a')).ok).toBe(false);
    expect((await setTaskParent('a', 'b')).ok).toBe(false);
  });
});

describe('descrição e duração', () => {
  it('createTask grava descrição (sem espaços nas pontas) e duração', async () => {
    const res = await createTask({
      title: 'Estudar',
      kind: 'end_of_day',
      description: '  cap. 3 **importante**  ',
      durationMin: 45,
    });
    expect(res.ok).toBe(true);
    const task = [...fakeDb.tasks.values()][0];
    expect(task).toMatchObject({ description: 'cap. 3 **importante**', durationMin: 45 });
  });

  it('sem os campos, ficam nulos', async () => {
    await createTask({ title: 'Estudar', kind: 'end_of_day' });
    const task = [...fakeDb.tasks.values()][0];
    expect(task).toMatchObject({ description: null, durationMin: null });
  });

  it('duração inválida e descrição enorme são recusadas', async () => {
    const a = await createTask({ title: 'x', kind: 'end_of_day', durationMin: 5000 });
    expect(a.ok).toBe(false);
    const b = await createTask({ title: 'x', kind: 'end_of_day', description: 'a'.repeat(6000) });
    expect(b.ok).toBe(false);
    expect(fakeDb.tasks.size).toBe(0);
  });

  it('setTaskDetails edita em tarefa travada e registra edited com os campos', async () => {
    put({ id: 'locked', createdAt: NOW - 3 * HOUR });
    const res = await setTaskDetails('locked', { description: 'nota', durationMin: 30 });
    expect(res.ok).toBe(true);
    expect(fakeDb.tasks.get('locked')).toMatchObject({ description: 'nota', durationMin: 30 });
    const last = fakeDb.events[fakeDb.events.length - 1];
    expect(last.type).toBe('edited');
    expect(last.meta?.fields).toEqual(['description', 'durationMin']);
    // Não mexeu no prazo.
    expect(fakeDb.tasks.get('locked')?.dueAt).toBe(NOW + 5 * HOUR);
  });

  it('setTaskDetails sem mudança não grava evento; vazio apaga', async () => {
    put({ id: 't', description: 'a', durationMin: 15 });
    const before = fakeDb.events.length;
    await setTaskDetails('t', { description: 'a', durationMin: 15 });
    expect(fakeDb.events.length).toBe(before);
    await setTaskDetails('t', { description: '   ', durationMin: null });
    expect(fakeDb.tasks.get('t')).toMatchObject({ description: null, durationMin: null });
  });

  it('setTaskDetails: tarefa inexistente e duração fora da faixa', async () => {
    expect((await setTaskDetails('nope', { durationMin: 10 })).ok).toBe(false);
    put({ id: 't2' });
    expect((await setTaskDetails('t2', { durationMin: -3 })).ok).toBe(false);
  });
});
