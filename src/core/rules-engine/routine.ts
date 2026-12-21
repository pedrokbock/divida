// Rotinas: tarefas que se repetem em dias da semana escolhidos e que o app cria
// sozinho (backlog do FASES.md, pedido de 20/12/2026). Funções puras: `now` e o
// fuso vêm de fora.
//
// O app cria as tarefas de hoje e de amanhã. A de amanhã nasce um dia antes, então
// no dia ela já passou da hora de rascunho (travada) e já está na timeline: vence
// e bloqueia mesmo que o app não seja aberto naquele dia.
import { isPriority } from './organize';
import { localParts, localToInstant } from './time';
import {
  DRAFT_WINDOW_MS,
  END_OF_DAY,
  LATE_CREATION_HOUR,
  type NewTaskInput,
  type Priority,
  type Result,
  type TaskKind,
  type UtcOffsetMinutes,
} from './types';

/** Dia da semana como no Date: 0 = domingo ... 6 = sábado. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface Routine {
  id: string;
  title: string;
  kind: TaskKind;
  /** Só em 'timed': horário local da tarefa. */
  time: { hour: number; minute: number } | null;
  /** Dias da semana em que a rotina cria tarefa, sem repetir, em ordem. */
  days: Weekday[];
  /** Pausada = não cria tarefa nova (as já criadas continuam). */
  active: boolean;
  createdAt: number;
  /** Onde as tarefas nascem (padrão: Entrada). Vindo da criação rápida ("#projeto /seção p1"). */
  projectId?: string;
  sectionId?: string | null;
  priority?: Priority;
}

/** Tarefa que uma rotina deve criar agora. */
export interface RoutineOccurrence {
  routineId: string;
  /** Dia local da tarefa, "AAAA-MM-DD". */
  day: string;
  input: NewTaskInput;
}

/** Dias já criados por rotina: { idDaRotina: ["2026-12-20", ...] }. */
export type RoutineCreatedDays = Record<string, string[]>;

/** Quantos dias o registro de "já criado" guarda pra trás. */
export const ROUTINE_CREATED_KEEP_DAYS = 7;

export const ALL_WEEKDAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];
export const WORKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5];

const DAY_MS = 24 * 60 * 60 * 1000;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** "AAAA-MM-DD" do dia local `delta` dias depois do dia de `now`. */
export function localDayKey(now: number, offset: UtcOffsetMinutes, delta = 0): string {
  const p = localParts(now, offset);
  const d = new Date(Date.UTC(p.year, p.month, p.day + delta));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Confere e arruma uma rotina antes de gravar. */
export function normalizeRoutine(routine: Routine): Result<Routine> {
  const title = routine.title.trim();
  if (!title) return { ok: false, error: 'A rotina precisa de um título.' };
  const days = [...new Set(routine.days)]
    .filter((d): d is Weekday => Number.isInteger(d) && d >= 0 && d <= 6)
    .sort((a, b) => a - b);
  if (days.length === 0) return { ok: false, error: 'Escolha pelo menos um dia da semana.' };
  if (routine.kind === 'timed') {
    const t = routine.time;
    const valid =
      t !== null &&
      Number.isInteger(t.hour) &&
      Number.isInteger(t.minute) &&
      t.hour >= 0 &&
      t.hour <= 23 &&
      t.minute >= 0 &&
      t.minute <= 59;
    if (!valid) return { ok: false, error: 'Escolha o horário da rotina.' };
  }
  const priority =
    routine.priority !== undefined && isPriority(routine.priority) ? routine.priority : undefined;
  return {
    ok: true,
    value: {
      ...routine,
      priority,
      title,
      days,
      time: routine.kind === 'timed' ? routine.time : null,
    },
  };
}

/** Projeto, seção e prioridade da rotina, só o que foi escolhido. */
export function routineExtras(routine: Routine): {
  projectId?: string;
  sectionId?: string | null;
  priority?: Priority;
} {
  const out: { projectId?: string; sectionId?: string | null; priority?: Priority } = {};
  if (routine.projectId !== undefined) out.projectId = routine.projectId;
  if (routine.projectId !== undefined && routine.sectionId !== undefined) {
    out.sectionId = routine.sectionId;
  }
  if (routine.priority !== undefined) out.priority = routine.priority;
  return out;
}

/**
 * Entrada da tarefa de uma rotina no dia `delta` (0 = hoje, 1 = amanhã), ou null
 * se não dá pra criar sem quebrar as regras de tarefa:
 * - fim do dia hoje: só antes das 23h (depois disso valeria amanhã);
 * - fim do dia amanhã: tarefa com horário às 23h59 de amanhã (o tipo fim do dia
 *   só existe pro dia de hoje), como em "fazer de novo amanhã";
 * - com horário: o prazo precisa cair depois da hora de rascunho.
 */
function occurrenceInput(
  routine: Routine,
  now: number,
  offset: UtcOffsetMinutes,
  delta: number,
): NewTaskInput | null {
  const today = localParts(now, offset);
  const extras = routineExtras(routine);
  if (routine.kind === 'end_of_day') {
    if (delta === 0) {
      return today.hour < LATE_CREATION_HOUR
        ? { title: routine.title, kind: 'end_of_day', ...extras }
        : null;
    }
    const dueAt = localToInstant(
      today.year,
      today.month,
      today.day + delta,
      END_OF_DAY.hour,
      END_OF_DAY.minute,
      59,
      999,
      offset,
    );
    return { title: routine.title, kind: 'timed', dueAt, ...extras };
  }
  if (routine.time === null) return null;
  const dueAt = localToInstant(
    today.year,
    today.month,
    today.day + delta,
    routine.time.hour,
    routine.time.minute,
    0,
    0,
    offset,
  );
  if (dueAt <= now + DRAFT_WINDOW_MS) return null;
  return { title: routine.title, kind: 'timed', dueAt, ...extras };
}

/**
 * Tarefas que as rotinas ativas devem criar agora: hoje e amanhã, nos dias da
 * semana escolhidos, que ainda não foram criadas. Dia que não dá pra criar
 * (horário já passou) fica de fora e não volta.
 */
export function routineOccurrences(
  routines: readonly Routine[],
  created: RoutineCreatedDays,
  now: number,
  offset: UtcOffsetMinutes,
): RoutineOccurrence[] {
  const out: RoutineOccurrence[] = [];
  for (const delta of [0, 1]) {
    const day = localDayKey(now, offset, delta);
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay() as Weekday;
    for (const routine of routines) {
      if (!routine.active || !routine.days.includes(weekday)) continue;
      if (created[routine.id]?.includes(day)) continue;
      const input = occurrenceInput(routine, now, offset, delta);
      if (input) out.push({ routineId: routine.id, day, input });
    }
  }
  return out;
}

/**
 * Registro de "já criado" com os dias novos, sem rotinas apagadas e sem dias
 * mais velhos que ROUTINE_CREATED_KEEP_DAYS.
 */
export function markRoutineDays(
  created: RoutineCreatedDays,
  added: readonly Pick<RoutineOccurrence, 'routineId' | 'day'>[],
  routineIds: readonly string[],
  now: number,
  offset: UtcOffsetMinutes,
): RoutineCreatedDays {
  const oldest = localDayKey(now - ROUTINE_CREATED_KEEP_DAYS * DAY_MS, offset);
  const next: RoutineCreatedDays = {};
  for (const id of routineIds) {
    const days = new Set(created[id] ?? []);
    for (const a of added) if (a.routineId === id) days.add(a.day);
    const kept = [...days].filter((d) => d >= oldest).sort();
    if (kept.length > 0) next[id] = kept;
  }
  return next;
}

const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;

/** "Todo dia", "Dias úteis", "Fim de semana" ou "seg, qua, sex". */
export function describeWeekdays(days: readonly Weekday[]): string {
  const set = new Set(days);
  if (set.size === 7) return 'Todo dia';
  if (set.size === 5 && WORKDAYS.every((d) => set.has(d))) return 'Dias úteis';
  if (set.size === 2 && set.has(0) && set.has(6)) return 'Fim de semana';
  return [...set]
    .sort((a, b) => a - b)
    .map((d) => WEEKDAY_SHORT[d])
    .join(', ');
}
