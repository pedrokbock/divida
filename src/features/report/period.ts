// Períodos do relatório: semana (segunda a domingo no fuso local) e período do
// contrato vigente. Funções puras: recebem `now` e o fuso (UtcOffsetMinutes) de
// quem chama, como o rules-engine. Truque do fuso: desloca o instante e lê com
// os métodos UTC, que não dependem do fuso da máquina.
import type { UtcOffsetMinutes } from '@/core/rules-engine';

const MINUTE_MS = 60 * 1000;
export const DAY_MS = 24 * 60 * MINUTE_MS;
export const WEEK_MS = 7 * DAY_MS;

/** Intervalo meio aberto: [from, to). */
export interface Range {
  from: number;
  to: number;
}

function shifted(instant: number, offset: UtcOffsetMinutes): Date {
  return new Date(instant + offset * MINUTE_MS);
}

/** Dia local do instante, "AAAA-MM-DD" (chave da tabela usage_daily). */
export function dayKey(instant: number, offset: UtcOffsetMinutes): string {
  const d = shifted(instant, offset);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${d.getUTCFullYear()}-${mm}-${dd}`;
}

/** Meia-noite local do dia do instante, somando `days` dias. */
export function startOfLocalDay(instant: number, offset: UtcOffsetMinutes, days = 0): number {
  const d = shifted(instant, offset);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + days) - offset * MINUTE_MS;
}

/** Segunda-feira 00h00 (local) da semana do instante. */
export function startOfWeek(instant: number, offset: UtcOffsetMinutes): number {
  // getUTCDay: 0 = domingo. Dias desde segunda: domingo vale 6.
  const sinceMonday = (shifted(instant, offset).getUTCDay() + 6) % 7;
  return startOfLocalDay(instant, offset, -sinceMonday);
}

/** Semana inteira (segunda 00h00 até a segunda seguinte), `weeksBack` semanas atrás. */
export function weekRange(now: number, offset: UtcOffsetMinutes, weeksBack = 0): Range {
  const monday = startOfWeek(now, offset);
  const from = startOfLocalDay(monday, offset, -7 * weeksBack);
  return { from, to: startOfLocalDay(from, offset, 7) };
}

/** Um dia local que encosta no intervalo, com os limites do dia inteiro. */
export interface LocalDay {
  day: string;
  from: number;
  to: number;
}

/** Dias locais que têm algum pedaço dentro de [from, to), em ordem. */
export function localDays(range: Range, offset: UtcOffsetMinutes): LocalDay[] {
  const days: LocalDay[] = [];
  if (range.to <= range.from) return days;
  let from = startOfLocalDay(range.from, offset);
  while (from < range.to) {
    const to = startOfLocalDay(from, offset, 1);
    days.push({ day: dayKey(from, offset), from, to });
    from = to;
  }
  return days;
}

// ---------- Período escolhido na tela ----------

export type ReportPeriodKind = 'this_week' | 'last_week' | 'contract';

/** O pedaço do contrato que o período precisa. */
export interface ContractWindow {
  effectiveAt: number;
  lockedUntil: number;
}

export interface ReportPeriod {
  kind: ReportPeriodKind;
  /** Intervalo medido: nunca passa de `now`. */
  range: Range;
  /** Fim "de calendário": domingo à meia-noite na semana, fim da trava no contrato. */
  nominalEnd: number;
  /** Com o que comparar (mesmo trecho da semana anterior), ou null. */
  compare: Range | null;
}

/**
 * Resolve o período da tela:
 * - semana atual: de segunda 00h00 até agora; compara com a semana anterior até o
 *   mesmo ponto (mesma duração), pra não comparar semana pela metade com semana cheia;
 * - semana anterior: a semana cheia; compara com a semana antes dela;
 * - contrato: do effectiveAt do contrato que vale agora até agora; sem comparação.
 *   null quando não há contrato valendo.
 */
export function resolvePeriod(
  kind: ReportPeriodKind,
  now: number,
  offset: UtcOffsetMinutes,
  contract: ContractWindow | null,
): ReportPeriod | null {
  if (kind === 'this_week') {
    const week = weekRange(now, offset, 0);
    const previous = weekRange(now, offset, 1);
    const elapsed = now - week.from;
    return {
      kind,
      range: { from: week.from, to: now },
      nominalEnd: week.to,
      compare: { from: previous.from, to: Math.min(previous.from + elapsed, previous.to) },
    };
  }
  if (kind === 'last_week') {
    const week = weekRange(now, offset, 1);
    return { kind, range: week, nominalEnd: week.to, compare: weekRange(now, offset, 2) };
  }
  if (contract === null || contract.effectiveAt > now) return null;
  return {
    kind,
    range: { from: contract.effectiveAt, to: now },
    nominalEnd: contract.lockedUntil,
    compare: null,
  };
}
