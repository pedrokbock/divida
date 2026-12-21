// Limite de tempo por dia (ADR 0017 e 0019): casos de uso. O limite mora no contrato
// (trava de 21 dias, espera de 24h pra afrouxar), como as regras por categoria. O
// contador de uso do dia fica no Kotlin; o JS só descreve o limite no snapshot.
import {
  activeContract,
  withTimeLimit,
  type AppRule,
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

/** O contrato ativo no momento (lido do banco), pra montar o pedido de mudança. */
async function activeNow(): Promise<Contract | null> {
  return activeContract(await loadContracts(), now());
}

function changeFor(
  active: Contract | null,
  timeLimits: TimeLimitRule[],
  initialRules: readonly AppRule[] = [],
) {
  return {
    // Sem contrato, o primeiro nasce com a lista da dívida que a tela mostrou ao assinar.
    rules: active?.rules ?? [...initialRules],
    categoryRules: active?.categoryRules ?? [],
    timeLimits,
  };
}

/**
 * Como a lista nova de limites seria aplicada, sem gravar: vale na hora (põe ou
 * diminui) ou em tal data (tira, aumenta ou tira um alvo: trava de 21 dias e espera de 24h).
 */
export async function previewTimeLimits(
  next: TimeLimitRule[],
  initialRules: readonly AppRule[] = [],
): Promise<Result<Contract>> {
  return previewContractChange(changeFor(await activeNow(), next, initialRules));
}

/** Grava a lista nova de limites, passando pelo contrato. */
export async function saveTimeLimits(
  next: TimeLimitRule[],
  initialRules: readonly AppRule[] = [],
): Promise<Result<Contract>> {
  return applyContractChange(changeFor(await activeNow(), next, initialRules));
}

/** Põe ou troca um limite (pela chave dele) e devolve a lista que ficaria. */
export function upsertLimit(
  current: readonly TimeLimitRule[],
  limit: TimeLimitRule,
): TimeLimitRule[] {
  return withTimeLimit(current, limit, limit.dailyMs);
}

/** Tira um limite e devolve a lista que ficaria. */
export function removeLimit(
  current: readonly TimeLimitRule[],
  limit: TimeLimitRule,
): TimeLimitRule[] {
  return withTimeLimit(current, limit, null);
}

/** Como o limite seria aplicado, sem gravar. `dailyMs` null tira o limite. */
export async function previewTimeLimit(
  limit: TimeLimitRule,
  dailyMs: number | null,
): Promise<Result<Contract>> {
  const active = await activeNow();
  return previewContractChange(
    changeFor(active, withTimeLimit(timeLimitsOf(active), limit, dailyMs)),
  );
}

/** Põe, troca ou tira (`dailyMs` null) um limite, passando pelo contrato. */
export async function setTimeLimit(
  limit: TimeLimitRule,
  dailyMs: number | null,
): Promise<Result<Contract>> {
  const active = await activeNow();
  return applyContractChange(
    changeFor(active, withTimeLimit(timeLimitsOf(active), limit, dailyMs)),
  );
}
