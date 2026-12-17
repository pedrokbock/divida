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
import {
  ALL_APP_TARGETS,
  ALL_CONTENT_TARGETS,
  CONTRACT_LOCK_MS,
  CONTRACT_LOOSEN_WAIT_MS,
  type AppTarget,
  type ContentTarget,
  type Contract,
  type Result,
} from './types';

/** Pedido de mudança de alvos. */
export interface ContractChange {
  apps: AppTarget[];
  content: ContentTarget[];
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

/** Tira repetidos, recusa alvo desconhecido e põe na ordem canônica. */
function normalize<T extends string>(values: readonly T[], all: readonly T[]): T[] | null {
  if (values.some((value) => !all.includes(value))) return null;
  return all.filter((target) => values.includes(target));
}

function sameTargets(
  a: { apps: AppTarget[]; content: ContentTarget[] },
  b: ContractChange,
): boolean {
  return (
    a.apps.length === b.apps.length &&
    a.content.length === b.content.length &&
    a.apps.every((app) => b.apps.includes(app)) &&
    a.content.every((item) => b.content.includes(item))
  );
}

/**
 * Decide como aplicar uma mudança de alvos:
 * - sem contrato ativo: vale na hora, trava 21 dias;
 * - só endurece (adiciona alvos, não remove): vale na hora e renova a trava de 21 dias;
 * - afrouxa (remove algum alvo): vale em max(lockedUntil, now + 24h); a trava do novo
 *   contrato conta 21 dias a partir do effectiveAt.
 * - igual ao ativo: recusa, a não ser que exista um agendamento; aí o pedido só cancela
 *   o agendamento (vale na hora e mantém a trava do contrato ativo).
 * Contrato sem nenhum alvo é permitido (não bloqueia nada). Qualquer contrato novo
 * substitui o que estiver agendado. Devolve o contrato novo (id fornecido por quem chama).
 */
export function planContractChange(
  contracts: readonly Contract[],
  change: ContractChange,
  id: string,
  now: number,
): Result<Contract> {
  const apps = normalize(change.apps, ALL_APP_TARGETS);
  const content = normalize(change.content, ALL_CONTENT_TARGETS);
  if (apps === null || content === null) {
    return { ok: false, error: 'O contrato tem um alvo desconhecido.' };
  }
  const target: ContractChange = { apps, content };

  const make = (effectiveAt: number, lockedUntil: number): Result<Contract> => ({
    ok: true,
    value: { id, apps, content, effectiveAt, lockedUntil, createdAt: now },
  });

  const active = activeContract(contracts, now);
  if (active === null) {
    return make(now, now + CONTRACT_LOCK_MS);
  }

  const removesSomething =
    active.apps.some((app) => !apps.includes(app)) ||
    active.content.some((item) => !content.includes(item));
  const pending = pendingContract(contracts, now);

  if (sameTargets(active, target)) {
    if (pending === null) {
      return { ok: false, error: 'O contrato já está assim. Nada mudou.' };
    }
    // Cancela o agendamento sem endurecer nada: mantém a trava atual.
    return make(now, active.lockedUntil);
  }

  if (!removesSomething) {
    // Endurecer vale na hora e renova a trava de 21 dias.
    return make(now, Math.max(active.lockedUntil, now + CONTRACT_LOCK_MS));
  }

  if (pending !== null && sameTargets(pending, target)) {
    return { ok: false, error: 'Esse afrouxamento já está agendado.' };
  }
  // Afrouxar: só depois da trava e com espera de 24h a partir do pedido.
  const effectiveAt = Math.max(active.lockedUntil, now + CONTRACT_LOOSEN_WAIT_MS);
  return make(effectiveAt, effectiveAt + CONTRACT_LOCK_MS);
}
