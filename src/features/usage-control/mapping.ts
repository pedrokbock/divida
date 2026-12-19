// Regras do Controle de uso (ADR 0011) gravadas em settings, como JSON.
// Só conversão e conferência: sem banco aqui, pra testar sem SQLite.
import { z } from 'zod';

import { normalizeUsageRules, type UsageRule } from '@/core/rules-engine';

/** Chave em settings. Entra no backup junto com as outras configurações. */
export const USAGE_RULES_KEY = 'usage_control.rules';

const usageRulesSchema = z.array(
  z.object({
    packageName: z.string().min(1),
    label: z.string(),
    scope: z.enum(['app', 'short_video']),
  }),
);

/**
 * Lê o JSON gravado. Ausente, corrompido ou inválido vira lista vazia (falha
 * aberta: nada bloqueia) e o motivo volta em `error`, pra quem chama registrar.
 */
export function parseUsageRules(text: string | null): { rules: UsageRule[]; error?: string } {
  if (text === null) return { rules: [] };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { rules: [], error: 'JSON inválido' };
  }
  const parsed = usageRulesSchema.safeParse(value);
  if (!parsed.success) return { rules: [], error: 'formato inválido' };
  const normalized = normalizeUsageRules(parsed.data);
  if (!normalized.ok) return { rules: [], error: normalized.error };
  return { rules: normalized.value };
}

export function serializeUsageRules(rules: readonly UsageRule[]): string {
  return JSON.stringify(rules);
}
