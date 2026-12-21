import { TASK_DEFAULTS, type Task } from '@/core/rules-engine';

import {
  formatTime,
  isTaskReminderIdentifier,
  MAX_TASK_REMINDERS,
  MORNING_IDENTIFIER,
  nextMorningAt,
  planMorningSecond,
  planTaskReminders,
  stepHour,
  stepMinute,
  taskReminderIdentifier,
} from './schedule';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const BRT = -180; // Brasília

// 17/12/2026 10:00 em Brasília = 13:00 UTC.
const NOW = Date.UTC(2026, 11, 17, 13, 0);

const OPTS = { utcOffset: BRT };
const task = (id: string, dueAt: number | null, patch: Partial<Task> = {}): Task => ({
  ...TASK_DEFAULTS,
  id,
  title: `Tarefa ${id}`,
  kind: 'timed',
  dueAt,
  status: 'open',
  doneAt: null,
  archivedAt: null,
  archiveReason: null,
  reschedules: 0,
  createdAt: NOW - 24 * HOUR,
  ...patch,
});

describe('planTaskReminders', () => {
  it('agenda 1h e 15 min antes, avisando que os vídeos curtos trancam', () => {
    const plan = planTaskReminders([task('a', NOW + 3 * HOUR)], NOW, OPTS);
    expect(plan.map((p) => p.fireAt)).toEqual([NOW + 2 * HOUR, NOW + 3 * HOUR - 15 * MIN]);
    expect(plan[0].body).toBe(
      'Vence em 1 hora: Tarefa a. Se vencer, Reels, Shorts, TikTok e Kwai trancam.',
    );
    expect(plan[1].body).toContain('Vence em 15 minutos');
    expect(plan.every((p) => p.taskId === 'a' && p.channel === 'tasks')).toBe(true);
  });

  it('tarefa sem data não avisa (não cobra)', () => {
    expect(planTaskReminders([task('sd', null)], NOW, OPTS)).toEqual([]);
  });

  it('passo de tarefa aberta não avisa; passo de pai fechado avisa como tarefa comum', () => {
    const parent = task('p', NOW + 5 * HOUR);
    const step = task('s', NOW + 5 * HOUR, { parentId: 'p' });
    expect(planTaskReminders([parent, step], NOW, OPTS).every((p) => p.taskId === 'p')).toBe(true);
    const orphan = task('o', NOW + 5 * HOUR, { parentId: 'fechada' });
    expect(planTaskReminders([orphan], NOW, OPTS).length).toBeGreaterThan(0);
  });

  it('pula os avisos que já passaram', () => {
    const plan = planTaskReminders([task('a', NOW + 30 * MIN)], NOW, OPTS);
    expect(plan).toHaveLength(1);
    expect(plan[0].fireAt).toBe(NOW + 15 * MIN);
  });

  it('não agenda aviso exatamente em now', () => {
    expect(planTaskReminders([task('a', NOW + 15 * MIN)], NOW, OPTS)).toEqual([]);
  });

  it('ignora tarefas atrasadas, concluídas e arquivadas', () => {
    const plan = planTaskReminders(
      [
        task('atrasada', NOW - HOUR),
        task('feita', NOW + 5 * HOUR, { status: 'done' }),
        task('arquivada', NOW + 5 * HOUR, { status: 'archived' }),
      ],
      NOW,
      { ...OPTS, urgentP1Enabled: true },
    );
    expect(plan).toEqual([]);
  });

  it('ordena pelo horário entre várias tarefas', () => {
    const plan = planTaskReminders(
      [task('b', NOW + 5 * HOUR), task('a', NOW + 2 * HOUR)],
      NOW,
      OPTS,
    );
    expect(plan.map((p) => p.identifier)).toEqual([
      'task-reminder:a:60',
      'task-reminder:a:15',
      'task-reminder:b:60',
      'task-reminder:b:15',
    ]);
  });

  it(`limita a ${MAX_TASK_REMINDERS} avisos, ficando os mais próximos`, () => {
    const tasks = Array.from({ length: 80 }, (_, i) => task(`t${i}`, NOW + (i + 2) * HOUR));
    const plan = planTaskReminders(tasks, NOW, OPTS);
    expect(plan).toHaveLength(MAX_TASK_REMINDERS);
    expect(plan[0].taskId).toBe('t0');
    expect(plan.some((p) => p.taskId === 't79')).toBe(false);
  });

  it('fim do dia: aviso às 21h locais do dia do prazo', () => {
    // Prazo 17/12 23:59 local = 18/12 02:59 UTC. 21h local = 18/12 00:00 UTC.
    const due = Date.UTC(2026, 11, 18, 2, 59);
    const plan = planTaskReminders([task('e', due, { kind: 'end_of_day' })], NOW, OPTS);
    const eod = plan.find((p) => p.identifier === 'task-reminder:e:eod');
    expect(eod?.fireAt).toBe(Date.UTC(2026, 11, 18, 0, 0));
    expect(eod?.body).toContain('Reels, Shorts, TikTok e Kwai trancam');
  });

  it('fim do dia: não agenda as 21h se já passaram, nem desligado, nem em tarefa com horário', () => {
    const due = Date.UTC(2026, 11, 18, 2, 59);
    const late = Date.UTC(2026, 11, 18, 0, 30);
    const eodId = 'task-reminder:e:eod';
    const ids = (plan: { identifier: string }[]) => plan.map((p) => p.identifier);
    const endOfDay = task('e', due, { kind: 'end_of_day' });
    expect(ids(planTaskReminders([endOfDay], late, OPTS))).not.toContain(eodId);
    expect(
      ids(planTaskReminders([endOfDay], NOW, { ...OPTS, endOfDayEnabled: false })),
    ).not.toContain(eodId);
    expect(ids(planTaskReminders([task('e', due)], NOW, OPTS))).not.toContain(eodId);
  });

  it('lembrete urgente: só P1, só se ligado, 5 min antes, no canal urgente', () => {
    const p1 = task('u', NOW + 3 * HOUR, { priority: 1 });
    const p2 = task('v', NOW + 3 * HOUR, { priority: 2 });
    const off = planTaskReminders([p1, p2], NOW, OPTS);
    expect(off.some((p) => p.channel === 'urgent')).toBe(false);
    const on = planTaskReminders([p1, p2], NOW, { ...OPTS, urgentP1Enabled: true });
    const urgent = on.filter((p) => p.channel === 'urgent');
    expect(urgent).toHaveLength(1);
    expect(urgent[0].taskId).toBe('u');
    expect(urgent[0].fireAt).toBe(NOW + 3 * HOUR - 5 * MIN);
  });
});

describe('planMorningSecond', () => {
  // NOW = 10h local de 17/12; o próximo 10h é amanhã, às 13:00 UTC.
  const tomorrow10 = Date.UTC(2026, 11, 18, 13, 0);
  const at = (h: number) => Date.UTC(2026, 11, 17, h + 3, 0); // hora local de 17/12

  it('antes das 10h e sem tarefa criada hoje: agenda as 10h de hoje', () => {
    expect(planMorningSecond([], at(7), 8, 0, BRT)).toBe(at(10));
  });

  it('já criou tarefa hoje: pula pra amanhã', () => {
    expect(planMorningSecond([{ createdAt: at(8) }], at(9), 8, 0, BRT)).toBe(tomorrow10);
  });

  it('tarefa de ontem não conta como planejada hoje', () => {
    expect(planMorningSecond([{ createdAt: at(8) - DAY }], at(9), 8, 0, BRT)).toBe(at(10));
  });

  it('depois das 10h: agenda amanhã', () => {
    expect(planMorningSecond([], at(15), 8, 0, BRT)).toBe(tomorrow10);
  });

  it('aviso da manhã às 10h ou depois: não tem segundo aviso', () => {
    expect(planMorningSecond([], at(7), 10, 0, BRT)).toBeNull();
    expect(planMorningSecond([], at(7), 11, 30, BRT)).toBeNull();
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

describe('lembrete próprio da tarefa', () => {
  const due = NOW + 3 * DAY;
  const own = (patch: Partial<Task> = {}) =>
    task('o', due, { reminderOffsetMin: 24 * 60, priority: 4, ...patch });

  it('agenda 1 dia antes do prazo, junto dos avisos automáticos', () => {
    const plan = planTaskReminders([own()], NOW, OPTS);
    const mine = plan.find((p) => p.identifier.endsWith(':own'));
    expect(mine).toMatchObject({ fireAt: due - DAY, channel: 'tasks', own: true });
    expect(plan.filter((p) => !p.own)).toHaveLength(2 + 0); // 1h e 15 min (timed, sem 21h)
  });

  it('na hora = no prazo', () => {
    const plan = planTaskReminders([own({ reminderOffsetMin: 0 })], NOW, OPTS);
    expect(plan.find((p) => p.own)?.fireAt).toBe(due);
  });

  it('sem lembrete próprio, nada muda', () => {
    expect(
      planTaskReminders([own({ reminderOffsetMin: null })], NOW, OPTS).some((p) => p.own),
    ).toBe(false);
  });

  it('não duplica quando coincide com o aviso automático de 1h', () => {
    const plan = planTaskReminders([own({ reminderOffsetMin: 60 })], NOW, OPTS);
    expect(plan.some((p) => p.own)).toBe(false);
  });

  it('com os automáticos desligados, sobra só o lembrete próprio', () => {
    const plan = planTaskReminders([own({ reminderOffsetMin: 60 })], NOW, {
      ...OPTS,
      autoEnabled: false,
    });
    expect(plan.map((p) => p.identifier)).toEqual([`task-reminder:o:own`]);
  });

  it('P1 usa o canal urgente; sem tarefa que cobra ou no passado, não agenda', () => {
    const p1 = planTaskReminders([own({ priority: 1 })], NOW, OPTS).find((p) => p.own);
    expect(p1?.channel).toBe('urgent');
    expect(planTaskReminders([own({ status: 'done', doneAt: NOW })], NOW, OPTS)).toEqual([]);
    expect(planTaskReminders([own({ dueAt: NOW + HOUR })], NOW, OPTS).some((p) => p.own)).toBe(
      false,
    );
  });
});
