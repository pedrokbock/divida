// Datas e prazos por extenso, em pt-BR. Funções puras: recebem `now` de quem chama.
import {
  addDays,
  differenceInCalendarDays,
  format,
  formatDistanceStrict,
  isSameYear,
} from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';

import type { TaskKind } from '@/core/rules-engine';

/** "23h59", "14h", "9h05". */
export function formatTime(at: number): string {
  const d = new Date(at);
  const minutes = d.getMinutes();
  return minutes === 0 ? `${d.getHours()}h` : `${d.getHours()}h${String(minutes).padStart(2, '0')}`;
}

/** "hoje", "amanhã", "ontem", "sexta-feira, 19 de dezembro" (com ano se for outro). */
export function formatDay(at: number, now: number): string {
  const diff = differenceInCalendarDays(at, now);
  if (diff === 0) return 'hoje';
  if (diff === 1) return 'amanhã';
  if (diff === -1) return 'ontem';
  const pattern = isSameYear(at, now) ? "EEEE, d 'de' MMMM" : "d 'de' MMMM 'de' yyyy";
  return format(at, pattern, { locale: ptBR });
}

/** "hoje às 23h59", "sexta-feira, 19 de dezembro às 14h". */
export function formatWhen(at: number, now: number): string {
  return `${formatDay(at, now)} às ${formatTime(at)}`;
}

/** Igual a formatWhen, com a primeira letra maiúscula (pra começo de frase). */
export function formatWhenCapitalized(at: number, now: number): string {
  return capitalize(formatWhen(at, now));
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "2 horas", "5 minutos", "3 dias". */
export function formatDistance(from: number, to: number): string {
  return formatDistanceStrict(from, to, { locale: ptBR });
}

/** "trava em 34 min", "trava em menos de 1 min". */
export function formatLocksIn(draftEndsAt: number, now: number): string {
  const minutes = Math.ceil((draftEndsAt - now) / 60_000);
  if (minutes <= 1) return 'trava em menos de 1 min';
  return `trava em ${minutes} min`;
}

export const KIND_LABEL: Record<TaskKind, string> = {
  end_of_day: 'Fim do dia',
  timed: 'Com horário',
};

/** Fim do dia local (23h59min59.999s) do dia de `at`. */
export function endOfLocalDay(at: number): number {
  const d = new Date(at);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

/** Início do dia local de `at`, somando `days` dias. */
export function startOfLocalDay(at: number, days = 0): number {
  const d = addDays(new Date(at), days);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Primeiro horário de 15 em 15 min que é >= `at`. */
export function nextSlot(at: number): number {
  const d = new Date(at);
  d.setSeconds(0, 0);
  const rest = d.getMinutes() % 15;
  if (rest !== 0 || d.getTime() < at) d.setMinutes(d.getMinutes() + (15 - rest));
  return d.getTime();
}
