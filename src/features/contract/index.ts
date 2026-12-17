// API do contrato. Assinaturas fixadas no início da fase 2; implementação
// (repositório + casos de uso) é do agente do contrato.
import type { Contract, ContractChange, Result } from '@/core/rules-engine';

/** Todos os contratos, do mais antigo pro mais novo (o snapshot precisa do histórico). */
export function loadContracts(): Promise<Contract[]> {
  return Promise.resolve([]);
}

/** Contrato que vale agora e, se houver, o afrouxamento agendado. Reativo. */
export function useContractState(): {
  active: Contract | null;
  scheduled: Contract | null;
} {
  return { active: null, scheduled: null };
}

/** Como a mudança seria aplicada, sem gravar (pra tela explicar "vale na hora" ou "vale em ..."). */
export function previewContractChange(change: ContractChange): Promise<Result<Contract>> {
  void change;
  return Promise.resolve({ ok: false, error: 'Ainda não implementado.' });
}

/** Grava a mudança e recompila o snapshot do bloqueio. */
export function applyContractChange(change: ContractChange): Promise<Result<Contract>> {
  void change;
  return Promise.resolve({ ok: false, error: 'Ainda não implementado.' });
}
