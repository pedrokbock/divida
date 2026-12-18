// Copia o tempo de tela do Android (UsageStats) para a tabela usage_daily, um
// dia por vez, pra o histórico sobreviver ao limite de retenção do Android.
// Roda ao abrir o app e ao abrir a tela do relatório.
import { now as clockNow, utcOffset } from '@/lib/clock';
import { guardNative } from '@/features/guard/native';

import type { ReportUsageRow } from './aggregate';
import { REPORT_PACKAGES } from './apps';
import { readUsageRows, writeUsageRows } from './repository';
import { mergeUsageRows, usageSyncWindows } from './usage-merge';

/** Nunca rejeita: falha vira log. */
export async function syncUsageDaily(at: number = clockNow()): Promise<void> {
  try {
    const windows = usageSyncWindows(at, utcOffset(at));
    const fresh: ReportUsageRow[] = [];
    for (const w of windows) {
      if (w.to <= w.from) continue;
      // Lista vazia = sem permissão ou erro: não grava nada (nunca vira zero).
      for (const usage of guardNative.getUsageSummary(w.from, w.to, [...REPORT_PACKAGES])) {
        fresh.push({
          day: w.day,
          package: usage.package,
          foregroundMs: usage.foregroundMs,
          opens: usage.opens,
        });
      }
    }
    if (fresh.length === 0) return;
    const existing = await readUsageRows(windows.map((w) => w.day));
    await writeUsageRows(mergeUsageRows(existing, fresh));
  } catch (e) {
    console.warn('[relatorio] falha ao copiar o tempo de tela', e);
  }
}
