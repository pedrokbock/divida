// Hora confiável a partir de uma âncora do servidor (docs/sync-remoto.md, seção 5).
// Funções puras: o relógio do aparelho e o monotônico entram por parâmetro.
//
// Ideia: numa resposta do servidor medimos o monotônico antes e depois. A hora do
// servidor corresponde ao meio da viagem. Daí em diante, hora confiável = hora da
// âncora + quanto o monotônico andou. Mudar o relógio de parede não afeta o
// monotônico; reiniciar o aparelho zera o monotônico e invalida a âncora.
import type { DeviceClock, TrustedTime } from './protocol';

export interface TimeAnchor {
  /** Hora do servidor estimada no instante `elapsed`. */
  serverTime: number;
  /** Monotônico do aparelho nesse instante. */
  elapsed: number;
  /** Ida e volta da requisição que gerou a âncora. */
  rttMs: number;
  bootId: string | null;
}

/** Âncora vale no máximo isto sem ser renovada (deriva e pausas do monotônico). */
export const ANCHOR_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Viagem mais longa que isto não serve de âncora (margem de erro grande demais). */
export const ANCHOR_MAX_RTT_MS = 10 * 1000;
/** Deriva assumida do relógio monotônico: 100 ppm (0,1 ms por segundo). */
const DRIFT_PER_MS = 100 / 1_000_000;
/** Diferença entre parede e hora confiável a partir da qual vale registrar relógio adulterado. */
export const CLOCK_SKEW_ALERT_MS = 2 * 60 * 1000;

/** Monta a âncora de uma ida e volta. Devolve null se a medida não presta. */
export function anchorFromRoundTrip(sample: {
  sentElapsed: number;
  receivedElapsed: number;
  serverTime: number;
  bootId: string | null;
}): TimeAnchor | null {
  const rttMs = sample.receivedElapsed - sample.sentElapsed;
  if (!Number.isFinite(rttMs) || rttMs < 0 || rttMs > ANCHOR_MAX_RTT_MS) return null;
  if (!Number.isFinite(sample.serverTime)) return null;
  return {
    serverTime: sample.serverTime,
    elapsed: sample.sentElapsed + rttMs / 2,
    rttMs,
    bootId: sample.bootId,
  };
}

/** Entre duas âncoras, fica a de menor ida e volta se ambas forem do mesmo boot; senão a nova. */
export function betterAnchor(current: TimeAnchor | null, next: TimeAnchor): TimeAnchor {
  if (!current || current.bootId !== next.bootId) return next;
  // Âncora antiga perde precisão com a deriva: compara a margem de erro de cada uma agora.
  const age = next.elapsed - current.elapsed;
  const currentError = current.rttMs / 2 + age * DRIFT_PER_MS;
  return currentError < next.rttMs / 2 ? current : next;
}

function deviceTime(clock: DeviceClock): TrustedTime {
  return { now: clock.wall, source: 'device', uncertaintyMs: null, anchoredAt: null };
}

/**
 * Hora confiável agora. Cai para a hora do aparelho (falha aberta, como o resto do
 * app) quando não há âncora, o aparelho reiniciou, o monotônico é desconhecido ou a
 * âncora passou de `maxAgeMs`.
 */
export function trustedNow(
  anchor: TimeAnchor | null,
  clock: DeviceClock,
  maxAgeMs: number = ANCHOR_MAX_AGE_MS,
): TrustedTime {
  if (!anchor || clock.elapsed === null) return deviceTime(clock);
  if (anchor.bootId !== null && clock.bootId !== null && anchor.bootId !== clock.bootId) {
    return deviceTime(clock);
  }
  const age = clock.elapsed - anchor.elapsed;
  // Monotônico andou para trás: houve boot sem bootId informado.
  if (age < 0 || age > maxAgeMs) return deviceTime(clock);
  return {
    now: Math.round(anchor.serverTime + age),
    source: 'server',
    uncertaintyMs: Math.ceil(anchor.rttMs / 2 + age * DRIFT_PER_MS),
    anchoredAt: anchor.serverTime,
  };
}

/**
 * Quanto o relógio de parede está adiantado (+) ou atrasado (−) em relação à hora
 * confiável; null se a hora confiável é o próprio aparelho.
 */
export function clockSkew(trusted: TrustedTime, clock: DeviceClock): number | null {
  if (trusted.source !== 'server') return null;
  return clock.wall - trusted.now;
}

/** O relógio do aparelho foi mexido além da margem? (vira guard_event 'clock_skew'). */
export function isClockTampered(trusted: TrustedTime, clock: DeviceClock): boolean {
  const skew = clockSkew(trusted, clock);
  if (skew === null) return false;
  return Math.abs(skew) > CLOCK_SKEW_ALERT_MS + (trusted.uncertaintyMs ?? 0);
}
