// Testes das funções puras usadas pelas telas (formatação e agrupamento).
// Fica em .test.tsx porque o projeto Jest "app" só pega esse padrão fora de features/data.
import { TASK_DEFAULTS } from '@/core/rules-engine';
import type { TaskView } from '@/features/tasks';

import { formatDay, formatLocksIn, formatTime, formatWhen, nextSlot } from './format';
import { groupOpenTasks, plural } from './task-groups';

/** Data local (o fuso do ambiente de teste não importa: tudo é local). */
const at = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();

const NOW = at(2026, 12, 17, 14, 26);

function task(partial: Partial<TaskView>): TaskView {
  return {
    ...TASK_DEFAULTS,
    id: 'x',
    title: 'Tarefa',
    kind: 'timed',
    dueAt: NOW,
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: NOW,
    phase: 'locked',
    draftEndsAt: NOW + 3_600_000,
    isStep: false,
    undoEndsAt: null,
    ...partial,
  };
}

describe('formatTime', () => {
  it('mostra horas cheias sem minutos e minutos com dois dígitos', () => {
    expect(formatTime(at(2026, 12, 17, 23, 59))).toBe('23h59');
    expect(formatTime(at(2026, 12, 17, 14, 0))).toBe('14h');
    expect(formatTime(at(2026, 12, 17, 9, 5))).toBe('9h05');
  });
});

describe('formatDay e formatWhen', () => {
  it('usa hoje, amanhã e ontem', () => {
    expect(formatDay(at(2026, 12, 17, 23, 59), NOW)).toBe('hoje');
    expect(formatDay(at(2026, 12, 18, 0, 30), NOW)).toBe('amanhã');
    expect(formatDay(at(2026, 12, 16, 10), NOW)).toBe('ontem');
  });

  it('escreve o dia por extenso nos outros casos', () => {
    expect(formatDay(at(2026, 12, 19), NOW)).toBe('sábado, 19 de dezembro');
    expect(formatDay(at(2027, 1, 5), NOW)).toBe('5 de janeiro de 2027');
  });

  it('junta dia e hora', () => {
    expect(formatWhen(at(2026, 12, 17, 23, 59), NOW)).toBe('hoje às 23h59');
  });
});

describe('formatLocksIn', () => {
  it('arredonda os minutos pra cima', () => {
    expect(formatLocksIn(NOW + 33.5 * 60_000, NOW)).toBe('trava em 34 min');
    expect(formatLocksIn(NOW + 20_000, NOW)).toBe('trava em menos de 1 min');
  });
});

describe('nextSlot', () => {
  it('vai pro próximo múltiplo de 15 minutos', () => {
    expect(nextSlot(at(2026, 12, 17, 14, 26))).toBe(at(2026, 12, 17, 14, 30));
    expect(nextSlot(at(2026, 12, 17, 14, 30))).toBe(at(2026, 12, 17, 14, 30));
    expect(nextSlot(at(2026, 12, 17, 23, 50))).toBe(at(2026, 12, 18, 0, 0));
  });
});

describe('groupOpenTasks', () => {
  it('separa atrasadas, hoje e próximas mantendo a ordem', () => {
    const late = task({ id: 'a', phase: 'overdue', dueAt: at(2026, 12, 17, 9) });
    const today1 = task({ id: 'b', dueAt: at(2026, 12, 17, 18) });
    const today2 = task({ id: 'c', phase: 'draft', dueAt: at(2026, 12, 17, 23, 59) });
    const later = task({ id: 'd', dueAt: at(2026, 12, 18, 10) });

    const groups = groupOpenTasks([late, today1, today2, later], NOW);

    expect(groups.overdue.map((t) => t.id)).toEqual(['a']);
    expect(groups.today.map((t) => t.id)).toEqual(['b', 'c']);
    expect(groups.upcoming.map((t) => t.id)).toEqual(['d']);
    expect(groups.undated).toEqual([]);
  });

  it('não mostra passos, separa sem data e usa a data planejada', () => {
    const step = task({ id: 's', isStep: true, dueAt: at(2026, 12, 17, 18) });
    const none = task({ id: 'n', dueAt: null, phase: 'undated' });
    // Prazo na sexta, mas planejada pra hoje: aparece em Hoje.
    const planned = task({
      id: 'p',
      dueAt: at(2026, 12, 18, 23, 59),
      plannedAt: at(2026, 12, 17, 23, 59),
    });
    // Planejada pra ontem, prazo futuro: continua em Hoje (dá pra replanejar).
    const passed = task({ id: 'q', dueAt: at(2026, 12, 20, 23, 59), plannedAt: at(2026, 12, 16) });

    const groups = groupOpenTasks([step, none, planned, passed], NOW);

    expect(groups.today.map((t) => t.id)).toEqual(['p', 'q']);
    expect(groups.undated.map((t) => t.id)).toEqual(['n']);
    expect(groups.overdue).toEqual([]);
    expect(groups.upcoming).toEqual([]);
  });
});

describe('plural', () => {
  it('escolhe singular ou plural', () => {
    expect(plural(1, 'tarefa atrasada', 'tarefas atrasadas')).toBe('1 tarefa atrasada');
    expect(plural(3, 'tarefa atrasada', 'tarefas atrasadas')).toBe('3 tarefas atrasadas');
  });
});
