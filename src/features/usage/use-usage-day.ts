// Carrega o tempo de tela de um dia: copia o do Android pro banco (só hoje e os
// dias recentes) e lê as linhas do dia, mais o tempo hora a hora direto do Android.
import { useEffect, useState } from 'react';

import { guardNative } from '@/features/guard/native';
import { REPORT_PACKAGES } from '@/features/report/apps';
import { readUsageRows } from '@/features/report/repository';
import { syncUsageDaily } from '@/features/report/usage-sync';

import { dailyHours, dailyToDayUsage } from './daily-usage';
import { dayUsage, hourWindows, type DayUsage, type UsageDay } from './summary';

export interface UsageDayData {
  /** Dia a que os dados pertencem; diferente do pedido = ainda carregando. */
  dayKey: string | null;
  loading: boolean;
  usage: DayUsage;
  /** Tempo medido em cada uma das 24 horas, ou null se o Android não respondeu (sem permissão). */
  msByHour: number[] | null;
}

const EMPTY: DayUsage = { totalMs: 0, apps: [] };

/**
 * Tempo de tela por hora, somando os apps do relatório. Uma consulta por hora
 * (horas no futuro valem zero). Lista vazia do módulo = sem permissão/erro: null.
 */
function readHourly(day: UsageDay, now: number): number[] | null {
  const out: number[] = [];
  for (const w of hourWindows(day)) {
    const to = Math.min(w.to, now);
    if (to <= w.from) {
      out.push(0);
      continue;
    }
    const usage = guardNative.getUsageSummary(w.from, to, [...REPORT_PACKAGES]);
    if (usage.length === 0) return null;
    out.push(usage.reduce((sum, u) => sum + u.foregroundMs, 0));
  }
  return out;
}

/**
 * Uso de TODOS os apps do dia numa consulta nativa só (com as 24 horas). null =
 * módulo antigo (sem getDailyUsage), sem permissão ou dia sem dado no Android
 * (passou da retenção): quem chama cai no banco e na leitura antiga.
 */
function readAllApps(day: UsageDay): { usage: DayUsage; msByHour: number[] | null } | null {
  if (!guardNative.hasDailyUsage()) return null;
  const daily = guardNative.getDailyUsage(day.from, day.to, true);
  if (!daily || daily.apps.length === 0) return null;
  return { usage: dailyToDayUsage(daily), msByHour: dailyHours(daily) };
}

/**
 * `refreshKey` muda quando a tela deve reler (ganhou foco, passou um minuto).
 * Só relê o Android quando `permitted` (acesso ao uso concedido).
 */
export function useUsageDay(
  day: UsageDay,
  now: number,
  permitted: boolean,
  refreshKey: number,
): UsageDayData {
  const [data, setData] = useState<UsageDayData>({
    dayKey: null,
    loading: true,
    usage: EMPTY,
    msByHour: null,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (permitted) await syncUsageDaily(now);
        const rows = await readUsageRows([day.key]);
        if (cancelled) return;
        // Preferência: todos os apps direto do Android. Sem isso, o banco (só os 4 do relatório).
        const all = permitted ? readAllApps(day) : null;
        if (all) {
          setData({ dayKey: day.key, loading: false, usage: all.usage, msByHour: all.msByHour });
          return;
        }
        const usage = dayUsage(rows, day.key);
        // Primeiro mostra o que o banco já tem; a leitura hora a hora vem em seguida.
        setData((prev) => ({
          dayKey: day.key,
          loading: false,
          usage,
          msByHour: prev.dayKey === day.key ? prev.msByHour : null,
        }));
        const msByHour = permitted ? readHourly(day, now) : null;
        if (!cancelled) setData({ dayKey: day.key, loading: false, usage, msByHour });
      } catch (e) {
        console.warn('[uso] falha ao carregar o dia', e);
        if (!cancelled) setData({ dayKey: day.key, loading: false, usage: EMPTY, msByHour: null });
      }
    })();
    return () => {
      cancelled = true;
    };
    // `now` fora das dependências de propósito: a releitura é dirigida por refreshKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day.key, permitted, refreshKey]);

  return data.dayKey === day.key ? data : { ...data, loading: true, usage: EMPTY, msByHour: null };
}
