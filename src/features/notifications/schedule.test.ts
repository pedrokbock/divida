import type { Task } from '@/core/rules-engine';

import {
  formatTime,
  isTaskReminderIdentifier,
  MAX_TASK_REMINDERS,
  MORNING_IDENTIFIER,
  nextMorningAt,
  planTaskReminders,
  stepHour,
  stepMinute,
  taskReminderIdentifier,
} from './schedule';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const BRT = -180; // Brasília

// 17/12/2026 10:00 em Brasília = 13:00 UTC.
const NOW = Date.UTC(2026, 11, 17, 13, 0);

type T = Pick<Task, 'id' | 'title' | 'dueAt' | 'status'>;
const task = (id: string, dueAt: number, status: Task['status'] = 'open'): T => ({
  id,
  title: `Tarefa ${id}`,
  dueAt,
  status,
});

describe('planTaskReminders', () => {
  it('agenda 1h e 15 min antes quando os dois estão no futuro', () => {
    const plan = planTaskReminders([task('a', NOW + 3 * HOUR)], NOW);
    expect(plan.map((p) => p.fireAt)).toEqual([NOW + 2 * HOUR, NOW + 3 * HOUR - 15 * MIN]);
    expect(plan[0].body).toBe('Vence em 1 hora: Tarefa a. Se vencer, os vídeos curtos travam.');
    expect(plan[1].body).toBe('Vence em 15 minutos: Tarefa a. Se vencer, os vídeos curtos travam.');
    expect(plan.every((p) => p.taskId === 'a')).toBe(true);
  });

  it('pula os avisos que já passaram', () => {
    const plan = planTaskReminders([task('a', NOW + 30 * MIN)], NOW);
    expect(plan).toHaveLength(1);
    expect(plan[0].fireAt).toBe(NOW + 15 * MIN);
  });

  it('não agenda aviso exatamente em now', () => {
    expect(planTaskReminders([task('a', NOW + 15 * MIN)], NOW)).toEqual([]);
  });

  it('ignora tarefas atrasadas, concluídas e arquivadas', () => {
    const plan = planTaskReminders(
      [
        task('atrasada', NOW - HOUR),
        task('feita', NOW + 5 * HOUR, 'done'),
        task('arquivada', NOW + 5 * HOUR, 'archived'),
      ],
      NOW,
    );
    expect(plan).toEqual([]);
  });

  it('ordena pelo horário entre várias tarefas', () => {
    const plan = planTaskReminders([task('b', NOW + 5 * HOUR), task('a', NOW + 2 * HOUR)], NOW);
    expect(plan.map((p) => p.identifier)).toEqual([
      'task-reminder:a:60',
      'task-reminder:a:15',
      'task-reminder:b:60',
      'task-reminder:b:15',
    ]);
  });

  it(`limita a ${MAX_TASK_REMINDERS} avisos, ficando os mais próximos`, () => {
    const tasks = Array.from({ length: 80 }, (_, i) => task(`t${i}`, NOW + (i + 2) * HOUR));
    const plan = planTaskReminders(tasks, NOW);
    expect(plan).toHaveLength(MAX_TASK_REMINDERS);
    expect(plan[0].taskId).toBe('t0');
    expect(plan.some((p) => p.taskId === 't79')).toBe(false);
  });
});

describe('identificadores', () => {
  it('os de tarefa têm prefixo próprio e a de manhã não', () => {
    expect(isTaskReminderIdentifier(taskReminderIdentifier('x', HOUR))).toBe(true);
    expect(isTaskReminderIdentifier(MORNING_IDENTIFIER)).toBe(false);
  });
});

describe('nextMorningAt', () => {
  it('hoje, se o horário ainda não passou', () => {
    // 10:00 local, alvo 11:30 local de hoje = 14:30 UTC.
    expect(nextMorningAt(NOW, 11, 30, BRT)).toBe(Date.UTC(2026, 11, 17, 14, 30));
  });

  it('amanhã, se o horário já passou', () => {
    expect(nextMorningAt(NOW, 8, 0, BRT)).toBe(Date.UTC(2026, 11, 18, 11, 0));
  });

  it('amanhã, se é exatamente agora', () => {
    expect(nextMorningAt(NOW, 10, 0, BRT)).toBe(Date.UTC(2026, 11, 18, 13, 0));
  });

  it('usa o dia local, não o dia UTC', () => {
    // 22:30 local de 17/12 = 01:30 UTC de 18/12. Próximo 8h local = 18/12 11:00 UTC.
    const late = Date.UTC(2026, 11, 18, 1, 30);
    expect(nextMorningAt(late, 8, 0, BRT)).toBe(Date.UTC(2026, 11, 18, 11, 0));
  });
});

describe('formatTime', () => {
  it('preenche com zero', () => {
    expect(formatTime(8, 5)).toBe('08:05');
    expect(formatTime(23, 59)).toBe('23:59');
  });
});

describe('stepHour e stepMinute', () => {
  it('a hora dá a volta no dia', () => {
    expect(stepHour(23, 1)).toBe(0);
    expect(stepHour(0, -1)).toBe(23);
    expect(stepHour(8, 1)).toBe(9);
  });

  it('o minuto anda de 5 em 5 e dá a volta na hora', () => {
    expect(stepMinute(0, 1, 5)).toBe(5);
    expect(stepMinute(55, 1, 5)).toBe(0);
    expect(stepMinute(0, -1, 5)).toBe(55);
  });

  it('fora do passo, encosta no múltiplo na direção pedida', () => {
    expect(stepMinute(7, 1, 5)).toBe(10);
    expect(stepMinute(7, -1, 5)).toBe(5);
    expect(stepMinute(58, 1, 5)).toBe(0);
  });
});
