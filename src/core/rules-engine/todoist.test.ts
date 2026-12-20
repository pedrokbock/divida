// Regras do modelo no estilo Todoist (ADR 0014): sem data, data x prazo,
// desfazer, sub-tarefas, recorrência e organização.
import {
  DRAFT_WINDOW_MS,
  TASK_DEFAULTS,
  UNDO_WINDOW_MS,
  activeParentOf,
  archiveOverdue,
  canChangeProject,
  canDelete,
  canEdit,
  canSetParent,
  changePlannedAt,
  chargingTasks,
  compileTimeline,
  completeWithSteps,
  computeDueAt,
  descendantsOf,
  dueAtFor,
  firstDeadlineFor,
  giveFirstDate,
  hasDebt,
  isOverdue,
  isUndoFree,
  moveTask,
  normalizeColor,
  normalizeName,
  overdueByRecurrence,
  overdueTasks,
  plannedAtFor,
  repeatTomorrowInput,
  rescheduleTask,
  setPriority,
  stepsToReopen,
  taskPhase,
  uncompleteTask,
  type Contract,
  type Result,
  type Task,
} from './index';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const BRT = -180;
const now = Date.UTC(2026, 11, 17, 13, 0); // 10:00 em Brasília

function task(overrides: Partial<Task> = {}): Task {
  return {
    ...TASK_DEFAULTS,
    id: 't1',
    title: 'Tarefa',
    kind: 'timed',
    dueAt: now + 5 * HOUR,
    plannedAt: now + 5 * HOUR,
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: now - 2 * HOUR,
    ...overrides,
  };
}

function value<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`esperava ok, veio erro: ${result.error}`);
  return result.value;
}

function error<T>(result: Result<T>): string {
  if (result.ok) throw new Error('esperava erro, veio ok');
  return result.error;
}

const REASON = 'x'.repeat(60);

describe('tarefa sem data (dueAt nulo)', () => {
  const undated = task({ dueAt: null, plannedAt: null, createdAt: now - 30 * DAY });

  it('nunca está vencida, por mais antiga que seja', () => {
    expect(isOverdue(undated, now + 400 * DAY)).toBe(false);
    expect(taskPhase(undated, now + 400 * DAY)).toBe('undated');
  });

  it('não gera dívida', () => {
    expect(hasDebt([undated], now + 400 * DAY)).toBe(false);
    expect(overdueTasks([undated], now + 400 * DAY)).toEqual([]);
  });

  it('não entra na timeline: nem como atrasada, nem como instante futuro', () => {
    const timeline = compileTimeline([undated], [], now, 1);
    expect(timeline.entries).toHaveLength(1);
    expect(timeline.entries[0].overdue).toEqual([]);
    expect(timeline.entries[0].blockedPackages).toEqual([]);
  });

  it('edita e apaga à vontade (não há dívida pra fugir), mas não arquiva nem reagenda', () => {
    expect(canEdit(undated, now).ok).toBe(true);
    expect(canDelete(undated, now).ok).toBe(true);
    expect(archiveOverdue(undated, REASON, now).ok).toBe(false);
    expect(rescheduleTask(undated, now + DAY, now).ok).toBe(false);
  });

  it('computeDueAt de "sem data" devolve null (e ainda exige título)', () => {
    expect(value(computeDueAt({ title: 'x', kind: 'none' }, now, BRT))).toBeNull();
    expect(computeDueAt({ title: ' ', kind: 'none' }, now, BRT).ok).toBe(false);
  });

  it('repetir amanhã de tarefa sem data continua sem data', () => {
    expect(repeatTomorrowInput(undated, now, BRT)).toEqual({ title: 'Tarefa', kind: 'none' });
  });

  it('ganhar a primeira data: a data vira prazo e a tarefa passa a cobrar', () => {
    const dueAt = value(firstDeadlineFor({ kind: 'timed', dueAt: now + 30 * MIN }, now, BRT));
    const dated = value(giveFirstDate(undated, { kind: 'timed', dueAt }));
    expect(dated).toMatchObject({ dueAt, plannedAt: dueAt, kind: 'timed', reschedules: 0 });
    expect(isOverdue(dated, dueAt + 1)).toBe(true);
    expect(giveFirstDate(dated, { kind: 'timed', dueAt: dueAt + HOUR }).ok).toBe(false);
  });

  it('primeira data precisa estar no futuro, mas não precisa de 1h de folga', () => {
    expect(firstDeadlineFor({ kind: 'timed', dueAt: now - 1 }, now, BRT).ok).toBe(false);
    expect(firstDeadlineFor({ kind: 'timed', dueAt: now + 1 }, now, BRT).ok).toBe(true);
    // Já o prazo de uma tarefa nova exige mais de 1h.
    expect(dueAtFor({ kind: 'timed', dueAt: now + 30 * MIN }, now, BRT).ok).toBe(false);
  });
});

describe('fim do dia em outro dia', () => {
  it('"day" escolhe o dia do prazo (23h59 daquele dia)', () => {
    expect(value(dueAtFor({ kind: 'end_of_day', day: '2026-12-20' }, now, BRT))).toBe(
      Date.UTC(2026, 11, 21, 2, 59, 59, 999),
    );
  });

  it('dia passado e dia inválido são recusados', () => {
    expect(dueAtFor({ kind: 'end_of_day', day: '2026-12-16' }, now, BRT).ok).toBe(false);
    expect(dueAtFor({ kind: 'end_of_day', day: 'amanhã' }, now, BRT).ok).toBe(false);
  });

  it('hoje, criada depois das 23h: vale o dia seguinte (regra de sempre)', () => {
    const late = Date.UTC(2026, 11, 18, 2, 30); // 23:30 de 17/12 em Brasília
    expect(value(dueAtFor({ kind: 'end_of_day', day: '2026-12-17' }, late, BRT))).toBe(
      Date.UTC(2026, 11, 19, 2, 59, 59, 999),
    );
  });
});

describe('data planejada x prazo final', () => {
  it('a data planejada não gera dívida: passou, o prazo é que cobra', () => {
    const t = task({ plannedAt: now - DAY, dueAt: now + DAY });
    expect(isOverdue(t, now)).toBe(false);
    expect(taskPhase(t, now)).toBe('locked');
  });

  it('mudar a data planejada é livre: não conta reagendamento nem mexe no prazo', () => {
    let t = task();
    for (let i = 1; i <= 5; i++) t = value(changePlannedAt(t, now + i * DAY));
    expect(t).toMatchObject({ reschedules: 0, dueAt: now + 5 * HOUR, plannedAt: now + 5 * DAY });
    expect(value(changePlannedAt(t, null)).plannedAt).toBeNull();
  });

  it('a data planejada muda até com o prazo vencido (o prazo, não)', () => {
    const overdue = task({ dueAt: now - HOUR });
    expect(changePlannedAt(overdue, now + DAY).ok).toBe(true);
    expect(rescheduleTask(overdue, now + DAY, now).ok).toBe(false);
  });

  it('não muda a data de tarefa concluída, arquivada ou sem prazo', () => {
    expect(changePlannedAt(task({ status: 'done', doneAt: now }), now).ok).toBe(false);
    expect(changePlannedAt(task({ dueAt: null, plannedAt: null }), now).ok).toBe(false);
  });

  it('plannedAtFor: sem margem de 1h, sem regra das 23h, sem dia passado', () => {
    expect(value(plannedAtFor({ kind: 'timed', dueAt: now + 10 * MIN }, now, BRT))).toBe(
      now + 10 * MIN,
    );
    const late = Date.UTC(2026, 11, 18, 2, 30); // 23:30 de 17/12 em Brasília
    expect(value(plannedAtFor({ kind: 'end_of_day' }, late, BRT))).toBe(
      Date.UTC(2026, 11, 18, 2, 59, 59, 999),
    );
    expect(plannedAtFor({ kind: 'end_of_day', day: '2026-12-16' }, now, BRT).ok).toBe(false);
  });

  it('reagendar o prazo: 1 vez, só antes de vencer; a data planejada acompanha se era a mesma', () => {
    const t = task();
    const moved = value(rescheduleTask(t, now + 8 * HOUR, now));
    expect(moved).toMatchObject({
      dueAt: now + 8 * HOUR,
      plannedAt: now + 8 * HOUR,
      reschedules: 1,
    });
    expect(rescheduleTask(moved, now + 9 * HOUR, now).ok).toBe(false);
    // Data planejada diferente do prazo fica onde está.
    const other = task({ plannedAt: now + HOUR });
    expect(value(rescheduleTask(other, now + 8 * HOUR, now)).plannedAt).toBe(now + HOUR);
  });
});

describe('desfazer conclusão', () => {
  const done = task({ status: 'done', doneAt: now });

  it('livre por 5 minutos (UNDO_WINDOW_MS), contados da conclusão', () => {
    expect(UNDO_WINDOW_MS).toBe(5 * MIN);
    expect(isUndoFree(done, now + 5 * MIN)).toBe(true);
    expect(isUndoFree(done, now + 5 * MIN + 1)).toBe(false);
    const r = value(uncompleteTask(done, now + 2 * MIN));
    expect(r).toMatchObject({ kind: 'free', returnsDebt: false });
    expect(r.task).toMatchObject({ status: 'open', doneAt: null });
  });

  it('depois da janela, prazo no futuro: volta a aberta, sem dívida', () => {
    const r = value(uncompleteTask(done, now + 30 * MIN));
    expect(r).toMatchObject({ kind: 'late', returnsDebt: false });
    expect(taskPhase(r.task, now + 30 * MIN)).toBe('locked');
  });

  it('depois da janela, prazo vencido: a dívida volta na hora', () => {
    const t = task({ status: 'done', doneAt: now - HOUR, dueAt: now - 30 * MIN });
    const r = value(uncompleteTask(t, now));
    expect(r).toMatchObject({ kind: 'late', returnsDebt: true });
    expect(taskPhase(r.task, now)).toBe('overdue');
    expect(hasDebt([r.task], now)).toBe(true);
  });

  it('concluída atrasada e desfeita logo em seguida: continua vencida (nada de escapar da dívida)', () => {
    const t = task({ status: 'done', doneAt: now, dueAt: now - HOUR });
    const r = value(uncompleteTask(t, now + MIN));
    expect(r).toMatchObject({ kind: 'free', returnsDebt: true });
    expect(isOverdue(r.task, now + MIN)).toBe(true);
  });

  it('sem prazo, desfazer nunca devolve dívida', () => {
    const t = task({ status: 'done', doneAt: now - DAY, dueAt: null, plannedAt: null });
    expect(value(uncompleteTask(t, now)).returnsDebt).toBe(false);
  });

  it('arquivada não volta; aberta já está aberta', () => {
    expect(uncompleteTask(task({ status: 'archived', archivedAt: now }), now).ok).toBe(false);
    expect(uncompleteTask(task(), now).ok).toBe(false);
  });

  it('reabre só os passos que foram concluídos junto com a pai', () => {
    const parent = task({ id: 'p', status: 'done', doneAt: now });
    const together = task({ id: 'a', parentId: 'p', status: 'done', doneAt: now });
    const before = task({ id: 'b', parentId: 'p', status: 'done', doneAt: now - HOUR });
    expect(stepsToReopen(parent, [together, before]).map((t) => t.id)).toEqual(['a']);
  });
});

describe('sub-tarefas: só a pai cobra', () => {
  const parent = task({ id: 'p', dueAt: now + HOUR });
  const step = task({ id: 's', parentId: 'p', dueAt: now - HOUR, plannedAt: now - HOUR });

  it('passo de pai aberto nunca está vencido, nem é dívida, nem entra na timeline', () => {
    expect(isOverdue(step, now)).toBe(true); // sozinho, o passo parece vencido...
    expect(activeParentOf(step, [parent, step])?.id).toBe('p');
    expect(taskPhase(step, now, { parentActive: true })).toBe('locked'); // ...mas com pai ativo não
    expect(hasDebt([parent, step], now)).toBe(false);
    expect(chargingTasks([parent, step]).map((t) => t.id)).toEqual(['p']);
    const timeline = compileTimeline([parent, step], [], now, 1);
    expect(timeline.entries[0].overdue).toEqual([]);
    // O único instante futuro é o vencimento do pai (o do passo não conta).
    const later = compileTimeline([parent, step], [], now, 1).entries;
    expect(later.map((e) => e.at)).toEqual([now, parent.dueAt! + 1]);
  });

  it('a pai vencida é a dívida (uma só, os passos não somam)', () => {
    const late = task({ id: 'p', dueAt: now - HOUR });
    const steps = [step, task({ id: 's2', parentId: 'p', dueAt: now - 2 * HOUR })];
    expect(overdueTasks([late, ...steps], now).map((t) => t.id)).toEqual(['p']);
    expect(
      compileTimeline([late, ...steps], [], now, 1).entries[0].overdue.map((t) => t.id),
    ).toEqual(['p']);
  });

  it('filha sem pai ativo não é especial: cobra como tarefa comum', () => {
    expect(activeParentOf(step, [step])).toBeNull(); // pai apagado ou fora da lista
    expect(hasDebt([step], now)).toBe(true);
    const archivedParent = task({ id: 'p', status: 'archived', archivedAt: now });
    expect(
      hasDebt(
        [archivedParent, step].filter((t) => t.status === 'open'),
        now,
      ),
    ).toBe(true);
  });

  it('passo sem prazo nunca cobra, com ou sem pai', () => {
    expect(hasDebt([task({ dueAt: null, parentId: 'p' })], now + DAY)).toBe(false);
  });

  it('descendentes em qualquer nível', () => {
    const tasks = [
      task({ id: 'a' }),
      task({ id: 'b', parentId: 'a' }),
      task({ id: 'c', parentId: 'b' }),
      task({ id: 'x' }),
    ];
    expect(descendantsOf('a', tasks).map((t) => t.id)).toEqual(['b', 'c']);
    // Neto de pai ativo também não cobra: só a raiz.
    expect(chargingTasks(tasks).map((t) => t.id)).toEqual(['a', 'x']);
  });

  it('concluir a pai conclui os passos abertos (e só eles)', () => {
    const tasks = [
      task({ id: 'a' }),
      task({ id: 'b', parentId: 'a' }),
      task({ id: 'c', parentId: 'b' }),
      task({ id: 'd', parentId: 'a', status: 'done', doneAt: now - HOUR }),
    ];
    const r = value(completeWithSteps(tasks[0], tasks, now));
    expect(r.task).toMatchObject({ status: 'done', doneAt: now });
    expect(r.steps.map((t) => t.id)).toEqual(['b', 'c']);
    expect(r.steps.every((t) => t.doneAt === now)).toBe(true);
  });

  it('não conclui tarefa que já está fechada', () => {
    expect(completeWithSteps(task({ status: 'done', doneAt: now }), [], now).ok).toBe(false);
  });

  it('virar passo: só rascunho ou sem data; ciclo e pai fechado recusados; sair do pai sempre pode', () => {
    const open = task({ id: 'p' });
    const draft = task({ id: 'd', createdAt: now - 10 * MIN });
    const locked = task({ id: 'l' });
    const noDate = task({ id: 'n', dueAt: null, plannedAt: null });
    const all = [open, draft, locked, noDate];
    expect(canSetParent(draft, open, all, now).ok).toBe(true);
    expect(canSetParent(noDate, open, all, now).ok).toBe(true);
    expect(canSetParent(locked, open, all, now).ok).toBe(false);
    expect(canSetParent(locked, null, all, now).ok).toBe(true);
    expect(canSetParent(open, open, all, now).ok).toBe(false);
    const child = task({ id: 'c', parentId: 'p', dueAt: null, plannedAt: null });
    expect(canSetParent(open, child, [...all, child], now).ok).toBe(false);
    expect(canSetParent(draft, task({ id: 'z', status: 'done', doneAt: now }), all, now).ok).toBe(
      false,
    );
  });

  it('o prazo da tarefa travada não some virando passo (a brecha está fechada)', () => {
    const overdue = task({ id: 'o', dueAt: now - HOUR });
    expect(error(canSetParent(overdue, task({ id: 'p' }), [overdue], now))).toMatch(/travada/);
  });
});

describe('recorrência: cada ocorrência é uma dívida separada', () => {
  const contract: Contract = {
    id: 'c',
    rules: [
      {
        packageName: 'com.instagram.android',
        label: 'Instagram',
        scope: 'short_video',
        when: 'debt',
      },
    ],
    effectiveAt: now - 30 * DAY,
    lockedUntil: now - DAY,
    createdAt: now - 30 * DAY,
  };

  it('três dias sem estudar são três dívidas, e a de hoje ainda não é', () => {
    const occ = (id: string, daysAgo: number) =>
      task({
        id,
        recurrenceId: 'estudar',
        dueAt: now - daysAgo * DAY,
        plannedAt: now - daysAgo * DAY,
      });
    const tasks = [occ('d1', 3), occ('d2', 2), occ('d3', 1), occ('hoje', -0.3)];
    const grouped = overdueByRecurrence(tasks, now);
    expect(grouped.estudar.map((t) => t.id)).toEqual(['d1', 'd2', 'd3']);
    const entry = compileTimeline(tasks, [contract], now, 1).entries[0];
    expect(entry.overdue.map((t) => t.id)).toEqual(['d1', 'd2', 'd3']);
    expect(entry.blockedContent).toEqual(['instagram_reels']);
  });

  it('concluir uma ocorrência não paga as outras', () => {
    const a = task({ id: 'a', recurrenceId: 'r', dueAt: now - 2 * DAY });
    const b = task({ id: 'b', recurrenceId: 'r', dueAt: now - DAY });
    const paid = value(completeWithSteps(a, [a, b], now)).task;
    expect(overdueByRecurrence([paid, b], now).r.map((t) => t.id)).toEqual(['b']);
  });

  it('tarefa comum fica fora do agrupamento', () => {
    expect(overdueByRecurrence([task({ dueAt: now - HOUR })], now)).toEqual({});
  });
});

describe('organização', () => {
  it('prioridade P1 a P4, em qualquer tarefa aberta (inclusive travada e atrasada)', () => {
    expect(value(setPriority(task({ dueAt: now - HOUR }), 1)).priority).toBe(1);
    expect(setPriority(task(), 5).ok).toBe(false);
    expect(setPriority(task(), 0).ok).toBe(false);
    expect(setPriority(task({ status: 'done', doneAt: now }), 2).ok).toBe(false);
  });

  it('mover de projeto e seção, livre', () => {
    expect(value(moveTask(task(), 'p2', 's9'))).toMatchObject({ projectId: 'p2', sectionId: 's9' });
    expect(moveTask(task({ status: 'done', doneAt: now }), 'p2', null).ok).toBe(false);
  });

  it('nome: sem espaços sobrando, único sem olhar maiúscula ou acento, até 60 caracteres', () => {
    expect(value(normalizeName('  Saúde   e  corpo ', [], 'projeto'))).toBe('Saúde e corpo');
    expect(normalizeName('   ', [], 'projeto').ok).toBe(false);
    expect(normalizeName('saude', ['Saúde'], 'projeto').ok).toBe(false);
    expect(normalizeName('x'.repeat(61), [], 'etiqueta').ok).toBe(false);
    expect(normalizeName('x'.repeat(60), [], 'etiqueta').ok).toBe(true);
  });

  it('cor #RRGGBB', () => {
    expect(value(normalizeColor(' #AABBCC '))).toBe('#aabbcc');
    expect(normalizeColor('vermelho').ok).toBe(false);
    expect(normalizeColor('#abc').ok).toBe(false);
  });

  it('a Entrada não se renomeia nem se apaga', () => {
    expect(canChangeProject('inbox', 'apagar').ok).toBe(false);
    expect(canChangeProject('inbox', 'renomear').ok).toBe(false);
    expect(canChangeProject('p1', 'apagar').ok).toBe(true);
  });
});

describe('o que não mudou', () => {
  it('trava de 1h e arquivar com justificativa seguem valendo pra tarefa com prazo', () => {
    const t = task({ createdAt: now - DRAFT_WINDOW_MS / 2 });
    expect(taskPhase(t, now)).toBe('draft');
    expect(taskPhase(task(), now)).toBe('locked');
    const overdue = task({ dueAt: now - HOUR });
    expect(archiveOverdue(overdue, 'curta', now).ok).toBe(false);
    expect(archiveOverdue(overdue, REASON, now).ok).toBe(true);
  });
});
