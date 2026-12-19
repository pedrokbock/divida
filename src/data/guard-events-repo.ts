// Repositório do log de guarda (guard_events): o que o lado nativo registrou
// (serviço iniciado ou morto, permissão perdida, bloqueio aplicado, hora mudada).
import { and, asc, desc, gte, inArray } from 'drizzle-orm';

import { db } from './db';
import { guardEvents } from './schema';

export type GuardEventRow = typeof guardEvents.$inferSelect;

export async function insertGuardEvents(rows: GuardEventRow[]): Promise<void> {
  if (rows.length === 0) return;
  db.insert(guardEvents).values(rows).run();
}

/** Eventos mais recentes primeiro (pra telas de diagnóstico e relatório). */
export async function listGuardEvents(limit = 100): Promise<GuardEventRow[]> {
  return db.select().from(guardEvents).orderBy(desc(guardEvents.at)).limit(limit).all();
}

/** Eventos dos tipos pedidos desde `sinceAt`, do mais antigo pro mais novo (saúde do bloqueio). */
export async function listGuardEventsByType(
  types: string[],
  sinceAt: number,
): Promise<GuardEventRow[]> {
  return db
    .select()
    .from(guardEvents)
    .where(and(inArray(guardEvents.type, types), gte(guardEvents.at, sinceAt)))
    .orderBy(asc(guardEvents.at))
    .all();
}
