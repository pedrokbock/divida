// Bloqueio por categoria (ADR 0015): casos de uso. A regra por categoria mora no
// contrato (trava de 21 dias, espera de 24h pra afrouxar); a categoria de cada app
// mora em app_categories. A JS expande categoria em lista de pacotes no snapshot.
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import {
  activeContract,
  isCategory,
  normalizeCategoryRules,
  type AppCategory,
  type BlockWhen,
  type CategoryApp,
  type CategoryRule,
  type Contract,
  type Result,
} from '@/core/rules-engine';
import {
  deleteAppCategoryRows,
  listAppCategoryRows,
  setManualCategory as writeManualCategory,
  upsertAndroidCategories,
} from '@/data/app-categories-repo';
import { db } from '@/data/db';
import { appCategories } from '@/data/schema';
import { applyContractChange, loadContracts, previewContractChange } from '@/features/contract';
import { guardNative } from '@/features/guard/native';
import { refreshGuardSnapshot } from '@/features/tasks';
import { now } from '@/lib/clock';

import {
  buildEntries,
  planSync,
  rowsToCategoryApps,
  type AppCategoryEntry,
  type CategoryRow,
} from './categories-mapping';

/**
 * Lê as categorias do Android no aparelho e atualiza app_categories (sem mexer nas
 * correções manuais). Sem módulo nativo (lista vazia), não apaga nada. Nunca rejeita.
 */
export async function syncAppCategories(): Promise<void> {
  try {
    const installed = guardNative.listInstalledCategories();
    if (installed.length === 0) return;
    const rows = await listAppCategoryRows();
    const { upserts, deletes } = planSync(installed, rows);
    if (upserts.length > 0) await upsertAndroidCategories(upserts);
    await deleteAppCategoryRows(deletes);
  } catch (e) {
    console.warn('[categorias] falha ao sincronizar as categorias dos apps', e);
  }
}

/**
 * Apps com a categoria efetiva, pro snapshot expandir as regras por categoria.
 * Falha aberta: erro de leitura devolve lista vazia (nenhuma categoria bloqueia).
 */
export async function loadCategoryApps(): Promise<CategoryApp[]> {
  try {
    return rowsToCategoryApps(await listAppCategoryRows());
  } catch (e) {
    console.warn('[categorias] falha ao ler as categorias dos apps', e);
    return [];
  }
}

/** Apps instalados (com ícone) e a categoria efetiva de cada um, pra tela Bloqueio. */
export async function listAppsWithCategory(): Promise<AppCategoryEntry[]> {
  await syncAppCategories();
  const [installed, rows] = await Promise.all([
    guardNative.listInstalledApps(),
    listAppCategoryRows(),
  ]);
  return buildEntries(installed, rows);
}

/** Linhas gravadas, reativas (relê quando a tabela muda). */
export function useCategoryRows(): CategoryRow[] {
  const { data } = useLiveQuery(db.select().from(appCategories));
  return useMemo(() => data ?? [], [data]);
}

/**
 * Corrige à mão a categoria de um app (vence a do Android). `null` volta pra
 * categoria do Android. Recompila o snapshot: o app pode entrar ou sair de uma trava.
 */
export async function setManualCategory(
  packageName: string,
  category: AppCategory | null,
): Promise<Result<void>> {
  if (packageName.trim() === '') return { ok: false, error: 'App inválido.' };
  if (category !== null && !isCategory(category))
    return { ok: false, error: 'Categoria inválida.' };
  try {
    await writeManualCategory(packageName, category);
  } catch (e) {
    console.warn('[categorias] falha ao gravar a correção', e);
    return { ok: false, error: 'Não foi possível gravar. Tente de novo.' };
  }
  await refreshGuardSnapshot();
  return { ok: true, value: undefined };
}

// ---------- Regras por categoria (no contrato) ----------

/** Regras por categoria do contrato que vale agora (vazio sem contrato). */
export async function loadCategoryRules(): Promise<CategoryRule[]> {
  return [...(activeContract(await loadContracts(), now())?.categoryRules ?? [])];
}

/** Regras por categoria do contrato ativo, a partir do estado reativo do contrato. */
export function categoryRulesOf(active: Contract | null): CategoryRule[] {
  return [...(active?.categoryRules ?? [])];
}

/** Lista nova depois de pôr ou tirar a regra de uma categoria (`when` null tira). */
export function withCategoryRule(
  current: readonly CategoryRule[],
  category: AppCategory,
  when: BlockWhen | null,
): CategoryRule[] {
  const rest = current.filter((r) => r.category !== category);
  const next = when === null ? rest : [...rest, { category, when }];
  const normalized = normalizeCategoryRules(next);
  return normalized.ok ? normalized.value : [...current];
}

async function changeFor(category: AppCategory, when: BlockWhen | null) {
  const active = activeContract(await loadContracts(), now());
  return {
    rules: active?.rules ?? [],
    categoryRules: withCategoryRule(categoryRulesOf(active), category, when),
  };
}

/**
 * Como a regra por categoria seria aplicada, sem gravar: vale na hora (endurece) ou
 * em tal data (afrouxa: trava de 21 dias e espera de 24h). `when` null tira a regra.
 */
export async function previewCategoryRule(
  category: AppCategory,
  when: BlockWhen | null,
): Promise<Result<Contract>> {
  return previewContractChange(await changeFor(category, when));
}

/**
 * Põe, troca ou tira ("when" null) a regra de uma categoria: "sempre" ou "com dívida".
 * Passa pelo contrato, então endurecer vale na hora e afrouxar espera.
 */
export async function setCategoryRule(
  category: AppCategory,
  when: BlockWhen | null,
): Promise<Result<Contract>> {
  return applyContractChange(await changeFor(category, when));
}
