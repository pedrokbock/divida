// Saúde do bloqueio no JS: reconstrói os intervalos desligados a partir do log
// de guarda (guard_off / guard_on / time_changed, registrados pelo Kotlin) e
// cria a dívida por ausência quando o rules-engine manda (ADR 0007).
import {
  ABSENCE_LOOKBACK_MS,
  absenceTask,
  assessOffInterval,
  planAbsenceDebts,
  reconstructOffIntervals,
  type AbsenceVerdict,
  type GuardSignal,
  type OffInterval,
} from '@/core/rules-engine';
import { insertAbsenceDebt, listAbsenceDebts, toAbsenceRecord } from '@/data/absence-repo';
import { listGuardEventsByType, type GuardEventRow } from '@/data/guard-events-repo';
import { loadContracts } from '@/features/contract';
import { emitTasksChanged } from '@/features/tasks/events';
import { now as clockNow } from '@/lib/clock';
import { newId } from '@/lib/id';

import { absenceTaskTitle } from './health-view';
import { guardNative } from './native';

const SIGNAL_TYPES = ['guard_off', 'guard_on', 'time_changed'];

export function toGuardSignal(row: Pick<GuardEventRow, 'type' | 'at' | 'meta'>): GuardSignal {
  let meta: Record<string, unknown> | null = null;
  if (row.meta) {
    try {
      const parsed: unknown = JSON.parse(row.meta);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        meta = parsed as Record<string, unknown>;
      }
    } catch {
      meta = null;
    }
  }
  return { type: row.type, at: row.at, meta };
}

/**
 * Intervalos desligados da janela de busca. Nos abertos, pergunta ao Kotlin o
 * tempo de tela ligada até agora (os fechados já trazem no guard_on).
 */
export async function loadOffIntervals(now: number): Promise<OffInterval[]> {
  const rows = await listGuardEventsByType(SIGNAL_TYPES, now - ABSENCE_LOOKBACK_MS);
  return reconstructOffIntervals(rows.map(toGuardSignal), now).map((interval) =>
    interval.open && !interval.clockChanged
      ? { ...interval, screenOnMs: guardNative.getScreenOnMs(interval.from, now) }
      : interval,
  );
}

async function evaluateOnce(): Promise<number> {
  const now = clockNow();
  const [intervals, contracts, debts] = await Promise.all([
    loadOffIntervals(now),
    loadContracts(),
    listAbsenceDebts(),
  ]);
  const charges = planAbsenceDebts(intervals, contracts, debts.map(toAbsenceRecord));
  let created = 0;
  for (const charge of charges) {
    const task = absenceTask(charge, newId(), absenceTaskTitle(charge.from, charge.end), now);
    const inserted = await insertAbsenceDebt(
      task,
      {
        id: newId(),
        type: 'created',
        at: now,
        meta: {
          origin: 'absence',
          cause: charge.cause,
          from: charge.from,
          end: charge.end,
          chargedMs: charge.chargeableMs,
          open: charge.open,
        },
      },
      {
        id: charge.key,
        cause: charge.cause,
        startedAt: charge.from,
        endedAt: charge.end,
        chargedMs: charge.chargeableMs,
        createdAt: now,
      },
    );
    if (inserted) created++;
  }
  if (created > 0) await emitTasksChanged();
  return created;
}

let running: Promise<number> | null = null;

/**
 * Cria as dívidas por ausência pendentes. Uma execução por vez (abrir o app e
 * voltar pro primeiro plano podem chamar juntos). Nunca rejeita.
 */
export function evaluateAbsenceDebts(): Promise<number> {
  if (running) return running;
  running = evaluateOnce()
    .catch((e: unknown) => {
      console.warn('[guard] falha ao avaliar dívida por ausência', e);
      return 0;
    })
    .finally(() => {
      running = null;
    });
  return running;
}

export interface RecentOffInterval {
  interval: OffInterval;
  verdict: AbsenceVerdict;
  charged: boolean;
}

/** Intervalos desligados recentes pra tela de saúde (mais novos primeiro). */
export async function loadRecentOffIntervals(
  now: number,
  windowMs = 7 * 24 * 60 * 60 * 1000,
): Promise<RecentOffInterval[]> {
  const [intervals, contracts, debts] = await Promise.all([
    loadOffIntervals(now),
    loadContracts(),
    listAbsenceDebts(),
  ]);
  const records = debts.map(toAbsenceRecord);
  return intervals
    .filter((i) => i.end >= now - windowMs)
    .map((interval) => ({
      interval,
      verdict: assessOffInterval(interval, contracts),
      charged: records.some(
        (r) => r.key === interval.key || (r.from < interval.end && interval.from < r.end),
      ),
    }))
    .reverse();
}
