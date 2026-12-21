// Rotinas gravadas em settings, como JSON (entram no backup com os outros ajustes,
// sem tabela nova). Só conversão e conferência, sem banco, pra testar no Jest.
import { z } from 'zod';

import { normalizeRoutine, type Routine, type RoutineCreatedDays } from '@/core/rules-engine';

export const ROUTINES_KEY = 'routines.list';
/** Dias já criados por rotina, pra não criar a mesma tarefa duas vezes. */
export const ROUTINES_CREATED_KEY = 'routines.created';

const routineSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  kind: z.enum(['end_of_day', 'timed']),
  time: z.object({ hour: z.number(), minute: z.number() }).nullable(),
  days: z.array(z.number()),
  active: z.boolean(),
  createdAt: z.number(),
  projectId: z.string().min(1).optional(),
  sectionId: z.string().nullable().optional(),
  priority: z.number().optional(),
});

/** Lista gravada. Item inválido é descartado e contado em `dropped`. */
export function parseRoutines(text: string | null): { routines: Routine[]; dropped: number } {
  if (text === null) return { routines: [], dropped: 0 };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { routines: [], dropped: 1 };
  }
  if (!Array.isArray(value)) return { routines: [], dropped: 1 };
  const routines: Routine[] = [];
  let dropped = 0;
  for (const item of value) {
    const parsed = routineSchema.safeParse(item);
    const normalized = parsed.success ? normalizeRoutine(parsed.data as Routine) : null;
    if (normalized?.ok) routines.push(normalized.value);
    else dropped += 1;
  }
  return { routines, dropped };
}

export function serializeRoutines(routines: readonly Routine[]): string {
  return JSON.stringify(routines);
}

const createdSchema = z.record(z.string(), z.array(z.string()));

/** Registro de dias criados. Estragado vira vazio (no pior caso, recria hoje e amanhã). */
export function parseCreatedDays(text: string | null): RoutineCreatedDays {
  if (text === null) return {};
  try {
    const parsed = createdSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}
