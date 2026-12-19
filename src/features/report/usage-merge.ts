// Regras puras da sincronização do tempo de tela com a tabela usage_daily.
import type { UtcOffsetMinutes } from '@/core/rules-engine';

import type { ReportUsageRow } from './aggregate';
import { localDays, startOfLocalDay, type LocalDay } from './period';

/** Quantos dias para trás reler do Android a cada sincronização (hoje incluído). */
export const USAGE_SYNC_DAYS = 7;

/**
 * Dias a pedir ao Android: os últimos `days` dias locais, hoje incluído. O de
 * hoje termina em `now` (o Android não tem dado do futuro).
 */
export function usageSyncWindows(
  now: number,
  offset: UtcOffsetMinutes,
  days = USAGE_SYNC_DAYS,
): LocalDay[] {
  const from = startOfLocalDay(now, offset, -(days - 1));
  return localDays({ from, to: now }, offset).map((d) => ({ ...d, to: Math.min(d.to, now) }));
}

const key = (row: { day: string; package: string }) => `${row.day}|${row.package}`;

/**
 * Junta o que veio do Android com o que já está no banco, por (dia, pacote),
 * ficando com o maior valor de cada campo. Dia que já passou não ganha uso; se o
 * número novo é menor, é porque o Android já descartou parte dos eventos
 * (limite de retenção), e o banco guarda o valor antigo. Devolve só as linhas
 * que mudaram (as que precisam ser gravadas).
 */
export function mergeUsageRows(
  existing: readonly ReportUsageRow[],
  fresh: readonly ReportUsageRow[],
): ReportUsageRow[] {
  const current = new Map(existing.map((row) => [key(row), row]));
  const changed = new Map<string, ReportUsageRow>();
  for (const row of fresh) {
    const k = key(row);
    const old = changed.get(k) ?? current.get(k);
    const merged: ReportUsageRow = old
      ? {
          day: row.day,
          package: row.package,
          foregroundMs: Math.max(old.foregroundMs, row.foregroundMs),
          opens: Math.max(old.opens, row.opens),
        }
      : row;
    if (!old || merged.foregroundMs !== old.foregroundMs || merged.opens !== old.opens) {
      changed.set(k, merged);
    }
  }
  return [...changed.values()];
}
