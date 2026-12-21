// Controle de uso (ADR 0011): regras que bloqueiam o tempo todo, sem contrato e
// sem tarefa. Vivem em settings; mudar vale na hora e recompila o snapshot.
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { eq } from 'drizzle-orm';
import { useMemo } from 'react';

import { normalizeUsageRules, type Result, type UsageRule } from '@/core/rules-engine';
import { db } from '@/data/db';
import { settings } from '@/data/schema';
import { getSetting, setSetting } from '@/data/settings-repo';
import { refreshGuardSnapshot } from '@/features/tasks';

import { parseUsageRules, serializeUsageRules, USAGE_RULES_KEY } from './mapping';

/** Regras gravadas. Se o valor estiver corrompido, registra e não bloqueia nada. */
export async function loadUsageRules(): Promise<UsageRule[]> {
  const { rules, error } = parseUsageRules(await getSetting(USAGE_RULES_KEY));
  if (error) console.warn('[controle] regras ignoradas:', error);
  return rules;
}

/** Grava a lista inteira e recompila o snapshot. A espera de 10 s fica na tela. */
export async function saveUsageRules(rules: readonly UsageRule[]): Promise<Result<UsageRule[]>> {
  const normalized = normalizeUsageRules(rules);
  if (!normalized.ok) return normalized;
  try {
    await setSetting(USAGE_RULES_KEY, serializeUsageRules(normalized.value));
  } catch (e) {
    console.warn('[controle] falha ao gravar as regras', e);
    return { ok: false, error: 'Não foi possível gravar. Tente de novo.' };
  }
  try {
    await refreshGuardSnapshot();
  } catch (e) {
    // Já gravou; o snapshot se recompila de novo ao voltar pro app.
    console.warn('[controle] falha ao recompilar o snapshot', e);
  }
  return normalized;
}

/** Regras atuais, reativas (relê quando a linha de settings muda). */
export function useUsageRules(): UsageRule[] {
  const { data } = useLiveQuery(
    db.select().from(settings).where(eq(settings.key, USAGE_RULES_KEY)),
  );
  const text = data?.[0]?.value ?? null;
  return useMemo(() => parseUsageRules(text).rules, [text]);
}

export {
  categoryRulesOf,
  listAppsWithCategory,
  loadCategoryApps,
  loadCategoryRules,
  previewCategoryRule,
  setCategoryRule,
  setManualCategory,
  syncAppCategories,
  useCategoryRows,
  withCategoryRule,
} from './categories';
export {
  buildEntries,
  planSync,
  rowsToCategoryApps,
  type AppCategoryEntry,
  type CategoryRow,
} from './categories-mapping';
export {
  previewTimeLimit,
  previewTimeLimits,
  removeLimit,
  saveTimeLimits,
  setTimeLimit,
  timeLimitsOf,
  upsertLimit,
} from './time-limits';
