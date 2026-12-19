// Relógio do app. O rules-engine é puro e recebe `now` e o fuso como parâmetro;
// quem está do lado da plataforma pega os valores daqui (e testes podem mockar).
import type { UtcOffsetMinutes } from '@/core/rules-engine';

export function now(): number {
  return Date.now();
}

/** Fuso local no instante `at`, em minutos (Brasília = -180). */
export function utcOffset(at: number = now()): UtcOffsetMinutes {
  return -new Date(at).getTimezoneOffset();
}
