import {
  ARCHIVE_REASON_MIN_LENGTH,
  archiveOverdue,
  canDelete,
  canEdit,
  completeTask,
  DRAFT_WINDOW_MS,
  hasDebt,
  isOverdue,
  rescheduleTask,
  taskPhase,
  type Result,
  type Task,
  TASK_DEFAULTS,
} from './index';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

const created = Date.UTC(2026, 11, 17, 13, 0); // 10:00 em Brasília
const due = Date.UTC(2026, 11, 17, 20, 0); // 17:00 em Brasília

function task(overrides: Partial<Task> = {}): Task {
  return {
    ...TASK_DEFAULTS,
    plannedAt: due,
    id: 't1',
    title: 'Mandar o relatório',
    kind: 'timed',
    dueAt: due,
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: created,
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

const done = task({ status: 'done', doneAt: created + 2 * HOUR });
const archived = task({
  status: 'archived',
  archivedAt: due + HOUR,
  archiveReason: 'x'.repeat(ARCHIVE_REASON_MIN_LENGTH),
});

describe('taskPhase e trava de 1h', () => {
  it('é rascunho logo ao criar', () => {
    expect(taskPhase(task(), created)).toBe('draft');
  });

  it('com 59min59s ainda é rascunho', () => {
    expect(taskPhase(task(), created + 59 * MIN + 59 * 1000)).toBe('draft');
    expect(taskPhase(task(), created + DRAFT_WINDOW_MS - 1)).toBe('draft');
  });

  it('com 1h em ponto já travou', () => {
    expect(taskPhase(task(), created + HOUR)).toBe('locked');
  });

  it('no prazo exato ainda está travada; 1 ms depois, atrasada', () => {
    expect(taskPhase(task(), due)).toBe('locked');
    expect(taskPhase(task(), due + 1)).toBe('overdue');
  });

  it('atrasada vale mesmo dentro da primeira hora (prazo editado no rascunho)', () => {
    const t = task({ dueAt: created + 10 * MIN });
    expect(taskPhase(t, created + 11 * MIN)).toBe('overdue');
  });

  it('concluída e arquivada têm fase própria em qualquer instante', () => {
    expect(taskPhase(done, created)).toBe('done');
    expect(taskPhase(done, due + HOUR)).toBe('done');
    expect(taskPhase(archived, due + 2 * HOUR)).toBe('archived');
  });

  it('atrasada é igual a isOverdue', () => {
    for (const now of [created, due, due + 1, due + HOUR]) {
      for (const t of [task(), done, archived]) {
        expect(taskPhase(t, now) === 'overdue').toBe(isOverdue(t, now));
      }
    }
  });
});

describe('canEdit e canDelete: só na primeira hora', () => {
  it('pode editar e apagar no rascunho', () => {
    expect(canEdit(task(), created + 59 * MIN)).toEqual({ ok: true, value: undefined });
    expect(canDelete(task(), created + 59 * MIN + 59 * 1000)).toEqual({
      ok: true,
      value: undefined,
    });
  });

  it('não pode editar nem apagar tarefa travada', () => {
    expect(error(canDelete(task(), created + HOUR))).toBe(
      'A tarefa já travou (passou 1 hora desde a criação) e não dá mais para apagar.',
    );
    expect(error(canEdit(task(), created + HOUR))).toContain('não dá mais para editar');
  });

  it('não pode apagar tarefa atrasada (fugir da dívida)', () => {
    expect(error(canDelete(task(), due + 1))).toBe(
      'A tarefa está atrasada e não dá mais para apagar: conclua ou arquive com justificativa.',
    );
    expect(canEdit(task(), due + 1).ok).toBe(false);
  });

  it('não pode apagar nem editar concluída ou arquivada', () => {
    expect(error(canDelete(done, created + 10 * MIN))).toBe(
      'A tarefa já foi concluída e não dá mais para apagar.',
    );
    expect(error(canEdit(archived, due + 2 * HOUR))).toBe(
      'A tarefa foi arquivada e não dá mais para editar.',
    );
  });
});

describe('completeTask', () => {
  it.each([
    ['rascunho', created + 5 * MIN],
    ['travada', created + 2 * HOUR],
    ['atrasada', due + 3 * HOUR],
  ])('conclui tarefa %s', (_, now) => {
    const original = task();
    const result = value(completeTask(original, now));
    expect(result).toEqual({ ...original, status: 'done', doneAt: now });
    expect(original.status).toBe('open'); // não muda a entrada
  });

  it('conclusão atrasada guarda a hora real e sai da fase atrasada', () => {
    const now = due + 3 * HOUR;
    const result = value(completeTask(task(), now));
    expect(result.doneAt).toBeGreaterThan(result.dueAt ?? Infinity);
    expect(taskPhase(result, now)).toBe('done');
  });

  it('recusa concluir de novo ou concluir arquivada', () => {
    expect(error(completeTask(done, due))).toBe('A tarefa já foi concluída.');
    expect(error(completeTask(archived, due + 2 * HOUR))).toBe(
      'A tarefa foi arquivada e não pode ser concluída.',
    );
  });
});

describe('archiveOverdue', () => {
  const now = due + HOUR;
  const reason50 = 'Fiquei doente e passei o dia inteiro sem conseguir';
  const reason49 = reason50.slice(0, 49);

  it('as justificativas de teste têm o tamanho certo', () => {
    expect(reason50).toHaveLength(50);
    expect(reason49).toHaveLength(49);
  });

  it('arquiva atrasada com 50 caracteres', () => {
    const result = value(archiveOverdue(task(), reason50, now));
    expect(result).toEqual({
      ...task(),
      status: 'archived',
      archivedAt: now,
      archiveReason: reason50,
    });
    expect(taskPhase(result, now)).toBe('archived');
  });

  it('recusa 49 caracteres e diz quanto falta', () => {
    expect(error(archiveOverdue(task(), reason49, now))).toBe(
      'A justificativa precisa de pelo menos 50 caracteres (faltam 1).',
    );
  });

  it('não conta espaços nas pontas e guarda a justificativa sem eles', () => {
    expect(archiveOverdue(task(), `   ${reason49}   `, now).ok).toBe(false);
    expect(archiveOverdue(task(), `\n${reason49}\t\t`, now).ok).toBe(false);
    const result = value(archiveOverdue(task(), `   ${reason50}  \n`, now));
    expect(result.archiveReason).toBe(reason50);
  });

  it('justificativa vazia mostra quantos faltam', () => {
    expect(error(archiveOverdue(task(), '    ', now))).toContain('(faltam 50)');
  });

  it('conta emoji como um caractere', () => {
    const withEmoji = `${'a'.repeat(49)}😀`;
    expect(withEmoji).toHaveLength(51); // em unidades UTF-16
    expect(archiveOverdue(task(), withEmoji, now).ok).toBe(true);
    expect(archiveOverdue(task(), `${'a'.repeat(48)}😀`, now).ok).toBe(false);
  });

  it('recusa arquivar antes de vencer (rascunho, travada ou no prazo exato)', () => {
    const message = 'Só dá para arquivar tarefa atrasada. Antes do prazo, conclua.';
    expect(error(archiveOverdue(task(), reason50, created))).toBe(message);
    expect(error(archiveOverdue(task(), reason50, created + 2 * HOUR))).toBe(message);
    expect(error(archiveOverdue(task(), reason50, due))).toBe(message);
  });

  it('recusa arquivar concluída ou já arquivada', () => {
    expect(error(archiveOverdue(done, reason50, now))).toBe('A tarefa já foi concluída.');
    expect(error(archiveOverdue(archived, reason50, now))).toBe('A tarefa já foi arquivada.');
  });
});

describe('rescheduleTask', () => {
  const locked = created + 2 * HOUR;

  it('reagenda tarefa travada antes de vencer', () => {
    const result = value(rescheduleTask(task(), due + HOUR, locked));
    // A data planejada acompanha o prazo quando eram o mesmo instante.
    expect(result).toEqual({ ...task(), dueAt: due + HOUR, plannedAt: due + HOUR, reschedules: 1 });
  });

  it('reagenda no último milissegundo do prazo', () => {
    expect(rescheduleTask(task(), due + HOUR, due).ok).toBe(true);
  });

  it('só uma vez', () => {
    const once = value(rescheduleTask(task(), due + HOUR, locked));
    expect(error(rescheduleTask(once, due + 2 * HOUR, locked))).toBe(
      'Esta tarefa já usou o reagendamento permitido (no máximo 1).',
    );
  });

  it('recusa depois de vencer', () => {
    expect(error(rescheduleTask(task(), due + 5 * HOUR, due + 1))).toBe(
      'A tarefa já venceu e não pode ser reagendada: conclua ou arquive.',
    );
  });

  it('recusa no rascunho (edita o prazo)', () => {
    expect(error(rescheduleTask(task(), due + HOUR, created + 30 * MIN))).toBe(
      'No rascunho (primeira hora) não precisa reagendar: edite o prazo.',
    );
  });

  it('novo prazo precisa ser depois do atual', () => {
    const message = 'O novo prazo precisa ser depois do prazo atual.';
    expect(error(rescheduleTask(task(), due, locked))).toBe(message);
    expect(error(rescheduleTask(task(), due - HOUR, locked))).toBe(message);
    expect(rescheduleTask(task(), due + 1, locked).ok).toBe(true);
  });

  it('recusa prazo inválido', () => {
    expect(error(rescheduleTask(task(), Number.NaN, locked))).toBe(
      'Escolha um horário válido para o novo prazo.',
    );
  });

  it('recusa concluída ou arquivada', () => {
    expect(error(rescheduleTask(done, due + HOUR, locked))).toBe('A tarefa já foi concluída.');
    expect(error(rescheduleTask(archived, due + 3 * HOUR, due + 2 * HOUR))).toBe(
      'A tarefa foi arquivada.',
    );
  });

  it('a tarefa reagendada só vence no novo prazo', () => {
    const moved = value(rescheduleTask(task(), due + HOUR, locked));
    expect(taskPhase(moved, due + 1)).toBe('locked');
    expect(taskPhase(moved, due + HOUR + 1)).toBe('overdue');
  });
});

describe('hasDebt', () => {
  it('sem tarefas, sem dívida', () => {
    expect(hasDebt([], due + HOUR)).toBe(false);
  });

  it('tarefa vencida gera dívida; no prazo exato ainda não', () => {
    expect(hasDebt([task()], due)).toBe(false);
    expect(hasDebt([task()], due + 1)).toBe(true);
  });

  it('uma atrasada entre várias já basta (um degrau só)', () => {
    const tasks = [task({ id: 'a', dueAt: due + 5 * HOUR }), task({ id: 'b' }), done];
    expect(hasDebt(tasks, due + 1)).toBe(true);
  });

  it('concluir ou arquivar limpa a dívida', () => {
    const now = due + HOUR;
    const completed = value(completeTask(task(), now));
    expect(hasDebt([completed], now)).toBe(false);
    const filed = value(archiveOverdue(task(), 'y'.repeat(ARCHIVE_REASON_MIN_LENGTH), now));
    expect(hasDebt([filed], now)).toBe(false);
  });

  it('só limpa quando todas as atrasadas saem', () => {
    const now = due + HOUR;
    const a = task({ id: 'a' });
    const b = task({ id: 'b', dueAt: due - HOUR });
    expect(hasDebt([value(completeTask(a, now)), b], now)).toBe(true);
    expect(hasDebt([value(completeTask(a, now)), value(completeTask(b, now))], now)).toBe(false);
  });
});
