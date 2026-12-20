// Categorias dos apps (ADR 0015): conversão entre as linhas de app_categories, os
// apps instalados e as entradas que a tela e o snapshot usam. Funções puras.
import {
  effectiveCategory,
  isCategory,
  isCategoryExempt,
  type AppCategory,
  type CategoryApp,
} from '@/core/rules-engine';

/** Linha de app_categories (o tipo do schema, sem importar o banco). */
export interface CategoryRow {
  package: string;
  androidCategory: number | null;
  manualCategory: string | null;
}

/** App com a categoria efetiva, pra tela Bloqueio listar e corrigir. */
export interface AppCategoryEntry {
  packageName: string;
  label: string;
  /** PNG em base64, ou null. */
  icon: string | null;
  /** Categoria que vale (manual, senão Android, senão conhecida, senão "outros"). */
  category: AppCategory;
  /** Correção manual, se houver. */
  manualCategory: AppCategory | null;
  /** Categoria do Android (inteiro de ApplicationInfo.category), ou null se o app não declarou. */
  androidCategory: number | null;
  /** Isento: nunca entra em trava por categoria. */
  exempt: boolean;
}

function manualOf(row: CategoryRow | undefined): AppCategory | null {
  return row?.manualCategory != null && isCategory(row.manualCategory) ? row.manualCategory : null;
}

/** Categoria do Android: -1 e ausente viram null. */
export function normalizeAndroidCategory(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

/**
 * Apps instalados com a categoria efetiva, em ordem de nome. A categoria do
 * Android lida agora vale mais que a gravada (o app pode ter mudado de categoria).
 */
export function buildEntries(
  installed: readonly {
    package: string;
    label: string;
    icon?: string | null;
    category?: number | null;
  }[],
  rows: readonly CategoryRow[],
): AppCategoryEntry[] {
  const byPackage = new Map(rows.map((r) => [r.package, r]));
  return installed
    .map((app) => {
      const row = byPackage.get(app.package);
      const android = normalizeAndroidCategory(app.category) ?? row?.androidCategory ?? null;
      const manual = manualOf(row);
      return {
        packageName: app.package,
        label: app.label,
        icon: app.icon ?? null,
        category: effectiveCategory(app.package, android, manual),
        manualCategory: manual,
        androidCategory: android,
        exempt: isCategoryExempt(app.package, android),
      };
    })
    .sort((a, b) => a.label.toLowerCase().localeCompare(b.label.toLowerCase()));
}

/** Linhas gravadas para a lista do rules-engine (o que vira lista de pacotes no snapshot). */
export function rowsToCategoryApps(rows: readonly CategoryRow[]): CategoryApp[] {
  return rows.map((row) => {
    const android = normalizeAndroidCategory(row.androidCategory);
    return {
      packageName: row.package,
      category: effectiveCategory(row.package, android, manualOf(row)),
      exempt: isCategoryExempt(row.package, android),
    };
  });
}

/**
 * O que gravar depois de ler as categorias do aparelho: grava as do Android e
 * apaga as linhas de apps que sumiram e não têm correção manual (a correção
 * manual de um app desinstalado fica, pra valer se ele voltar).
 */
export function planSync(
  installed: readonly { package: string; category?: number | null }[],
  rows: readonly CategoryRow[],
): {
  upserts: { packageName: string; androidCategory: number | null }[];
  deletes: string[];
} {
  const present = new Set(installed.map((a) => a.package));
  const known = new Map(rows.map((r) => [r.package, r]));
  const upserts = installed
    .map((a) => ({ packageName: a.package, androidCategory: normalizeAndroidCategory(a.category) }))
    .filter((a) => {
      const row = known.get(a.packageName);
      return row === undefined || row.androidCategory !== a.androidCategory;
    });
  const deletes = rows
    .filter((r) => !present.has(r.package) && manualOf(r) === null)
    .map((r) => r.package);
  return { upserts, deletes };
}
