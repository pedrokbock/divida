// Repositório do log de guarda (guard_events): o que o lado nativo registrou
// (serviço iniciado ou morto, permissão perdida, bloqueio aplicado, hora mudada).
import { desc } from 'drizzle-orm';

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
