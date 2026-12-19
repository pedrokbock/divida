// API do contrato. Assinaturas fixadas no início da fase 2.
// Repositório em repository.ts, casos de uso em use-cases.ts, hook em use-contract-state.ts.
import type { Contract, ContractChange, Result } from '@/core/rules-engine';

import * as useCases from './use-cases';
import { useContractStateImpl } from './use-contract-state';

/** Todos os contratos, do mais antigo pro mais novo (o snapshot precisa do histórico). */
export function loadContracts(): Promise<Contract[]> {
  return useCases.loadContracts();
}

/** Contrato que vale agora e, se houver, o afrouxamento agendado. Reativo. */
export function useContractState(): {
  active: Contract | null;
  scheduled: Contract | null;
} {
  return useContractStateImpl();
}

/** Como a mudança seria aplicada, sem gravar (pra tela explicar "vale na hora" ou "vale em ..."). */
export function previewContractChange(change: ContractChange): Promise<Result<Contract>> {
  return useCases.previewContractChange(change);
}

/** Grava a mudança e recompila o snapshot do bloqueio. */
export function applyContractChange(change: ContractChange): Promise<Result<Contract>> {
  return useCases.applyContractChange(change);
}
