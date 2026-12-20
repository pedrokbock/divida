// Rotinas (tarefas que se repetem). Regra em src/core/rules-engine/routine.ts.
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { eq } from 'drizzle-orm';
import { useMemo } from 'react';

import type { Routine } from '@/core/rules-engine';
import { db } from '@/data/db';
import { settings } from '@/data/schema';

import { parseRoutines, ROUTINES_KEY } from './mapping';

export { deleteRoutine, loadRoutines, materializeRoutines, saveRoutine } from './use-cases';
export type { RoutineDraft } from './use-cases';

/** Rotinas atuais, reativas (relê quando a linha de settings muda). */
export function useRoutines(): Routine[] {
  const { data } = useLiveQuery(db.select().from(settings).where(eq(settings.key, ROUTINES_KEY)));
  const text = data?.[0]?.value ?? null;
  return useMemo(() => parseRoutines(text).routines, [text]);
}
