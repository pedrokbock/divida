// Acesso à tabela `contract`. Só este arquivo fala com o banco nesta frente.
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
 * Grava o contrato novo. O histórico é só de inserção: um agendamento substituído
 * continua no banco e o rules-engine o ignora (ver effectiveHistory em contract.ts).
 */
export async function insertContract(c: Contract): Promise<void> {
  await db.insert(contract).values(contractToRow(c));
}
