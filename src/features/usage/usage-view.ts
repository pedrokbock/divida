// Regras puras da aba Uso (visão StayFree): filtro por categoria, geometria do
// gráfico de linha, texto do valor ao tocar e a semana do detalhe do app.
import { CATEGORY_LABELS, type AppCategory, type UtcOffsetMinutes } from '@/core/rules-engine';
import { formatDuration } from '@/features/report/format';

import { usageDay, type Bar, type DayUsage, type UsageDay } from './summary';

/** Data URI do PNG em base64 do módulo nativo; null se não veio ícone. */
export function iconUri(icon: string | null | undefined): string | null {
  return icon && icon.trim() !== '' ? `data:image/png;base64,${icon}` : null;
}

/** Inicial do nome pro ícone de reserva. */
export function initialOf(label: string): string {
  const ch = label.trim().charAt(0);
  return ch === '' ? '?' : ch.toLocaleUpperCase('pt-BR');
}

// ---------- Categoria ----------

/** Só os apps da categoria (null = todos), com total e porcentagens refeitos. */
export function filterByCategory(
  usage: DayUsage,
  category: AppCategory | null,
  categoryOf: (pkg: string) => AppCategory,
): DayUsage {
  if (category === null) return usage;
  const apps = usage.apps.filter((a) => categoryOf(a.package) === category);
  const totalMs = apps.reduce((sum, a) => sum + a.ms, 0);
  return {
    totalMs,
    apps: apps.map((a) => ({
      ...a,
      percent: totalMs > 0 ? Math.round((a.ms / totalMs) * 100) : 0,
    })),
  };
}

/** Categorias que têm uso no dia, da que mais gastou pra que menos gastou. */
export function categoriesWithUsage(
  usage: DayUsage,
  categoryOf: (pkg: string) => AppCategory,
): AppCategory[] {
  const byCat = new Map<AppCategory, number>();
  for (const a of usage.apps) {
    const c = categoryOf(a.package);
    byCat.set(c, (byCat.get(c) ?? 0) + a.ms);
  }
  return [...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

export function categoryLabel(category: AppCategory): string {
  return CATEGORY_LABELS[category];
}

// ---------- Gráfico ----------

/** Texto do valor ao tocar numa barra/ponto: "14 h: 12 min" ou "Instagram: 12 min". */
export function barValueText(bar: Bar, byHour: boolean): string {
  const name = byHour ? `${bar.label} h` : bar.label;
  return `${name}: ${formatDuration(bar.ms)}`;
}

export interface LinePoint {
  x: number;
  y: number;
}
export interface LineSegment {
  /** Centro do segmento. */
  cx: number;
  cy: number;
  length: number;
  /** Graus, sentido horário (eixo y pra baixo). */
  angle: number;
}

/** Pontos do gráfico de linha: cada valor no centro da sua coluna; y=0 é o topo. */
export function linePoints(ratios: readonly number[], width: number, height: number): LinePoint[] {
  const n = ratios.length;
  if (n === 0 || width <= 0 || height <= 0) return [];
  const slot = width / n;
  return ratios.map((r, i) => ({
    x: slot * (i + 0.5),
    y: height - Math.min(1, Math.max(0, r)) * height,
  }));
}

/** Segmentos retos entre pontos vizinhos (cada um vira uma View girada). */
export function lineSegments(points: readonly LinePoint[]): LineSegment[] {
  const out: LineSegment[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    out.push({
      cx: (a.x + b.x) / 2,
      cy: (a.y + b.y) / 2,
      length: Math.hypot(dx, dy),
      angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    });
  }
  return out;
}

// ---------- Detalhe do app: últimos 7 dias ----------

/** Os 7 dias terminando hoje, do mais antigo pro de hoje. */
export function lastSevenDays(now: number, offset: UtcOffsetMinutes): UsageDay[] {
  return Array.from({ length: 7 }, (_, i) => usageDay(now, offset, 6 - i));
}

export interface WeekStats {
  totalMs: number;
  /** Média por dia nos 7 dias (dias sem uso contam como zero). */
  averageMs: number;
  /** Índice do dia de maior uso, ou -1 se nenhum teve uso. */
  peakIndex: number;
}

export function weekStats(perDayMs: readonly number[]): WeekStats {
  const clean = perDayMs.map((ms) => (Number.isFinite(ms) ? Math.max(0, ms) : 0));
  const totalMs = clean.reduce((s, ms) => s + ms, 0);
  const max = Math.max(0, ...clean);
  return {
    totalMs,
    averageMs: clean.length > 0 ? Math.round(totalMs / clean.length) : 0,
    peakIndex: max > 0 ? clean.indexOf(max) : -1,
  };
}

const WEEKDAY_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** Letra do dia da semana de um dia local ("S", "T"...). */
export function weekdayLetter(day: UsageDay, offset: UtcOffsetMinutes): string {
  return WEEKDAY_SHORT[new Date(day.from + offset * 60 * 1000).getUTCDay()];
}
