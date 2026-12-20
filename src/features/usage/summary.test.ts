import type { Task } from '@/core/rules-engine';

import {
  appBars,
  chartKind,
  clampDaysBack,
  dayTitle,
  daySummaryText,
  dayUsage,
  hourBars,
  hourWindows,
  taskDaySummary,
  usageDay,
} from './summary';

const OFFSET = -180; // Brasília
const MIN = 60 * 1000;
const NOW = Date.UTC(2026, 11, 20, 15, 0); // 20/12 12h00 local
const today = usageDay(NOW, OFFSET);

const row = (day: string, pkg: string, minutes: number) => ({
  day,
  package: pkg,
  foregroundMs: minutes * MIN,
  opens: 1,
});

function task(over: Partial<Task>): Task {
  return {
    id: 't',
    title: 'x',
    kind: 'end_of_day',
    dueAt: null,
    plannedAt: null,
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: 0,
    projectId: 'inbox',
    sectionId: null,
    parentId: null,
    priority: 4,
    recurrenceId: null,
    sortOrder: 0,
    ...over,
  } as Task;
}

describe('usageDay', () => {
  it('usa o dia local, não o UTC', () => {
    expect(today.key).toBe('2026-12-20');
    expect(today.from).toBe(Date.UTC(2026, 11, 20, 3, 0));
    expect(today.to - today.from).toBe(24 * 60 * MIN);
    expect(usageDay(NOW, OFFSET, 1).key).toBe('2026-12-19');
  });

  it('meia-noite local ainda é o dia local, mesmo em UTC já ser o dia seguinte', () => {
    const lateNight = Date.UTC(2026, 11, 21, 2, 30); // 20/12 23h30 local
    expect(usageDay(lateNight, OFFSET).key).toBe('2026-12-20');
  });
});

describe('clampDaysBack', () => {
  it('não passa de hoje', () => {
    expect(clampDaysBack(-3)).toBe(0);
    expect(clampDaysBack(2)).toBe(2);
  });
});

describe('dayTitle', () => {
  it('Hoje, Ontem e data curta', () => {
    expect(dayTitle(today, NOW, OFFSET)).toBe('Hoje');
    expect(dayTitle(usageDay(NOW, OFFSET, 1), NOW, OFFSET)).toBe('Ontem');
    expect(dayTitle(usageDay(NOW, OFFSET, 2), NOW, OFFSET)).toBe('sex., 18 dez');
  });
});

describe('dayUsage', () => {
  it('soma, ordena e calcula a porcentagem só do dia pedido', () => {
    const usage = dayUsage(
      [
        row('2026-12-20', 'com.instagram.android', 30),
        row('2026-12-20', 'com.google.android.youtube', 10),
        row('2026-12-19', 'com.instagram.android', 99),
      ],
      '2026-12-20',
    );
    expect(usage.totalMs).toBe(40 * MIN);
    expect(usage.apps.map((a) => [a.label, a.percent])).toEqual([
      ['Instagram', 75],
      ['YouTube', 25],
    ]);
  });

  it('dia sem linhas ou só com zero fica vazio', () => {
    expect(dayUsage([], '2026-12-20')).toEqual({ totalMs: 0, apps: [] });
    expect(dayUsage([row('2026-12-20', 'a', 0)], '2026-12-20').apps).toEqual([]);
  });

  it('pacote sem cadastro mostra o próprio pacote', () => {
    expect(dayUsage([row('d', 'com.x.y', 5)], 'd').apps[0]?.label).toBe('com.x.y');
  });
});

describe('barras', () => {
  it('24 janelas cobrem o dia sem buraco', () => {
    const w = hourWindows(today);
    expect(w).toHaveLength(24);
    expect(w[0]?.from).toBe(today.from);
    expect(w[23]?.to).toBe(today.to);
    expect(w[5]?.to).toBe(w[6]?.from);
  });

  it('hourBars normaliza pela maior hora e tolera lista curta', () => {
    const bars = hourBars([0, 10 * MIN, 20 * MIN]);
    expect(bars).toHaveLength(24);
    expect(bars[2]?.ratio).toBe(1);
    expect(bars[1]?.ratio).toBe(0.5);
    expect(hourBars([]).every((b) => b.ratio === 0)).toBe(true);
  });

  it('appBars segue a ordem do uso', () => {
    const usage = dayUsage([row('d', 'com.instagram.android', 30), row('d', 'x', 15)], 'd');
    expect(appBars(usage).map((b) => b.ratio)).toEqual([1, 0.5]);
  });

  it('chartKind prefere hora, cai pra app, depois nenhum', () => {
    const usage = dayUsage([row('d', 'x', 5)], 'd');
    const empty = dayUsage([], 'd');
    expect(chartKind([0, MIN], usage)).toBe('hour');
    expect(chartKind(new Array(24).fill(0), usage)).toBe('app');
    expect(chartKind(null, usage)).toBe('app');
    expect(chartKind(null, empty)).toBe('none');
  });
});

describe('taskDaySummary', () => {
  const noon = today.from + 15 * 60 * MIN;
  it('conta prazo e data planejada no dia; feita = doneAt no dia', () => {
    const tasks = [
      task({ id: 'a', dueAt: noon }),
      task({ id: 'b', plannedAt: noon }),
      task({ id: 'c', dueAt: noon, status: 'done', doneAt: noon - 5 * MIN }),
      task({ id: 'd', dueAt: today.to + MIN }), // amanhã
      task({ id: 'e', dueAt: today.from - MIN, status: 'done', doneAt: noon }), // prazo ontem, feita hoje
      task({ id: 'f', dueAt: today.from - MIN, status: 'done', doneAt: today.from - 10 }), // feita ontem
      task({ id: 'g', dueAt: noon, status: 'archived', archivedAt: noon }),
    ];
    expect(taskDaySummary(tasks, today)).toEqual({ total: 5, done: 2 });
  });

  it('ignora passos e conta cada tarefa uma vez', () => {
    const tasks = [
      task({ id: 'a', dueAt: today.from + 1 }),
      task({ id: 'a', dueAt: today.from + 1 }),
      task({ id: 'p', parentId: 'a', dueAt: today.from + 1 }),
    ];
    expect(taskDaySummary(tasks, today)).toEqual({ total: 1, done: 0 });
  });

  it('limite do dia: início entra, fim não', () => {
    expect(taskDaySummary([task({ dueAt: today.from })], today).total).toBe(1);
    expect(taskDaySummary([task({ dueAt: today.to })], today).total).toBe(0);
  });
});

describe('daySummaryText', () => {
  it('monta a frase', () => {
    expect(daySummaryText(50 * MIN, { total: 5, done: 3 })).toBe(
      '50 min de tela, 3 de 5 tarefas feitas',
    );
    expect(daySummaryText(0, { total: 1, done: 0 })).toBe('0 min de tela, 0 de 1 tarefa feita');
    expect(daySummaryText(null, { total: 0, done: 0 })).toBe(
      'sem dado de tela, nenhuma tarefa no dia',
    );
  });
});
