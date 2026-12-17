// Conversão entre a linha da tabela `contract` (SQLite) e o tipo `Contract` do domínio.
// Funções puras: não abrem o banco, pra serem testadas sem mock.
import { z } from 'zod';

import {
  ALL_APP_TARGETS,
  ALL_CONTENT_TARGETS,
  type AppTarget,
  type ContentTarget,
  type Contract,
  type ContractChange,
} from '@/core/rules-engine';
import type { contract } from '@/data/schema';

export type ContractRow = typeof contract.$inferSelect;

// Os literais repetem AppTarget/ContentTarget; o retorno de rowToContract confere o tipo.
const appsSchema = z.array(z.enum(['tiktok', 'kwai']));
const contentSchema = z.array(z.enum(['instagram_reels', 'youtube_shorts']));

/** Remove repetidos e põe na ordem fixa das constantes, pra comparar e gravar sempre igual. */
export function normalizeApps(apps: readonly AppTarget[]): AppTarget[] {
  return ALL_APP_TARGETS.filter((a) => apps.includes(a));
}

export function normalizeContent(content: readonly ContentTarget[]): ContentTarget[] {
  return ALL_CONTENT_TARGETS.filter((c) => content.includes(c));
}

export function normalizeChange(change: ContractChange): ContractChange {
  return { apps: normalizeApps(change.apps), content: normalizeContent(change.content) };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Linha do banco para `Contract`. Devolve null se o JSON estiver corrompido ou com
 * alvo desconhecido: quem chama ignora a linha e registra (falha aberta, nada trava).
 */
export function rowToContract(row: ContractRow): Contract | null {
  const apps = appsSchema.safeParse(parseJson(row.appsJson));
  const content = contentSchema.safeParse(parseJson(row.contentJson));
  if (!apps.success || !content.success) return null;
  return {
    id: row.id,
    apps: normalizeApps(apps.data),
    content: normalizeContent(content.data),
    effectiveAt: row.effectiveAt,
    lockedUntil: row.lockedUntil,
    createdAt: row.createdAt,
  };
}

export function contractToRow(c: Contract): ContractRow {
  return {
    id: c.id,
    appsJson: JSON.stringify(normalizeApps(c.apps)),
    contentJson: JSON.stringify(normalizeContent(c.content)),
    effectiveAt: c.effectiveAt,
    lockedUntil: c.lockedUntil,
    createdAt: c.createdAt,
  };
}

/**
 * Converte várias linhas, do mais antigo pro mais novo (createdAt, depois id).
 * Linha inválida é ignorada e registrada no log.
 */
export function rowsToContracts(rows: readonly ContractRow[]): Contract[] {
  const out: Contract[] = [];
  for (const row of rows) {
    const c = rowToContract(row);
    if (c) out.push(c);
    else console.warn(`[contrato] linha ${row.id} com JSON inválido foi ignorada`);
  }
  return out.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Os dois contratos têm exatamente os mesmos alvos? */
export function sameTargets(a: ContractChange, b: ContractChange): boolean {
  const na = normalizeChange(a);
  const nb = normalizeChange(b);
  return na.apps.join() === nb.apps.join() && na.content.join() === nb.content.join();
}

/** Contrato com algum alvo? */
export function hasAnyTarget(c: ContractChange): boolean {
  return c.apps.length > 0 || c.content.length > 0;
}
