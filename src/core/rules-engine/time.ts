// Aritmética de horário local com fuso explícito. Nunca lê o fuso do aparelho:
// o deslocamento vem por parâmetro (UtcOffsetMinutes, Brasília = -180).
import type { UtcOffsetMinutes } from './types';

const MINUTE_MS = 60 * 1000;

/** Partes da data e hora locais de um instante, no fuso informado. */
export interface LocalParts {
  year: number;
  /** 0 a 11, como no Date. */
  month: number;
  day: number;
  hour: number;
}

/**
 * Converte um instante (epoch ms) nas partes locais. Truque: desloca o instante
 * pelo fuso e lê com os métodos UTC, que não dependem do fuso da máquina.
 */
export function localParts(instant: number, offset: UtcOffsetMinutes): LocalParts {
  const shifted = new Date(instant + offset * MINUTE_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
  };
}

/**
 * Instante (epoch ms) de um horário local, no fuso informado. `day` pode passar
 * do fim do mês (ex.: 32): o Date.UTC normaliza para o mês seguinte.
 */
export function localToInstant(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  offset: UtcOffsetMinutes,
): number {
  return Date.UTC(year, month, day, hour, minute, second, ms) - offset * MINUTE_MS;
}
