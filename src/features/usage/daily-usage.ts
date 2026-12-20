// Traduz o uso do dia de todos os apps (módulo nativo, getDailyUsage) para o
// formato que a aba Uso já usa (DayUsage). Função pura, testada em daily-usage.test.ts.
import type { DailyUsage } from 'focus-guard';

import { appLabel, type DayUsage } from './summary';

/**
 * Soma e porcentagens por app. Nome vem do Android (gaveta do celular); sem ele,
 * o cadastro do relatório; sem os dois, o próprio pacote.
 */
export function dailyToDayUsage(daily: DailyUsage): DayUsage {
  const rows = daily.apps.filter((a) => a.foregroundMs > 0);
  const totalMs = rows.reduce((sum, a) => sum + a.foregroundMs, 0);
  const apps = rows
    .map((a) => ({
      package: a.package,
      label: a.label.trim() !== '' ? a.label : appLabel(a.package),
      ms: a.foregroundMs,
      percent: totalMs > 0 ? Math.round((a.foregroundMs / totalMs) * 100) : 0,
    }))
    .sort((a, b) => b.ms - a.ms || a.label.localeCompare(b.label));
  return { totalMs, apps };
}

/** Horas válidas: exatamente 24 valores finitos; senão null (o gráfico cai pra barras por app). */
export function dailyHours(daily: DailyUsage): number[] | null {
  const h = daily.msByHour;
  if (!h || h.length !== 24 || h.some((ms) => !Number.isFinite(ms))) return null;
  return h.map((ms) => Math.max(0, ms));
}
