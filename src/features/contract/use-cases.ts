// Casos de uso do contrato: lê o histórico, pede a decisão ao rules-engine,
// grava e recompila o snapshot do bloqueio. A regra em si fica no rules-engine.
import {
  activeContract,
  planContractChange,
  type Contract,
  type ContractChange,
  type Result,
} from '@/core/rules-engine';
import { refreshGuardSnapshot } from '@/features/tasks';
import { newId } from '@/lib/id';
import { now as clockNow } from '@/lib/clock';

import { hasAnyRule } from './mapping';
import { insertContract, readAllContracts } from './repository';

/**
 * O histórico vai inteiro pro rules-engine: ele decide o que já vale, o que está
 * agendado e o que um pedido novo cancela. O banco é só de inserção.
 */
function plan(
  contracts: readonly Contract[],
  change: ContractChange,
  id: string,
  now: number,
): Result<Contract> {
  if (!hasAnyRule(change)) {
    // ADR 0011: a lista da dívida não fica vazia, senão a dívida não cobra nada.
    return activeContract(contracts, now) === null
      ? { ok: false, error: 'Escolha pelo menos um app pra assinar o contrato.' }
      : {
          ok: false,
          error:
            'O contrato precisa de pelo menos uma regra. Ponha um app na lista da dívida antes de tirar a última.',
        };
  }
  return planContractChange(contracts, change, id, now);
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
    await insertContract(planned.value);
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
