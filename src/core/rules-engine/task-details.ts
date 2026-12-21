// Descrição e duração da tarefa (campos livres: não mexem em prazo nem em dívida,
// então valem em qualquer fase, até depois de a tarefa travar).
import type { Result } from './types';

export const DESCRIPTION_MAX_LENGTH = 5000;
export const DURATION_MIN_MINUTES = 1;
export const DURATION_MAX_MINUTES = 24 * 60;
/** Atalhos de duração mostrados na criação e no detalhe. */
export const DURATION_PRESETS: readonly number[] = [5, 15, 30, 45, 60, 90, 120];

/** Texto sem espaços sobrando nas pontas; vazio vira null. */
export function normalizeDescription(value: string | null | undefined): Result<string | null> {
  if (value === null || value === undefined) return { ok: true, value: null };
  const text = value.replace(/\r\n/g, '\n').trim();
  if (text === '') return { ok: true, value: null };
  if (Array.from(text).length > DESCRIPTION_MAX_LENGTH) {
    return { ok: false, error: `A descrição passa de ${DESCRIPTION_MAX_LENGTH} caracteres.` };
  }
  return { ok: true, value: text };
}

/** Minutos inteiros de 1 a 1440; nulo ou 0 = sem duração. */
export function normalizeDuration(value: number | null | undefined): Result<number | null> {
  if (value === null || value === undefined || value === 0) return { ok: true, value: null };
  if (!Number.isInteger(value) || value < DURATION_MIN_MINUTES || value > DURATION_MAX_MINUTES) {
    return { ok: false, error: 'A duração vai de 1 minuto a 24 horas.' };
  }
  return { ok: true, value };
}

/** "15 min", "1h", "1h30". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}
