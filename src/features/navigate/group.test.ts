import type { Section } from '@/core/rules-engine';

import {
  openCountByLabel,
  openCountByPriority,
  openCountByProject,
  parsePriorityParam,
  projectProgress,
  projectSummary,
  groupProjectTasks,
  taskCountLabel,
  tasksWithLabel,
  tasksWithPriority,
  type Groupable,
} from './group';

function task(id: string, over: Partial<Groupable> = {}): Groupable {
  return {
    id,
    projectId: 'inbox',
    sectionId: null,
    priority: 4,
    dueAt: null,
    createdAt: 0,
    status: 'open',
    ...over,
  };
}

function section(id: string, projectId: string, sortOrder: number): Section {
  return { id, projectId, name: id, sortOrder, createdAt: sortOrder };
}

describe('contadores', () => {
  const tasks = [
    task('a'),
    task('b', { projectId: 'p1' }),
    task('c', { projectId: 'p1', status: 'done' }),
    task('d', { projectId: 'p1', isStep: true }),
    task('e', { projectId: 'p1', priority: 1 }),
  ];

  it('conta só abertas e sem passos por projeto', () => {
    expect(openCountByProject(tasks)).toEqual({ inbox: 1, p1: 2 });
  });

  it('conta por prioridade, com as quatro chaves', () => {
    expect(openCountByPriority(tasks)).toEqual({ 1: 1, 2: 0, 3: 0, 4: 3 });
  });

  it('conta por etiqueta', () => {
    const map = { a: ['x', 'y'], b: ['x'], c: ['x'] };
    expect(openCountByLabel(tasks, map)).toEqual({ x: 2, y: 1 });
  });
});

describe('groupProjectTasks', () => {
  const sections = [section('s2', 'p1', 2), section('s1', 'p1', 1), section('o', 'outro', 1)];

  it('põe sem seção primeiro, depois seções em ordem, inclusive vazias', () => {
    const tasks = [
      task('a', { projectId: 'p1', sectionId: 's1' }),
      task('b', { projectId: 'p1' }),
      task('c', { projectId: 'outro' }),
    ];
    const groups = groupProjectTasks(tasks, sections, 'p1');
    expect(groups.map((g) => g.section?.id ?? null)).toEqual([null, 's1', 's2']);
    expect(groups[0].tasks.map((t) => t.id)).toEqual(['b']);
    expect(groups[1].tasks.map((t) => t.id)).toEqual(['a']);
    expect(groups[2].tasks).toEqual([]);
  });

  it('omite o grupo sem seção quando não há tarefa solta', () => {
    const groups = groupProjectTasks([], sections, 'p1');
    expect(groups.map((g) => g.section?.id)).toEqual(['s1', 's2']);
  });

  it('seção desconhecida cai em sem seção; concluídas e passos ficam de fora', () => {
    const tasks = [
      task('a', { projectId: 'p1', sectionId: 'sumiu' }),
      task('b', { projectId: 'p1', status: 'done' }),
      task('c', { projectId: 'p1', isStep: true }),
    ];
    const [loose] = groupProjectTasks(tasks, [], 'p1');
    expect(loose.tasks.map((t) => t.id)).toEqual(['a']);
  });

  it('ordena por prioridade, depois prazo (sem prazo no fim)', () => {
    const tasks = [
      task('sem', { projectId: 'p1' }),
      task('tarde', { projectId: 'p1', dueAt: 20 }),
      task('cedo', { projectId: 'p1', dueAt: 10 }),
      task('urgente', { projectId: 'p1', priority: 1 }),
    ];
    const [loose] = groupProjectTasks(tasks, [], 'p1');
    expect(loose.tasks.map((t) => t.id)).toEqual(['urgente', 'cedo', 'tarde', 'sem']);
  });
});

describe('filtros', () => {
  const tasks = [
    task('a', { priority: 2 }),
    task('b', { priority: 2, status: 'archived' }),
    task('c', { priority: 1 }),
  ];

  it('filtra por etiqueta só entre abertas', () => {
    const map = { a: ['x'], b: ['x'], c: ['y'] };
    expect(tasksWithLabel(tasks, map, 'x').map((t) => t.id)).toEqual(['a']);
  });

  it('filtra por prioridade só entre abertas', () => {
    expect(tasksWithPriority(tasks, 2).map((t) => t.id)).toEqual(['a']);
  });
});

describe('textos e parâmetros', () => {
  it('conta tarefas no singular e plural', () => {
    expect(taskCountLabel(0)).toBe('Nenhuma tarefa');
    expect(taskCountLabel(1)).toBe('1 tarefa');
    expect(taskCountLabel(5)).toBe('5 tarefas');
  });

  it('lê o parâmetro de prioridade', () => {
    expect(parsePriorityParam('1')).toBe(1);
    expect(parsePriorityParam('P3')).toBe(3);
    expect(parsePriorityParam('5')).toBeNull();
    expect(parsePriorityParam(undefined)).toBeNull();
    expect(parsePriorityParam('abc')).toBeNull();
  });
});

describe('ordem manual nas telas', () => {
  const MANUAL = (n: number) => ({ sortOrder: n });
  const NEW = 1.7e12;

  it('sem ordem manual segue prioridade e prazo', () => {
    const tasks = [
      task('baixa', { priority: 4, sortOrder: NEW }),
      task('alta', { priority: 1, sortOrder: NEW + 1 }),
    ];
    expect(
      tasksWithPriority(
        tasks.map((t) => ({ ...t, priority: 1 as const })),
        1,
      ),
    ).toHaveLength(2);
    const groups = groupProjectTasks(tasks, [], 'inbox');
    expect(groups[0].tasks.map((t) => t.id)).toEqual(['alta', 'baixa']);
  });

  it('com ordem manual ela vence a prioridade; as novas vão pro fim', () => {
    const tasks = [
      task('nova', { priority: 1, sortOrder: NEW, createdAt: 9 }),
      task('baixa', { priority: 4, ...MANUAL(0) }),
      task('alta', { priority: 1, ...MANUAL(1) }),
    ];
    const groups = groupProjectTasks(tasks, [], 'inbox');
    expect(groups[0].tasks.map((t) => t.id)).toEqual(['baixa', 'alta', 'nova']);
  });

  it('etiqueta e prioridade também respeitam a ordem manual', () => {
    const tasks = [
      task('a', { priority: 2, ...MANUAL(1) }),
      task('b', { priority: 2, ...MANUAL(0) }),
    ];
    expect(tasksWithPriority(tasks, 2).map((t) => t.id)).toEqual(['b', 'a']);
    expect(tasksWithLabel(tasks, { a: ['l'], b: ['l'] }, 'l').map((t) => t.id)).toEqual(['b', 'a']);
  });
});

describe('projectProgress', () => {
  const t = (
    id: string,
    projectId: string,
    status: string,
    phase?: string,
  ): Parameters<typeof projectProgress>[0][number] => ({
    id,
    projectId,
    sectionId: null,
    priority: 4,
    dueAt: null,
    createdAt: 0,
    status,
    phase,
  });
  it('conta abertas, atrasadas, concluídas e o percentual do projeto', () => {
    const p = projectProgress(
      [t('a', 'p', 'open'), t('b', 'p', 'open', 'overdue'), t('c', 'q', 'open')],
      [t('d', 'p', 'done'), t('e', 'q', 'done')],
      'p',
    );
    expect(p).toEqual({ open: 2, overdue: 1, done: 1, percent: 33 });
    expect(projectSummary(p)).toBe('2 abertas · 1 atrasada');
  });
  it('projeto vazio: 0%', () => {
    const p = projectProgress([], [], 'p');
    expect(p.percent).toBe(0);
    expect(projectSummary(p)).toBe('Nenhuma aberta');
  });
});
