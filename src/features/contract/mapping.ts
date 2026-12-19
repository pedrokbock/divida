// Conversão entre a linha da tabela `contract` (SQLite) e o tipo `Contract` do domínio.
// Funções puras: não abrem o banco, pra serem testadas sem mock.
import { z } from 'zod';

import {
  legacyRules,
  normalizeRules,
  sameRules,
  type AppRule,
  type Contract,
  type ContractChange,
} from '@/core/rules-engine';
import type { contract } from '@/data/schema';

export type ContractRow = typeof contract.$inferSelect;

// Formato antigo (antes de 18/12/2026): alvos fixos.
const appsSchema = z.array(z.enum(['tiktok', 'kwai']));
const contentSchema = z.array(z.enum(['instagram_reels', 'youtube_shorts']));

const ruleSchema = z.object({
  packageName: z.string().min(1),
  label: z.string(),
  scope: z.enum(['app', 'short_video']),
  when: z.enum(['always', 'debt']),
});
export const rulesSchema = z.array(ruleSchema);

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Regras gravadas, já conferidas e na ordem canônica; null se forem inválidas. */
export function parseRules(value: unknown): AppRule[] | null {
  const parsed = rulesSchema.safeParse(value);
  if (!parsed.success) return null;
  const normalized = normalizeRules(parsed.data);
  return normalized.ok ? normalized.value : null;
}

/**
 * Linha do banco para `Contract`. Linha do formato antigo vira regras "com dívida"
 * (legacyRules). Devolve null se o JSON estiver corrompido ou inválido: quem chama
 * ignora a linha e registra (falha aberta, nada trava).
 */
export function rowToContract(row: ContractRow): Contract | null {
  let rules: AppRule[] | null;
  if (row.rulesJson !== null) {
    rules = parseRules(parseJson(row.rulesJson));
  } else {
    const apps = appsSchema.safeParse(parseJson(row.appsJson));
    const content = contentSchema.safeParse(parseJson(row.contentJson));
    rules = apps.success && content.success ? legacyRules(apps.data, content.data) : null;
  }
  if (rules === null) return null;
  return {
    id: row.id,
    rules,
    effectiveAt: row.effectiveAt,
    lockedUntil: row.lockedUntil,
    createdAt: row.createdAt,
  };
}

export function contractToRow(c: Contract): ContractRow {
  const normalized = normalizeRules(c.rules);
  return {
    id: c.id,
    appsJson: '[]',
    contentJson: '[]',
    rulesJson: JSON.stringify(normalized.ok ? normalized.value : c.rules),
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

/** As duas listas têm as mesmas regras (o nome do app não conta)? */
export function sameChange(a: ContractChange, b: ContractChange): boolean {
  return sameRules(a.rules, b.rules);
}

/** Contrato com alguma regra? */
export function hasAnyRule(c: ContractChange): boolean {
  return c.rules.length > 0;
}
