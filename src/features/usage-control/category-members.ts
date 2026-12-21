// Quais apps instalados estão numa categoria, pra mostrar antes de confirmar (ADR 0015).
// Puro: recebe a categoria efetiva de cada app e a lista de instalados.
import { isCategoryExempt, type AppCategory, type CategoryApp } from '@/core/rules-engine';

export interface CategoryMember {
  packageName: string;
  label: string;
  icon: string | null;
  /** Isento: nunca bloqueia, mesmo com a regra da categoria ligada. */
  exempt: boolean;
}

export interface CategoryMembers {
  /** Os que a regra da categoria alcança. */
  blocked: CategoryMember[];
  /** Os isentos (mensagens, bancos, mapas...). */
  exempt: CategoryMember[];
}

const byLabel = (a: CategoryMember, b: CategoryMember) =>
  a.label.localeCompare(b.label, 'pt-BR', { sensitivity: 'base' });

/**
 * Apps INSTALADOS da categoria, em ordem de nome. App só com categoria gravada mas
 * já desinstalado não entra. `installed` vazio (ainda carregando) dá lista vazia.
 */
export function categoryMembers(
  category: AppCategory,
  apps: readonly CategoryApp[],
  installed: readonly { package: string; label: string; icon?: string | null }[],
): CategoryMembers {
  const byPackage = new Map(installed.map((i) => [i.package, i] as const));
  const result: CategoryMembers = { blocked: [], exempt: [] };
  for (const app of apps) {
    if (app.category !== category) continue;
    const inst = byPackage.get(app.packageName);
    if (!inst) continue;
    const exempt = app.exempt === true || isCategoryExempt(app.packageName);
    const member: CategoryMember = {
      packageName: app.packageName,
      label: inst.label || app.label || app.packageName,
      icon: inst.icon ?? null,
      exempt,
    };
    (exempt ? result.exempt : result.blocked).push(member);
  }
  result.blocked.sort(byLabel);
  result.exempt.sort(byLabel);
  return result;
}
