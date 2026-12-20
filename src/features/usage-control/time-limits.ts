// Limite de tempo por dia (ADR 0017): casos de uso. O limite mora no contrato (trava
// de 21 dias, espera de 24h pra afrouxar), como as regras por categoria. O contador
// de uso do dia fica no Kotlin; o JS só descreve o limite no snapshot.
import {
  activeContract,
  withTimeLimit,
  type Contract,
  type Result,
  type TimeLimitRule,
} from '@/core/rules-engine';
import { applyContractChange, loadContracts, previewContractChange } from '@/features/contract';
import { now } from '@/lib/clock';

/** Limites do contrato ativo, a partir do estado reativo do contrato. */
export function timeLimitsOf(active: Contract | null): TimeLimitRule[] {
  return [...(active?.timeLimits ?? [])];
}

async function changeFor(limit: TimeLimitRule, dailyMs: number | null) {
  const active = activeContract(await loadContracts(), now());
  return {
    rules: active?.rules ?? [],
    categoryRules: active?.categoryRules ?? [],
    timeLimits: withTimeLimit(timeLimitsOf(active), limit, dailyMs),
  };
}

/**
 * Como a mudança seria aplicada, sem gravar: vale na hora (põe ou diminui) ou em tal
 * data (tira ou aumenta: trava de 21 dias e espera de 24h). `dailyMs` null tira o limite.
 */
export async function previewTimeLimit(
  limit: TimeLimitRule,
  dailyMs: number | null,
): Promise<Result<Contract>> {
  return previewContractChange(await changeFor(limit, dailyMs));
}

/** Põe, troca ou tira (`dailyMs` null) o limite de um app ou categoria, passando pelo contrato. */
export async function setTimeLimit(
  limit: TimeLimitRule,
  dailyMs: number | null,
): Promise<Result<Contract>> {
  return applyContractChange(await changeFor(limit, dailyMs));
}
