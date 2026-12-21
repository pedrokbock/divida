// Lógica pura do agendador (calendário do mês, atalhos e contagem por dia). Sem relógio:
// `now` e o fuso entram por parâmetro. As telas só desenham o que sai daqui.
import type { UtcOffsetMinutes } from '@/core/rules-engine';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const WEEKDAY_HEADERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;
const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;
const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

export interface CalendarCell {
  /** 'AAAA-MM-DD'. */
  iso: string;
  day: number;
  /** Dia do mês exibido (os outros completam a primeira e a última semana). */
  inMonth: boolean;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function isoOf(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month, day));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** 'AAAA-MM-DD' do dia local de um instante. */
export function isoOfInstant(at: number, offset: UtcOffsetMinutes): string {
  const d = new Date(at + offset * MINUTE_MS);
  return isoOf(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function parseIso(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { year: y, month: m - 1, day: d };
}

/** Instante do horário `hour`:`minute` do dia local 'AAAA-MM-DD'. */
export function localInstant(
  iso: string,
  hour: number,
  minute: number,
  offset: UtcOffsetMinutes,
): number {
  const { year, month, day } = parseIso(iso);
  return Date.UTC(year, month, day, hour, minute) - offset * MINUTE_MS;
}

/** Dia da semana (0 = domingo) de 'AAAA-MM-DD'. */
export function weekdayOfIso(iso: string): number {
  const { year, month, day } = parseIso(iso);
  return new Date(Date.UTC(year, month, day)).getUTCDay();
}

/** Soma `delta` dias a 'AAAA-MM-DD'. */
export function addDaysIso(iso: string, delta: number): string {
  const { year, month, day } = parseIso(iso);
  return isoOf(year, month, day + delta);
}

/** Semanas (domingo a sábado) que cobrem o mês `month` (0 a 11). */
export function monthGrid(year: number, month: number): CalendarCell[][] {
  const first = new Date(Date.UTC(year, month, 1));
  const lead = first.getUTCDay();
  const total = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const weeks = Math.ceil((lead + total) / 7);
  const out: CalendarCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const row: CalendarCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(Date.UTC(year, month, 1 - lead + w * 7 + d));
      row.push({
        iso: isoOf(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
        day: date.getUTCDate(),
        inMonth: date.getUTCMonth() === month,
      });
    }
    out.push(row);
  }
  return out;
}

export function shiftMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const index = month + delta;
  return { year: year + Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
}

/** "dezembro de 2026". */
export function monthTitle(year: number, month: number): string {
  return `${MONTH_NAMES[month]} de ${year}`;
}

/** Quantas tarefas caem em cada dia local. `null` (sem data) não conta. */
export function countByDay(
  instants: readonly (number | null)[],
  offset: UtcOffsetMinutes,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const at of instants) {
    if (at === null || !Number.isFinite(at)) continue;
    const iso = isoOfInstant(at, offset);
    out[iso] = (out[iso] ?? 0) + 1;
  }
  return out;
}

export type ShortcutKey = 'today' | 'tomorrow' | 'weekend' | 'next_week';

export interface ScheduleShortcut {
  key: ShortcutKey;
  label: string;
  iso: string;
  /** Dia da semana curto ("sáb"). */
  hint: string;
}

/**
 * Atalhos do agendador: Hoje, Amanhã, Fim de semana (o sábado; no domingo, hoje) e
 * Próxima semana (a próxima segunda). Sem repetir o mesmo dia (amanhã já é sábado:
 * o atalho do fim de semana sai).
 */
export function scheduleShortcuts(now: number, offset: UtcOffsetMinutes): ScheduleShortcut[] {
  const today = isoOfInstant(now, offset);
  const wd = weekdayOfIso(today);
  const tomorrow = addDaysIso(today, 1);
  const weekend = wd === 0 ? today : addDaysIso(today, (6 - wd + 7) % 7);
  const nextWeek = addDaysIso(today, (1 - wd + 7) % 7 || 7);
  const list: ScheduleShortcut[] = [
    { key: 'today', label: 'Hoje', iso: today, hint: WEEKDAY_SHORT[wd] },
    {
      key: 'tomorrow',
      label: 'Amanhã',
      iso: tomorrow,
      hint: WEEKDAY_SHORT[weekdayOfIso(tomorrow)],
    },
    {
      key: 'weekend',
      label: 'Fim de semana',
      iso: weekend,
      hint: WEEKDAY_SHORT[weekdayOfIso(weekend)],
    },
    { key: 'next_week', label: 'Próxima semana', iso: nextWeek, hint: WEEKDAY_SHORT[1] },
  ];
  const seen = new Set<string>();
  return list.filter((s) => {
    if (seen.has(s.iso)) return false;
    seen.add(s.iso);
    return true;
  });
}

/** Dias entre dois 'AAAA-MM-DD' (b - a). */
export function daysBetweenIso(a: string, b: string): number {
  const pa = parseIso(a);
  const pb = parseIso(b);
  return Math.round(
    (Date.UTC(pb.year, pb.month, pb.day) - Date.UTC(pa.year, pa.month, pa.day)) / DAY_MS,
  );
}
