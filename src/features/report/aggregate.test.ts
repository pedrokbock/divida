import { isOverdue, TASK_DEFAULTS, type Task } from '@/core/rules-engine';

import {
  buildReport,
  compare,
  debtMs,
  guardOffIntervals,
  overdueInterval,
  unionLength,
  type ReportGuardEvent,
  type ReportInput,
  type ReportUsageRow,
} from './aggregate';
import { REPORT_APPS } from './apps';
import { resolvePeriod, type Range } from './period';

const BRT = -180;
const MIN = 60_000;
const HOUR = 60 * MIN;
const brt = (y: number, mo: number, d: number, h = 0, mi = 0) =>
  Date.UTC(y, mo - 1, d, h, mi) + 180 * MIN;

// Semana de 14 a 20/12/2026 (segunda a domingo).
const WEEK: Range = { from: brt(2026, 12, 14), to: brt(2026, 12, 21) };

let seq = 0;
// (Tarefa sem data e passos de outra tarefa ficam fora das dívidas do relatório: testes no fim.)
function task(patch: Partial<Task> & { dueAt: number }): Task {
  seq += 1;
  return {
    ...TASK_DEFAULTS,
    id: `t${seq}`,
    title: `Tarefa ${seq}`,
    kind: 'timed',
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: patch.dueAt - 2 * HOUR,
    ...patch,
  };
}

const ev = (type: string, at: number, meta: object | null = null): ReportGuardEvent => ({
  type,
  at,
  meta: meta === null ? null : JSON.stringify(meta),
});

function input(patch: Partial<ReportInput>): ReportInput {
  return { range: WEEK, offset: BRT, tasks: [], guardEvents: [], usage: [], ...patch };
}

describe('unionLength', () => {
  it('junta sobreposições, corta no intervalo e ignora vazios', () => {
    const r = { from: 10, to: 100 };
    expect(unionLength([], r)).toBe(0);
    expect(unionLength([[0, 20]], r)).toBe(10);
    expect(
      unionLength(
        [
          [20, 40],
          [30, 50],
          [50, 60],
          [70, 80],
        ],
        r,
      ),
    ).toBe(50);
    expect(unionLength([[90, Number.POSITIVE_INFINITY]], r)).toBe(10);
    expect(
      unionLength(
        [
          [200, 300],
          [5, 8],
        ],
        r,
      ),
    ).toBe(0);
    // Ordem de entrada não importa; contido dentro de outro conta uma vez.
    expect(
      unionLength(
        [
          [40, 45],
          [20, 60],
        ],
        r,
      ),
    ).toBe(40);
  });
});

describe('dívida: intervalos de atraso', () => {
  it('aberta e vencida: atrasada até o fim', () => {
    const t = task({ dueAt: brt(2026, 12, 20, 12) });
    expect(overdueInterval(t)).toEqual([t.dueAt, Number.POSITIVE_INFINITY]);
    expect(debtMs([t], WEEK)).toBe(12 * HOUR);
  });

  it('concluída no prazo nunca deve', () => {
    const t = task({ dueAt: brt(2026, 12, 15, 12), status: 'done', doneAt: brt(2026, 12, 15, 11) });
    expect(overdueInterval(t)).toBeNull();
    expect(debtMs([t], WEEK)).toBe(0);
  });

  it('concluída com atraso deve do vencimento até a conclusão', () => {
    const t = task({ dueAt: brt(2026, 12, 15, 12), status: 'done', doneAt: brt(2026, 12, 15, 15) });
    expect(debtMs([t], WEEK)).toBe(3 * HOUR);
  });

  it('arquivada deve até o arquivamento', () => {
    const t = task({
      dueAt: brt(2026, 12, 16, 23, 59),
      status: 'archived',
      archivedAt: brt(2026, 12, 17, 8, 59),
    });
    expect(debtMs([t], WEEK)).toBe(9 * HOUR);
  });

  it('duas dívidas ao mesmo tempo contam o tempo uma vez só', () => {
    const a = task({ dueAt: brt(2026, 12, 15, 10), status: 'done', doneAt: brt(2026, 12, 15, 14) });
    const b = task({ dueAt: brt(2026, 12, 15, 12), status: 'done', doneAt: brt(2026, 12, 15, 16) });
    expect(debtMs([a, b], WEEK)).toBe(6 * HOUR);
  });

  it('dívida que começou antes da semana conta só a parte de dentro', () => {
    const t = task({ dueAt: brt(2026, 12, 13, 20), status: 'done', doneAt: brt(2026, 12, 14, 2) });
    expect(debtMs([t], WEEK)).toBe(2 * HOUR);
  });

  it('dívida que passa do fim da semana corta no domingo à meia-noite', () => {
    const t = task({ dueAt: brt(2026, 12, 20, 22), status: 'done', doneAt: brt(2026, 12, 21, 3) });
    expect(debtMs([t], WEEK)).toBe(2 * HOUR);
  });

  it('concluída sem data registrada não conta', () => {
    const t = task({ dueAt: brt(2026, 12, 15, 12), status: 'done', doneAt: null });
    expect(overdueInterval(t)).toBeNull();
  });

  it('bate com o isOverdue do rules-engine em vários instantes', () => {
    const tasks = [
      task({ dueAt: brt(2026, 12, 15, 12), status: 'done', doneAt: brt(2026, 12, 15, 18) }),
      task({ dueAt: brt(2026, 12, 16, 9), status: 'archived', archivedAt: brt(2026, 12, 17, 9) }),
      task({ dueAt: brt(2026, 12, 18, 23, 59) }),
    ];
    for (let at = WEEK.from; at < WEEK.to; at += 37 * MIN) {
      // isOverdue olha o estado atual da tarefa; reconstrói o estado naquele instante.
      const anyOverdue = tasks.some((t) => {
        const resolvedAt = t.status === 'done' ? t.doneAt : t.archivedAt;
        const stillOpen = resolvedAt === null || at < resolvedAt;
        return isOverdue({ status: stillOpen ? 'open' : t.status, dueAt: t.dueAt }, at);
      });
      const inDebt = debtMs(tasks, { from: at, to: at + 1 }) === 1;
      expect(inDebt).toBe(anyOverdue);
    }
  });
});

describe('bloqueio desligado', () => {
  it('service_stopped até o próximo service_started', () => {
    const events = [
      ev('service_stopped', brt(2026, 12, 15, 10)),
      ev('service_started', brt(2026, 12, 15, 13)),
    ];
    expect(unionLength(guardOffIntervals(events, WEEK.to), WEEK)).toBe(3 * HOUR);
  });

  it('parado e nunca religado: desligado até o fim do intervalo', () => {
    const events = [ev('service_stopped', brt(2026, 12, 20, 20))];
    expect(unionLength(guardOffIntervals(events, WEEK.to), WEEK)).toBe(4 * HOUR);
  });

  it('parado antes da semana: começa a semana desligado', () => {
    const events = [
      ev('service_stopped', brt(2026, 12, 10)),
      ev('service_started', brt(2026, 12, 14, 5)),
    ];
    expect(unionLength(guardOffIntervals(events, WEEK.to), WEEK)).toBe(5 * HOUR);
  });

  it('permissão revogada (guard_off/guard_on) conta como desligado', () => {
    const events = [
      ev('guard_off', brt(2026, 12, 15, 10), { cause: 'permission_usageAccess' }),
      ev('guard_on', brt(2026, 12, 15, 12), { cause: 'permission_usageAccess' }),
    ];
    expect(unionLength(guardOffIntervals(events, WEEK.to), WEEK)).toBe(2 * HOUR);
  });

  it('serviço parado e permissão revogada ao mesmo tempo não somam em dobro', () => {
    const events = [
      ev('service_stopped', brt(2026, 12, 15, 10)),
      ev('guard_off', brt(2026, 12, 15, 11), { cause: 'permission_overlay' }),
      ev('service_started', brt(2026, 12, 15, 12)),
      ev('guard_on', brt(2026, 12, 15, 13), { cause: 'permission_overlay' }),
    ];
    expect(unionLength(guardOffIntervals(events, WEEK.to), WEEK)).toBe(3 * HOUR);
  });

  it('morreu sem avisar: conta da última batida até religar', () => {
    const events = [
      ev('service_started', brt(2026, 12, 16, 8), {
        sdk: 36,
        recovered: true,
        lastHeartbeat: brt(2026, 12, 16, 6),
        gapMs: 2 * HOUR,
      }),
    ];
    expect(unionLength(guardOffIntervals(events, WEEK.to), WEEK)).toBe(2 * HOUR);
  });

  it('várias paradas seguidas (falha ao iniciar) não somam em dobro', () => {
    const events = [
      ev('service_stopped', brt(2026, 12, 15, 10), { reason: 'destroyed' }),
      ev('service_stopped', brt(2026, 12, 15, 11), { reason: 'start_not_allowed' }),
      ev('service_started', brt(2026, 12, 15, 12), {
        recovered: true,
        lastHeartbeat: brt(2026, 12, 15, 9),
      }),
    ];
    expect(unionLength(guardOffIntervals(events, WEEK.to), WEEK)).toBe(2 * HOUR);
  });

  it('meta inválida ou sem recovered não inventa intervalo', () => {
    const events = [
      { type: 'service_started', at: brt(2026, 12, 15), meta: '{quebrado' },
      ev('service_started', brt(2026, 12, 16), { lastHeartbeat: brt(2026, 12, 15) }),
    ];
    expect(guardOffIntervals(events, WEEK.to)).toEqual([]);
  });

  it('eventos fora de ordem são ordenados', () => {
    const events = [
      ev('service_started', brt(2026, 12, 15, 13)),
      ev('service_stopped', brt(2026, 12, 15, 10)),
    ];
    expect(unionLength(guardOffIntervals(events, WEEK.to), WEEK)).toBe(3 * HOUR);
  });
});

describe('buildReport', () => {
  it('relatório vazio', () => {
    const r = buildReport(input({}));
    expect(r.screenTime.totalMs).toBe(0);
    expect(r.screenTime.daysWithData).toBe(0);
    expect(r.screenTime.daysInRange).toBe(7);
    expect(r.screenTime.apps.map((a) => a.key)).toEqual(['tiktok', 'kwai', 'instagram', 'youtube']);
    expect(r.avoided).toEqual({
      blockedApp: 0,
      blockedContent: 0,
      frictionBack: 0,
      total: 0,
      frictionContinued: 0,
    });
    expect(r.debts.debtMs).toBe(0);
    expect(r.health.guardOffMs).toBe(0);
  });

  it('tempo de tela soma só os dias da semana e só os apps do relatório', () => {
    const pkg = (key: string) => REPORT_APPS.find((a) => a.key === key)!.package;
    const usage: ReportUsageRow[] = [
      { day: '2026-12-13', package: pkg('tiktok'), foregroundMs: 99 * HOUR, opens: 99 }, // domingo anterior
      { day: '2026-12-14', package: pkg('tiktok'), foregroundMs: HOUR, opens: 3 },
      { day: '2026-12-20', package: pkg('tiktok'), foregroundMs: 30 * MIN, opens: 2 },
      { day: '2026-12-15', package: pkg('instagram'), foregroundMs: 2 * HOUR, opens: 10 },
      { day: '2026-12-15', package: 'com.whatsapp', foregroundMs: 5 * HOUR, opens: 50 },
      { day: '2026-12-21', package: pkg('youtube'), foregroundMs: 9 * HOUR, opens: 9 }, // segunda seguinte
    ];
    const r = buildReport(input({ usage }));
    const by = Object.fromEntries(r.screenTime.apps.map((a) => [a.key, a]));
    expect(by.tiktok).toMatchObject({ foregroundMs: 90 * MIN, opens: 5 });
    expect(by.instagram).toMatchObject({ foregroundMs: 2 * HOUR, opens: 10 });
    expect(by.youtube.foregroundMs).toBe(0);
    expect(r.screenTime.totalMs).toBe(3.5 * HOUR);
    expect(r.screenTime.daysWithData).toBe(3);
  });

  it('aberturas evitadas e atrito, só dentro do intervalo', () => {
    const guardEvents = [
      ev('blocked_app', brt(2026, 12, 14, 0, 0)), // segunda 00h00: dentro
      ev('blocked_app', brt(2026, 12, 15, 9)),
      ev('blocked_content', brt(2026, 12, 16, 9)),
      ev('friction_back', brt(2026, 12, 17, 9)),
      ev('friction_back', brt(2026, 12, 17, 10)),
      ev('friction_continued', brt(2026, 12, 17, 11)),
      ev('blocked_app', brt(2026, 12, 13, 23, 59)), // domingo anterior: fora
      ev('blocked_app', brt(2026, 12, 21)), // segunda seguinte 00h00: fora
      ev('accessibility_seen', brt(2026, 12, 15)),
    ];
    const r = buildReport(input({ guardEvents }));
    expect(r.avoided).toEqual({
      blockedApp: 2,
      blockedContent: 1,
      frictionBack: 2,
      total: 5,
      frictionContinued: 1,
    });
  });

  it('dívidas: vencidas, concluídas no prazo, pagas com atraso e arquivadas', () => {
    const tasks = [
      // Venceu na semana e foi paga com atraso na semana.
      task({ dueAt: brt(2026, 12, 15, 12), status: 'done', doneAt: brt(2026, 12, 15, 14) }),
      // Concluída no prazo na semana (não venceu).
      task({ dueAt: brt(2026, 12, 16, 23, 59), status: 'done', doneAt: brt(2026, 12, 16, 20) }),
      // Venceu na semana e foi arquivada na semana.
      task({
        dueAt: brt(2026, 12, 17, 23, 59),
        status: 'archived',
        archivedAt: brt(2026, 12, 18, 9),
        archiveReason: 'x'.repeat(50),
      }),
      // Venceu na semana e segue aberta.
      task({ dueAt: brt(2026, 12, 19, 10) }),
      // Venceu na semana anterior, paga nesta: conta como paga, não como vencida.
      task({ dueAt: brt(2026, 12, 12, 10), status: 'done', doneAt: brt(2026, 12, 14, 10) }),
      // Ainda não venceu (semana que vem).
      task({ dueAt: brt(2026, 12, 22, 10) }),
    ];
    const r = buildReport(input({ tasks }));
    expect(r.debts).toEqual({
      overdue: 3,
      completed: 3,
      completedOnTime: 1,
      paidLate: 2,
      archived: 1,
      // Conferido em detalhe logo abaixo.
      debtMs: expect.any(Number),
    });
    const expected =
      2 * HOUR + // 15/12 12h → 14h
      (brt(2026, 12, 18, 9) - brt(2026, 12, 17, 23, 59)) +
      (WEEK.to - brt(2026, 12, 19, 10)) + // aberta até o fim da semana
      (brt(2026, 12, 14, 10) - WEEK.from); // a da semana anterior, desde segunda 00h
    expect(r.debts.debtMs).toBe(expected);
  });

  it('tarefa sem data e passo de outra tarefa nunca foram dívida', () => {
    const parent = task({ dueAt: brt(2026, 12, 19, 10) });
    const tasks = [
      parent,
      // Passo vencido no meio da semana: só a pai cobra.
      task({ dueAt: brt(2026, 12, 15, 10), parentId: parent.id }),
      // Sem prazo: nunca atrasa.
      { ...task({ dueAt: 0 }), dueAt: null },
    ];
    const r = buildReport(input({ tasks }));
    expect(r.debts.overdue).toBe(1);
    expect(r.debts.debtMs).toBe(WEEK.to - brt(2026, 12, 19, 10));
    expect(overdueInterval(tasks[2])).toBeNull();
  });

  it('semana em andamento: vencimento depois de agora não conta como vencida', () => {
    const now = brt(2026, 12, 17, 15);
    const period = resolvePeriod('this_week', now, BRT, null)!;
    const tasks = [
      task({ dueAt: brt(2026, 12, 17, 14) }),
      task({ dueAt: brt(2026, 12, 17, 23, 59) }),
    ];
    const r = buildReport(input({ range: period.range, tasks }));
    expect(r.debts.overdue).toBe(1);
    expect(r.debts.debtMs).toBe(HOUR);
  });

  it('saúde: contagens e tempo desligado com o estado de antes do intervalo', () => {
    const guardEvents = [
      ev('service_stopped', brt(2026, 12, 13, 22)), // antes: começa desligado
      ev('service_started', brt(2026, 12, 14, 1)),
      ev('permission_missing', brt(2026, 12, 15, 9), { permission: 'usageAccess' }),
      ev('permission_missing', brt(2026, 12, 15, 10), { permission: 'overlay' }),
      ev('time_changed', brt(2026, 12, 16, 9), { kind: 'time' }),
      ev('service_stopped', brt(2026, 12, 18, 8)),
      ev('service_started', brt(2026, 12, 18, 8, 30)),
    ];
    const r = buildReport(input({ guardEvents }));
    expect(r.health).toEqual({
      guardOffMs: HOUR + 30 * MIN,
      serviceStopped: 1, // o de antes do intervalo não conta
      permissionMissing: 2,
      timeChanged: 1,
    });
  });

  it('período do contrato no meio do dia: eventos pelo instante, uso pelo dia inteiro', () => {
    const contract = { effectiveAt: brt(2026, 12, 15, 18), lockedUntil: brt(2027, 1, 5, 18) };
    const now = brt(2026, 12, 17, 12);
    const period = resolvePeriod('contract', now, BRT, contract)!;
    const r = buildReport(
      input({
        range: period.range,
        guardEvents: [
          ev('blocked_app', brt(2026, 12, 15, 17)),
          ev('blocked_app', brt(2026, 12, 15, 19)),
        ],
        usage: [
          { day: '2026-12-15', package: REPORT_APPS[0].package, foregroundMs: HOUR, opens: 1 },
          { day: '2026-12-14', package: REPORT_APPS[0].package, foregroundMs: HOUR, opens: 1 },
        ],
      }),
    );
    expect(r.avoided.blockedApp).toBe(1);
    expect(r.screenTime.totalMs).toBe(HOUR);
    expect(r.screenTime.daysInRange).toBe(3);
  });
});

describe('compare', () => {
  it('diferença e tendência', () => {
    expect(compare(5, 3)).toEqual({ diff: 2, trend: 'up' });
    expect(compare(1, 3)).toEqual({ diff: -2, trend: 'down' });
    expect(compare(3, 3)).toEqual({ diff: 0, trend: 'same' });
  });
});
