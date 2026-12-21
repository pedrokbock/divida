// Rotinas: gravar, apagar e criar as tarefas do dia (hoje e amanhã). A regra de
// quando criar fica no rules-engine (routine.ts); aqui só lê, grava e chama o
// createTask de sempre, que valida e avisa o snapshot.
import {
  markRoutineDays,
  normalizeRoutine,
  routineOccurrences,
  type NewTaskInput,
  type Result,
  type Routine,
} from '@/core/rules-engine';
import { getSetting, setSetting } from '@/data/settings-repo';
import { createTask } from '@/features/tasks';
import { now, utcOffset } from '@/lib/clock';
import { newId } from '@/lib/id';

import {
  parseCreatedDays,
  parseRoutines,
  ROUTINES_CREATED_KEY,
  ROUTINES_KEY,
  serializeRoutines,
} from './mapping';

const SAVE_FAILED = 'Não foi possível gravar. Tente de novo.';

export async function loadRoutines(): Promise<Routine[]> {
  const { routines, dropped } = parseRoutines(await getSetting(ROUTINES_KEY));
  if (dropped > 0) console.warn(`[rotinas] ${dropped} rotina(s) inválida(s) ignorada(s)`);
  return routines;
}

export type RoutineDraft = Omit<Routine, 'id' | 'createdAt'> & { id?: string };

/**
 * Cria ou atualiza uma rotina e já cria as tarefas que faltam. Mudar uma rotina
 * só vale pras próximas tarefas: as já criadas ficam como estão.
 */
export async function saveRoutine(draft: RoutineDraft): Promise<Result<Routine>> {
  try {
    const list = await loadRoutines();
    const existing = draft.id ? list.find((r) => r.id === draft.id) : undefined;
    const candidate: Routine = {
      ...draft,
      id: existing?.id ?? newId(),
      createdAt: existing?.createdAt ?? now(),
    };
    const normalized = normalizeRoutine(candidate);
    if (!normalized.ok) return normalized;
    const next = existing
      ? list.map((r) => (r.id === existing.id ? normalized.value : r))
      : [...list, normalized.value];
    await setSetting(ROUTINES_KEY, serializeRoutines(next));
    await materializeRoutines();
    return normalized;
  } catch (e) {
    console.warn('[rotinas] falha ao gravar', e);
    return { ok: false, error: SAVE_FAILED };
  }
}

/** Apaga a rotina. As tarefas já criadas continuam (travadas seguem as regras de sempre). */
export async function deleteRoutine(id: string): Promise<Result<void>> {
  try {
    const list = await loadRoutines();
    await setSetting(ROUTINES_KEY, serializeRoutines(list.filter((r) => r.id !== id)));
    return { ok: true, value: undefined };
  } catch (e) {
    console.warn('[rotinas] falha ao apagar', e);
    return { ok: false, error: SAVE_FAILED };
  }
}

let running: Promise<number> | null = null;

/**
 * Cria as tarefas de hoje e de amanhã que as rotinas pedem e ainda não existem.
 * Devolve quantas criou. Duas chamadas ao mesmo tempo (abrir e voltar pro app)
 * dividem a mesma execução. Nunca rejeita.
 */
export function materializeRoutines(): Promise<number> {
  running ??= run().finally(() => {
    running = null;
  });
  return running;
}

async function run(): Promise<number> {
  try {
    const routines = await loadRoutines();
    const created = parseCreatedDays(await getSetting(ROUTINES_CREATED_KEY));
    const at = now();
    const offset = utcOffset(at);
    const due = routineOccurrences(routines, created, at, offset);
    const done: { routineId: string; day: string }[] = [];
    for (const occurrence of due) {
      // Cada ocorrência é uma tarefa própria, ligada à rotina (ADR 0014): vencida, é uma dívida separada.
      let result = await createTask({ ...occurrence.input, recurrenceId: occurrence.routineId });
      if (!result.ok && occurrence.input.projectId !== undefined) {
        // Projeto ou seção apagados: cria na Entrada, pra rotina não parar de criar.
        const { projectId: _p, sectionId: _s, ...plain } = occurrence.input;
        result = await createTask({ ...plain, recurrenceId: occurrence.routineId } as NewTaskInput);
      }
      if (result.ok) done.push(occurrence);
      else console.warn('[rotinas] tarefa não criada:', result.error);
    }
    const next = markRoutineDays(
      created,
      done,
      routines.map((r) => r.id),
      at,
      offset,
    );
    if (JSON.stringify(next) !== JSON.stringify(created)) {
      await setSetting(ROUTINES_CREATED_KEY, JSON.stringify(next));
    }
    return done.length;
  } catch (e) {
    console.warn('[rotinas] falha ao criar as tarefas', e);
    return 0;
  }
}
