// Conversão entre a linha da tabela `contract` (SQLite) e o tipo `Contract` do domínio.
// Funções puras: não abrem o banco, pra serem testadas sem mock.
import { z } from 'zod';

import {
  legacyRules,
  normalizeCategoryRules,
  normalizeRules,
  normalizeTimeLimits,
  sameCategoryRules,
  sameRules,
  sameTimeLimits,
  type AppRule,
  type CategoryRule,
  type Contract,
  type ContractChange,
  type TimeLimitRule,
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

const categoryRuleSchema = z.object({
  category: z.enum(['game', 'social', 'video', 'productivity', 'other']),
  when: z.enum(['always', 'debt']),
});
export const categoryRulesSchema = z.array(categoryRuleSchema);

const timeLimitTargetSchema = z.union([
  z.object({
    packageName: z.string().min(1),
    label: z.string(),
    scope: z.enum(['app', 'short_video']),
  }),
  z.object({ category: z.enum(['game', 'social', 'video', 'productivity', 'other']) }),
]);

// Formato novo (ADR 0019): vários alvos e um id. Formato antigo (ADR 0017): um alvo só;
// normalizeTimeLimits converte e mantém a chave que o limite já tinha.
const timeLimitSchema = z.union([
  z.object({
    id: z.string().min(1),
    name: z.string().optional(),
    targets: z.array(timeLimitTargetSchema),
    dailyMs: z.number(),
  }),
  z.object({ target: timeLimitTargetSchema, dailyMs: z.number() }),
]);
export const timeLimitsSchema = z.array(timeLimitSchema);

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
 * Regras por categoria gravadas. Ausente, corrompido ou inválido vira lista vazia
 * (falha aberta: sem regra por categoria, nada a mais bloqueia) e registra.
 */
export function parseCategoryRules(text: string | null): CategoryRule[] {
  if (text === null) return [];
  const parsed = categoryRulesSchema.safeParse(parseJson(text));
  const normalized = parsed.success ? normalizeCategoryRules(parsed.data) : null;
  if (normalized?.ok) return normalized.value;
  console.warn('[contrato] regras por categoria inválidas foram ignoradas');
  return [];
}

/**
 * Limites de tempo gravados. Ausente, corrompido ou inválido vira lista vazia (falha
 * aberta: sem limite, nada a mais bloqueia) e registra.
 */
export function parseTimeLimits(text: string | null): TimeLimitRule[] {
  if (text === null) return [];
  const parsed = timeLimitsSchema.safeParse(parseJson(text));
  const normalized = parsed.success ? normalizeTimeLimits(parsed.data) : null;
  if (normalized?.ok) return normalized.value;
  console.warn('[contrato] limites de tempo inválidos foram ignorados');
  return [];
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
  const categoryRules = parseCategoryRules(row.categoryRulesJson ?? null);
  const timeLimits = parseTimeLimits(row.timeLimitsJson ?? null);
  return {
    id: row.id,
    rules,
    ...(categoryRules.length > 0 ? { categoryRules } : {}),
    ...(timeLimits.length > 0 ? { timeLimits } : {}),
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
    categoryRulesJson:
      c.categoryRules !== undefined && c.categoryRules.length > 0
        ? JSON.stringify(c.categoryRules)
        : null,
    timeLimitsJson:
      c.timeLimits !== undefined && c.timeLimits.length > 0 ? JSON.stringify(c.timeLimits) : null,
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
  return (
    sameRules(a.rules, b.rules) &&
    sameCategoryRules(a.categoryRules ?? [], b.categoryRules ?? []) &&
    sameTimeLimits(a.timeLimits ?? [], b.timeLimits ?? [])
  );
}

/** Contrato com alguma regra? */
export function hasAnyRule(c: ContractChange): boolean {
  return (
    c.rules.length > 0 || (c.categoryRules?.length ?? 0) > 0 || (c.timeLimits?.length ?? 0) > 0
  );
}
