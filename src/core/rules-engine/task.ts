// Regras de tarefa: vencimento, fases, edição, conclusão, arquivamento e reagendamento.
// PROJETO.md, seções 3.1 e 12. Funções puras: o instante `now` vem sempre de fora.
import { isOverdue } from './overdue';
import { localDayKey } from './routine';
import { overdueTasks } from './subtasks';
import { localParts, localToInstant } from './time';
import {
  ARCHIVE_REASON_MIN_LENGTH,
  DRAFT_WINDOW_MS,
  END_OF_DAY,
  LATE_CREATION_HOUR,
  MAX_RESCHEDULES,
  type DueInput,
  type NewTaskInput,
  type Result,
  type Task,
  type TaskPhase,
  type UtcOffsetMinutes,
} from './types';

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

function fail<T = void>(error: string): Result<T> {
  return { ok: false, error };
}

/** Fim do dia local: 23:59:59.999 (END_OF_DAY marca o minuto; vence no fim dele). */
function endOfLocalDay(year: number, month: number, day: number, offset: UtcOffsetMinutes): number {
  return localToInstant(year, month, day, END_OF_DAY.hour, END_OF_DAY.minute, 59, 999, offset);
}

/**
 * Vencimento de uma tarefa nova. Fim do dia: 23h59min59.999s local do dia de `now`;
 * se criada a partir das 23h (local), vale o fim do dia seguinte.
 * Com horário: o `dueAt` informado, que precisa ser depois de `now` + 1h de rascunho.
 * Não olha o título: serve também pra prévia do vencimento antes de digitar.
 */
export function dueAtFor(input: DueInput, now: number, offset: UtcOffsetMinutes): Result<number> {
  if (input.kind === 'end_of_day') {
    const local = localParts(now, offset);
    if (input.day !== undefined) {
      const m = DAY_PATTERN.exec(input.day);
      if (!m) return fail('Escolha um dia válido para a tarefa.');
      if (input.day < localDayKey(now, offset)) return fail('Esse dia já passou.');
      // Hoje, depois das 23h, vale a mesma regra de sempre (cai no fim do dia seguinte).
      if (input.day > localDayKey(now, offset) || local.hour < LATE_CREATION_HOUR) {
        return ok(endOfLocalDay(Number(m[1]), Number(m[2]) - 1, Number(m[3]), offset));
      }
    }
    // Criada a partir das 23h: a trava de 1h acabaria depois do vencimento, então
    // vale o fim do dia seguinte (o Date.UTC normaliza o dia 32 para o mês seguinte).
    const day = local.hour >= LATE_CREATION_HOUR ? local.day + 1 : local.day;
    return ok(endOfLocalDay(local.year, local.month, day, offset));
  }

  if (!Number.isFinite(input.dueAt)) {
    return fail('Escolha um horário válido para a tarefa.');
  }
  // O prazo precisa cair depois da primeira hora (rascunho); senão a tarefa
  // nasceria vencendo enquanto ainda pode ser apagada.
  if (input.dueAt <= now + DRAFT_WINDOW_MS) {
    return fail('O horário precisa ser pelo menos 1 hora depois de agora.');
  }
  return ok(input.dueAt);
}

/**
 * Prazo de uma tarefa nova, validando também o título (ver `dueAtFor`).
 * Tarefa sem data (`kind: 'none'`) devolve null: não tem prazo e não cobra.
 */
export function computeDueAt(
  input: NewTaskInput,
  now: number,
  offset: UtcOffsetMinutes,
): Result<number | null> {
  if (input.title.trim().length === 0) {
    return fail('A tarefa precisa de um título.');
  }
  if (input.kind === 'none') return ok(null);
  return dueAtFor(
    input.kind === 'timed'
      ? { kind: 'timed', dueAt: input.dueAt }
      : { kind: 'end_of_day', day: input.day },
    now,
    offset,
  );
}

/**
 * Primeiro prazo de uma tarefa que não tinha data (ela passa a cobrar). Como a
 * tarefa pode ter sido criada há tempo, não vale a margem da hora de rascunho:
 * basta o prazo estar no futuro. Fim do dia segue as regras de `dueAtFor`.
 */
export function firstDeadlineFor(
  input: DueInput,
  now: number,
  offset: UtcOffsetMinutes,
): Result<number> {
  if (input.kind === 'timed') {
    if (!Number.isFinite(input.dueAt) || input.dueAt <= now) {
      return fail('Escolha um horário no futuro para o prazo.');
    }
    return ok(input.dueAt);
  }
  return dueAtFor(input, now, offset);
}

/**
 * Instante da data planejada. Diferente do prazo: não tem margem da hora de
 * rascunho nem a regra das 23h (planejar "hoje" às 23h30 continua sendo hoje).
 * Fim do dia (sem horário) = 23h59min59.999s do dia (hoje ou `day`); dia passado não vale.
 */
export function plannedAtFor(
  input: DueInput,
  now: number,
  offset: UtcOffsetMinutes,
): Result<number> {
  if (input.kind === 'timed') {
    return Number.isFinite(input.dueAt) ? ok(input.dueAt) : fail('Escolha um horário válido.');
  }
  const today = localDayKey(now, offset);
  const day = input.day ?? today;
  const m = DAY_PATTERN.exec(day);
  if (!m) return fail('Escolha um dia válido.');
  if (day < today) return fail('Esse dia já passou.');
  return ok(endOfLocalDay(Number(m[1]), Number(m[2]) - 1, Number(m[3]), offset));
}

/** Contexto da fase: o que depende de outras tarefas. */
export interface PhaseOptions {
  /** A tarefa é passo de um pai aberto: não cobra, então nunca fica 'overdue'. */
  parentActive?: boolean;
}

/** Fase da tarefa no instante `now`. */
export function taskPhase(task: Task, now: number, options: PhaseOptions = {}): TaskPhase {
  if (task.status === 'done') return 'done';
  if (task.status === 'archived') return 'archived';
  if (task.dueAt === null) return 'undated';
  if (isOverdue(task, now) && options.parentActive !== true) return 'overdue';
  // Rascunho é o intervalo [createdAt, createdAt + 1h). Em exatamente 1h já travou.
  if (now < task.createdAt + DRAFT_WINDOW_MS) return 'draft';
  return 'locked';
}

/** Motivo, em português, de uma ação só de rascunho não valer na fase atual. */
function notDraftReason(phase: Exclude<TaskPhase, 'draft' | 'undated'>, action: string): string {
  switch (phase) {
    case 'locked':
      return `A tarefa já travou (passou 1 hora desde a criação) e não dá mais para ${action}.`;
    case 'overdue':
      return `A tarefa está atrasada e não dá mais para ${action}: conclua ou arquive com justificativa.`;
    case 'done':
      return `A tarefa já foi concluída e não dá mais para ${action}.`;
    case 'archived':
      return `A tarefa foi arquivada e não dá mais para ${action}.`;
  }
}

/** Editar título/tipo/prazo: só no rascunho (primeira hora) ou sem prazo. */
export function canEdit(task: Task, now: number): Result {
  const phase = taskPhase(task, now);
  return phase === 'draft' || phase === 'undated'
    ? ok(undefined)
    : fail(notDraftReason(phase, 'editar'));
}

/** Apagar: só no rascunho ou sem prazo (não há dívida pra fugir). Tarefa travada não se apaga. */
export function canDelete(task: Task, now: number): Result {
  const phase = taskPhase(task, now);
  return phase === 'draft' || phase === 'undated'
    ? ok(undefined)
    : fail(notDraftReason(phase, 'apagar'));
}

/** Concluir: qualquer tarefa aberta (rascunho, travada ou atrasada). Devolve a tarefa concluída. */
export function completeTask(task: Task, now: number): Result<Task> {
  if (task.status === 'done') return fail('A tarefa já foi concluída.');
  if (task.status === 'archived') return fail('A tarefa foi arquivada e não pode ser concluída.');
  return ok({ ...task, status: 'done', doneAt: now });
}

/**
 * Arquivar: só tarefa atrasada, com justificativa de pelo menos ARCHIVE_REASON_MIN_LENGTH
 * (sem contar espaços nas pontas). A justificativa é guardada já sem os espaços das
 * pontas. Os caracteres são contados por ponto de código (um emoji conta como 1).
 */
export function archiveOverdue(
  task: Task,
  reason: string,
  now: number,
  options: PhaseOptions = {},
): Result<Task> {
  const phase = taskPhase(task, now, options);
  if (phase !== 'overdue') {
    switch (phase) {
      case 'done':
        return fail('A tarefa já foi concluída.');
      case 'archived':
        return fail('A tarefa já foi arquivada.');
      default:
        return fail('Só dá para arquivar tarefa atrasada. Antes do prazo, conclua.');
    }
  }

  const trimmed = reason.trim();
  const length = Array.from(trimmed).length;
  if (length < ARCHIVE_REASON_MIN_LENGTH) {
    const missing = ARCHIVE_REASON_MIN_LENGTH - length;
    return fail(
      `A justificativa precisa de pelo menos ${ARCHIVE_REASON_MIN_LENGTH} caracteres (faltam ${missing}).`,
    );
  }

  return ok({ ...task, status: 'archived', archivedAt: now, archiveReason: trimmed });
}

/**
 * Reagendar: só travada e antes de vencer, no máximo MAX_RESCHEDULES vezes,
 * novo prazo depois do atual. (No rascunho, muda o prazo editando.)
 */
export function rescheduleTask(
  task: Task,
  newDueAt: number,
  now: number,
  options: PhaseOptions = {},
): Result<Task> {
  const phase = taskPhase(task, now, options);
  switch (phase) {
    case 'undated':
      return fail('A tarefa não tem prazo. Escolha uma data pra ela, sem reagendar.');
    case 'draft':
      return fail('No rascunho (primeira hora) não precisa reagendar: edite o prazo.');
    case 'overdue':
      return fail('A tarefa já venceu e não pode ser reagendada: conclua ou arquive.');
    case 'done':
      return fail('A tarefa já foi concluída.');
    case 'archived':
      return fail('A tarefa foi arquivada.');
    case 'locked':
      break;
  }

  if (task.reschedules >= MAX_RESCHEDULES) {
    return fail(`Esta tarefa já usou o reagendamento permitido (no máximo ${MAX_RESCHEDULES}).`);
  }
  if (!Number.isFinite(newDueAt)) {
    return fail('Escolha um horário válido para o novo prazo.');
  }
  if (task.dueAt === null || newDueAt <= task.dueAt) {
    return fail('O novo prazo precisa ser depois do prazo atual.');
  }

  // A data planejada acompanha o prazo quando eram o mesmo instante (só data).
  const plannedAt = task.plannedAt === task.dueAt ? newDueAt : task.plannedAt;
  return ok({ ...task, dueAt: newDueAt, plannedAt, reschedules: task.reschedules + 1 });
}

/**
 * Existe alguma dívida em `now`? (um degrau só: qualquer tarefa atrasada bloqueia.)
 * Sem prazo e passo de pai ativo não contam (ver subtasks.ts).
 */
export function hasDebt(tasks: readonly Task[], now: number): boolean {
  return overdueTasks(tasks, now).length > 0;
}

/**
 * Tarefa igual pra amanhã ("repetir amanhã"). Fim do dia só existe pra hoje, então
 * vira "com horário" às 23h59 de amanhã (mesma convenção do parser de voz). Com
 * horário: mesmo horário local, amanhã; se cair dentro da hora de rascunho (ex.:
 * 00h30 repetida às 23h50), vai pro dia seguinte.
 */
export function repeatTomorrowInput(
  task: Pick<Task, 'title' | 'kind' | 'dueAt'>,
  now: number,
  offset: UtcOffsetMinutes,
): NewTaskInput {
  if (task.dueAt === null) return { title: task.title, kind: 'none' };
  const today = localParts(now, offset);
  if (task.kind === 'end_of_day') {
    return {
      title: task.title,
      kind: 'timed',
      dueAt: endOfLocalDay(today.year, today.month, today.day + 1, offset),
    };
  }
  const due = localParts(task.dueAt, offset);
  const minute = new Date(task.dueAt + offset * 60_000).getUTCMinutes();
  let dueAt = localToInstant(
    today.year,
    today.month,
    today.day + 1,
    due.hour,
    minute,
    0,
    0,
    offset,
  );
  if (dueAt <= now + DRAFT_WINDOW_MS) {
    dueAt = localToInstant(today.year, today.month, today.day + 2, due.hour, minute, 0, 0, offset);
  }
  return { title: task.title, kind: 'timed', dueAt };
}
