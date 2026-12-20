// Repositório de categorias dos apps (app_categories, ADR 0015). Só conversão e
// gravação; a regra de qual categoria vale fica no rules-engine.
import { eq, inArray } from 'drizzle-orm';

import { db } from './db';
import { appCategories } from './schema';

export type AppCategoryRow = typeof appCategories.$inferSelect;

export async function listAppCategoryRows(): Promise<AppCategoryRow[]> {
  return db.select().from(appCategories).all();
}

/**
 * Grava a categoria que o Android declarou, sem mexer na correção manual.
 * App novo entra; app que já estava só troca `android_category`.
 */
export async function upsertAndroidCategories(
  items: readonly { packageName: string; androidCategory: number | null }[],
): Promise<void> {
  for (const item of items) {
    db.insert(appCategories)
      .values({ package: item.packageName, androidCategory: item.androidCategory })
      .onConflictDoUpdate({
        target: appCategories.package,
        set: { androidCategory: item.androidCategory },
      })
      .run();
  }
}

/** Define (ou limpa, com null) a correção manual de um app. */
export async function setManualCategory(
  packageName: string,
  manualCategory: string | null,
): Promise<void> {
  db.insert(appCategories)
    .values({ package: packageName, manualCategory })
    .onConflictDoUpdate({ target: appCategories.package, set: { manualCategory } })
    .run();
}

/** Tira as linhas dos pacotes (apps desinstalados, sem correção manual). */
export async function deleteAppCategoryRows(packages: readonly string[]): Promise<void> {
  if (packages.length === 0) return;
  db.delete(appCategories)
    .where(inArray(appCategories.package, [...packages]))
    .run();
}

export async function getAppCategoryRow(packageName: string): Promise<AppCategoryRow | null> {
  return (
    db.select().from(appCategories).where(eq(appCategories.package, packageName)).get() ?? null
  );
}
