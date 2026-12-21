// Uso do app nos últimos 7 dias, lido direto do Android (uma consulta por dia, sem
// horas). Dia sem dado (passou da retenção) ou módulo antigo conta zero; `available`
// só fica falso se nenhum dia respondeu.
import { useMemo } from 'react';

import type { UtcOffsetMinutes } from '@/core/rules-engine';
import { guardNative } from '@/features/guard/native';
import type { UsageDay } from '@/features/usage/summary';
import { lastSevenDays } from '@/features/usage/usage-view';

export interface AppWeek {
  /** Pelo menos um dia respondeu. */
  available: boolean;
  days: UsageDay[];
  /** Tempo do app em cada dia (mesma ordem de `days`). */
  perDayMs: number[];
}

const EMPTY: AppWeek = { available: false, days: [], perDayMs: [] };

/** Só lê quando `pkg` não é null (folha aberta); relê ao trocar de app. */
export function useAppWeek(pkg: string | null, now: number, offset: UtcOffsetMinutes): AppWeek {
  return useMemo(() => {
    if (!pkg || !guardNative.hasDailyUsage()) return EMPTY;
    const days = lastSevenDays(now, offset);
    let answered = 0;
    const perDayMs = days.map((d) => {
      const daily = guardNative.getDailyUsage(d.from, d.to, false);
      if (!daily) return 0;
      answered += 1;
      return daily.apps.find((a) => a.package === pkg)?.foregroundMs ?? 0;
    });
    return { available: answered > 0, days, perDayMs };
    // `now` fora de propósito: lê uma vez por abertura da folha.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pkg, offset]);
}
