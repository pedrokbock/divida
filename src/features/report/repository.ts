// Acesso ao banco desta frente (relatório). Só este arquivo fala com o SQLite aqui.
import { and, desc, eq, gte, inArray, lt } from 'drizzle-orm';

import { ABSENCE_LOOKBACK_MS, type Task } from '@/core/rules-engine';
import { db } from '@/data/db';
import { guardEvents, tasks, usageDaily } from '@/data/schema';
import { rowToTask } from '@/data/tasks-repo';

import {
  GUARD_HEALTH_TYPES,
  REPORT_EVENT_TYPES,
  SERVICE_STATE_TYPES,
  type ReportGuardEvent,
  type ReportUsageRow,
} from './aggregate';
import type { Range } from './period';

export async function readAllTasks(): Promise<Task[]> {
  const rows = await db.select().from(tasks).all();
  return rows.map(rowToTask);
}

/**
 * Eventos do relatório dentro do intervalo, mais o último evento de estado do
 * serviço antes dele (pra saber se o bloqueio já começou o intervalo desligado).
 */
export async function readGuardEventsForReport(range: Range): Promise<ReportGuardEvent[]> {
  const inside = await db
    .select({ type: guardEvents.type, at: guardEvents.at, meta: guardEvents.meta })
    .from(guardEvents)
    .where(
      and(
        gte(guardEvents.at, range.from),
        lt(guardEvents.at, range.to),
        inArray(guardEvents.type, [...REPORT_EVENT_TYPES]),
      ),
    )
    .all();
  const before = await db
    .select({ type: guardEvents.type, at: guardEvents.at, meta: guardEvents.meta })
    .from(guardEvents)
    .where(and(lt(guardEvents.at, range.from), inArray(guardEvents.type, [...SERVICE_STATE_TYPES])))
    .orderBy(desc(guardEvents.at))
    .limit(1)
    .all();
  // Causas de saúde abertas antes do intervalo (guard_off sem guard_on ainda).
  const healthBefore = await db
    .select({ type: guardEvents.type, at: guardEvents.at, meta: guardEvents.meta })
    .from(guardEvents)
    .where(
      and(
        gte(guardEvents.at, range.from - ABSENCE_LOOKBACK_MS),
        lt(guardEvents.at, range.from),
        inArray(guardEvents.type, [...GUARD_HEALTH_TYPES]),
      ),
    )
    .all();
  return [...before, ...healthBefore, ...inside];
}

export async function readUsageRows(days: readonly string[]): Promise<ReportUsageRow[]> {
  if (days.length === 0) return [];
  return db
    .select({
      day: usageDaily.day,
      package: usageDaily.package,
      foregroundMs: usageDaily.foregroundMs,
      opens: usageDaily.opens,
    })
    .from(usageDaily)
    .where(inArray(usageDaily.day, [...days]))
    .all();
}

/**
 * Grava as linhas por (dia, pacote). A tabela não tem chave primária, então
 * apaga a linha antiga e insere a nova na mesma transação. blocked_opens fica 0:
 * as aberturas bloqueadas o relatório conta direto do guard_events.
 */
export async function writeUsageRows(rows: readonly ReportUsageRow[]): Promise<void> {
  if (rows.length === 0) return;
  db.transaction((tx) => {
    for (const row of rows) {
      tx.delete(usageDaily)
        .where(and(eq(usageDaily.day, row.day), eq(usageDaily.package, row.package)))
        .run();
      tx.insert(usageDaily)
        .values({
          day: row.day,
          package: row.package,
          foregroundMs: Math.round(row.foregroundMs),
          opens: row.opens,
          blockedOpens: 0,
        })
        .run();
    }
  });
}
