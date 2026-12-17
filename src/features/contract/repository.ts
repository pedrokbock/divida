// Acesso à tabela `contract`. Só este arquivo fala com o banco nesta frente.
import { gt } from 'drizzle-orm';

import type { Contract } from '@/core/rules-engine';
import { db } from '@/data/db';
import { contract } from '@/data/schema';

import { contractToRow, rowsToContracts } from './mapping';

/** Consulta de todas as linhas (usada também pelo hook reativo). */
export function selectAllContractsQuery() {
  return db.select().from(contract);
}

/** Todos os contratos válidos, do mais antigo pro mais novo. */
export async function readAllContracts(): Promise<Contract[]> {
  const rows = await selectAllContractsQuery();
  return rowsToContracts(rows);
}

/**
 * Grava o contrato novo e, na mesma transação, apaga os agendados que ainda não
 * valem em `now` (só pode haver um afrouxamento pendente; qualquer mudança nova
 * substitui o pedido anterior).
 */
export async function saveContractReplacingPending(c: Contract, now: number): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(contract).where(gt(contract.effectiveAt, now));
    await tx.insert(contract).values(contractToRow(c));
  });
}
