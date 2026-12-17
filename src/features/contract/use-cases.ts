// Casos de uso do contrato: lê o histórico, pede a decisão ao rules-engine,
// grava e recompila o snapshot do bloqueio. A regra em si fica no rules-engine.
import {
  planContractChange,
  type Contract,
  type ContractChange,
  type Result,
} from '@/core/rules-engine';
import { refreshGuardSnapshot } from '@/features/tasks';
import { newId } from '@/lib/id';
import { now as clockNow } from '@/lib/clock';

import { hasAnyTarget, normalizeChange } from './mapping';
import { readAllContracts, saveContractReplacingPending } from './repository';

/**
 * Só os contratos que já valem em `now`. Agendados (effectiveAt no futuro) ficam
 * de fora: a mudança nova é decidida sobre o que vale agora e substitui o pedido
 * pendente (ver saveContractReplacingPending).
 */
function effectiveHistory(contracts: readonly Contract[], now: number): Contract[] {
  return contracts.filter((c) => c.effectiveAt <= now);
}

function plan(
  contracts: readonly Contract[],
  change: ContractChange,
  id: string,
  now: number,
): Result<Contract> {
  const normalized = normalizeChange(change);
  const history = effectiveHistory(contracts, now);
  if (history.length === 0 && !hasAnyTarget(normalized)) {
    return { ok: false, error: 'Escolha pelo menos um alvo pra assinar o contrato.' };
  }
  return planContractChange(history, normalized, id, now);
}

export async function loadContracts(): Promise<Contract[]> {
  return readAllContracts();
}

export async function previewContractChange(change: ContractChange): Promise<Result<Contract>> {
  const contracts = await readAllContracts();
  return plan(contracts, change, 'preview', clockNow());
}

// Fila simples: duas mudanças seguidas (toque duplo) não leem o mesmo histórico.
let queue: Promise<unknown> = Promise.resolve();

export function applyContractChange(change: ContractChange): Promise<Result<Contract>> {
  const run = queue.then(() => doApply(change));
  queue = run.catch(() => undefined);
  return run;
}

async function doApply(change: ContractChange): Promise<Result<Contract>> {
  const contracts = await readAllContracts();
  const now = clockNow();
  const planned = plan(contracts, change, newId(), now);
  if (!planned.ok) return planned;
  try {
    await saveContractReplacingPending(planned.value, now);
  } catch (e) {
    console.warn('[contrato] falha ao gravar o contrato', e);
    return { ok: false, error: 'Não foi possível gravar o contrato. Tente de novo.' };
  }
  try {
    await refreshGuardSnapshot();
  } catch (e) {
    // O contrato já está gravado; o snapshot se recompila de novo ao voltar pro app.
    console.warn('[contrato] falha ao recompilar o snapshot', e);
  }
  return planned;
}
