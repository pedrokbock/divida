// Funções puras sobre o histórico de contratos, usadas pelo hook reativo.
import type { Contract } from '@/core/rules-engine';

/** Afrouxamento agendado: o contrato mais novo com effectiveAt depois de `now`. */
export function scheduledContract(contracts: readonly Contract[], now: number): Contract | null {
  let found: Contract | null = null;
  for (const c of contracts) {
    if (c.effectiveAt > now && (!found || c.createdAt >= found.createdAt)) found = c;
  }
  return found;
}

/** Próximo instante, depois de `now`, em que o estado muda (o mais cedo dos agendados). */
export function nextChangeAt(contracts: readonly Contract[], now: number): number | null {
  let next: number | null = null;
  for (const c of contracts) {
    if (c.effectiveAt > now && (next === null || c.effectiveAt < next)) next = c.effectiveAt;
  }
  return next;
}
