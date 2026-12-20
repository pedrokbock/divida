// Contrato de rigidez: qual vale agora e como aplicar um pedido de mudança.
// PROJETO.md, seções 3.4 e 12 (decisões de 17/12/2026).
//
// O histórico é só de inserção: cada pedido cria um contrato novo. Regra de
// substituição: um contrato criado enquanto outro ainda estava agendado (com
// effectiveAt no futuro) cancela esse agendamento. Assim:
// - um novo pedido de afrouxar substitui o afrouxamento agendado (a espera recomeça);
// - endurecer com um afrouxamento agendado cancela o afrouxamento;
// - repetir o contrato atual com um afrouxamento agendado só cancela o agendamento.
// Por causa dessa regra, entre os contratos não cancelados o effectiveAt cresce
// junto com o createdAt, e "o mais recente com effectiveAt <= agora" continua valendo.
import { loosensCategoryRules, normalizeCategoryRules, sameCategoryRules } from './categories';
import { loosensRules, normalizeRules, sameRules } from './rules';
import { loosensTimeLimits, normalizeTimeLimits, sameTimeLimits } from './time-limits';
import {
  CONTRACT_LOCK_MS,
  CONTRACT_LOOSEN_WAIT_MS,
  type AppRule,
  type CategoryRule,
  type Contract,
  type Result,
  type TimeLimitRule,
} from './types';

/** Pedido de mudança das regras por app. */
export interface ContractChange {
  rules: AppRule[];
  /**
   * Regras por categoria (ADR 0015). Omitido: mantém as do contrato ativo. As duas
   * camadas (apps e categorias) passam juntas pela mesma trava e pela mesma espera.
   */
  categoryRules?: CategoryRule[];
  /** Limites de tempo por dia (ADR 0017). Omitido: mantém os do contrato ativo. */
  timeLimits?: TimeLimitRule[];
}

/** Conteúdo comparável de um contrato: regras por app, por categoria e limites de tempo. */
interface Content {
  rules: readonly AppRule[];
  categoryRules: readonly CategoryRule[];
  timeLimits: readonly TimeLimitRule[];
}

function sameContent(a: Content, b: Content): boolean {
  return (
    sameRules(a.rules, b.rules) &&
    sameCategoryRules(a.categoryRules, b.categoryRules) &&
    sameTimeLimits(a.timeLimits, b.timeLimits)
  );
}

function loosensContent(current: Content, next: Content): boolean {
  return (
    loosensRules(current.rules, next.rules) ||
    loosensCategoryRules(current.categoryRules, next.categoryRules) ||
    loosensTimeLimits(current.timeLimits, next.timeLimits)
  );
}

function contentOf(contract: Contract): Content {
  return {
    rules: contract.rules,
    categoryRules: contract.categoryRules ?? [],
    timeLimits: contract.timeLimits ?? [],
  };
}

/** Ordem de criação: createdAt e, no empate, a posição na lista. */
function createdBefore(contracts: readonly Contract[], a: number, b: number): boolean {
  const ca = contracts[a].createdAt;
  const cb = contracts[b].createdAt;
  return ca < cb || (ca === cb && a < b);
}

/**
 * Contratos que continuam valendo no histórico: tira os agendamentos cancelados
 * por um contrato criado depois, enquanto eles ainda não tinham começado a valer.
 */
export function effectiveHistory(contracts: readonly Contract[]): Contract[] {
  return contracts.filter((candidate, i) =>
    contracts.every(
      (other, j) =>
        i === j || !createdBefore(contracts, i, j) || other.createdAt >= candidate.effectiveAt,
    ),
  );
}

/** a vem depois de b? Compara effectiveAt e, no empate, createdAt. */
function isLater(a: Contract, b: Contract): boolean {
  return (
    a.effectiveAt > b.effectiveAt || (a.effectiveAt === b.effectiveAt && a.createdAt >= b.createdAt)
  );
}

/**
 * Contrato que vale em `now`: o mais recente com effectiveAt <= now, ignorando
 * agendamentos cancelados (ver o topo do arquivo). null se nenhum vale ainda.
 */
export function activeContract(contracts: readonly Contract[], now: number): Contract | null {
  let best: Contract | null = null;
  for (const contract of effectiveHistory(contracts)) {
    if (contract.effectiveAt > now) continue;
    if (best === null || isLater(contract, best)) best = contract;
  }
  return best;
}

/**
 * Afrouxamento (ou outro contrato) agendado para depois de `now` e ainda não
 * cancelado, ou null. Útil para a tela mostrar "afrouxa em ...".
 */
export function pendingContract(contracts: readonly Contract[], now: number): Contract | null {
  let best: Contract | null = null;
  for (const contract of effectiveHistory(contracts)) {
    if (contract.effectiveAt <= now) continue;
    if (best === null || contract.createdAt >= best.createdAt) best = contract;
  }
  return best;
}

/**
 * Decide como aplicar uma mudança de alvos:
 * - sem contrato ativo: vale na hora, trava 21 dias;
 * - só endurece (adiciona app, troca "só vídeo curto" por "app inteiro" ou "com dívida"
 *   por "sempre"): vale na hora e renova a trava de 21 dias;
 * - afrouxa (o contrário de qualquer um desses, ver loosensRules): vale em
 *   max(lockedUntil, now + 24h); a trava do novo contrato conta 21 dias a partir do effectiveAt.
 * - igual ao ativo: recusa, a não ser que exista um agendamento; aí o pedido só cancela
 *   o agendamento (vale na hora e mantém a trava do contrato ativo).
 * Contrato sem nenhuma regra é permitido (não bloqueia nada). Qualquer contrato novo
 * substitui o que estiver agendado. Devolve o contrato novo (id fornecido por quem chama).
 */
export function planContractChange(
  contracts: readonly Contract[],
  change: ContractChange,
  id: string,
  now: number,
): Result<Contract> {
  const normalized = normalizeRules(change.rules);
  if (!normalized.ok) return normalized;
  const rules = normalized.value;

  const active = activeContract(contracts, now);
  const categoryChecked = normalizeCategoryRules(
    change.categoryRules ?? active?.categoryRules ?? [],
  );
  if (!categoryChecked.ok) return categoryChecked;
  const categoryRules = categoryChecked.value;
  const limitsChecked = normalizeTimeLimits(change.timeLimits ?? active?.timeLimits ?? []);
  if (!limitsChecked.ok) return limitsChecked;
  const timeLimits = limitsChecked.value;
  const next: Content = { rules, categoryRules, timeLimits };

  const make = (effectiveAt: number, lockedUntil: number): Result<Contract> => ({
    ok: true,
    // Sem regra por categoria, o contrato fica como sempre foi (sem o campo).
    value: {
      id,
      rules,
      ...(categoryRules.length > 0 ? { categoryRules } : {}),
      ...(timeLimits.length > 0 ? { timeLimits } : {}),
      effectiveAt,
      lockedUntil,
      createdAt: now,
    },
  });

  if (active === null) {
    return make(now, now + CONTRACT_LOCK_MS);
  }

  const pending = pendingContract(contracts, now);

  if (sameContent(contentOf(active), next)) {
    if (pending === null) {
      return { ok: false, error: 'O contrato já está assim. Nada mudou.' };
    }
    // Cancela o agendamento sem endurecer nada: mantém a trava atual.
    return make(now, active.lockedUntil);
  }

  if (!loosensContent(contentOf(active), next)) {
    // Endurecer vale na hora e renova a trava de 21 dias.
    return make(now, Math.max(active.lockedUntil, now + CONTRACT_LOCK_MS));
  }

  if (pending !== null && sameContent(contentOf(pending), next)) {
    return { ok: false, error: 'Esse afrouxamento já está agendado.' };
  }
  // Afrouxar: só depois da trava e com espera de 24h a partir do pedido.
  const effectiveAt = Math.max(active.lockedUntil, now + CONTRACT_LOOSEN_WAIT_MS);
  return make(effectiveAt, effectiveAt + CONTRACT_LOCK_MS);
}
