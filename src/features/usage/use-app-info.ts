// Ícone e categoria de cada app da gaveta (leitura só). Ícones vêm do módulo nativo
// (listInstalledApps) e ficam em cache enquanto o app roda; a categoria usa a mesma
// regra do Bloqueio (correção manual > Android > pacote conhecido > "outros").
import { useEffect, useMemo, useState } from 'react';

import { effectiveCategory, type AppCategory } from '@/core/rules-engine';
import { guardNative } from '@/features/guard/native';
import { buildEntries, useCategoryRows, type AppCategoryEntry } from '@/features/usage-control';

import { iconUri } from './usage-view';

type Installed = Awaited<ReturnType<typeof guardNative.listInstalledApps>>;

let cache: Promise<Installed> | null = null;

function loadInstalled(): Promise<Installed> {
  // Lista vazia (sem módulo ou erro) não fica no cache: tenta de novo na próxima.
  const p = (cache ??= guardNative.listInstalledApps());
  void p.then((list) => {
    if (list.length === 0 && cache === p) cache = null;
  });
  return p;
}

export interface AppInfo {
  /** Data URI do ícone, ou null (a tela mostra a inicial). */
  iconUri: (pkg: string) => string | null;
  category: (pkg: string) => AppCategory;
}

export function useAppInfo(): AppInfo {
  const rows = useCategoryRows();
  const [installed, setInstalled] = useState<Installed>([]);

  useEffect(() => {
    let alive = true;
    loadInstalled()
      .then((list) => alive && setInstalled(list))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  return useMemo(() => {
    const entries = new Map<string, AppCategoryEntry>(
      buildEntries(installed, rows).map((e) => [e.packageName, e]),
    );
    const manual = new Map(rows.map((r) => [r.package, r]));
    return {
      iconUri: (pkg) => iconUri(entries.get(pkg)?.icon),
      category: (pkg) => {
        const known = entries.get(pkg);
        if (known) return known.category;
        const row = manual.get(pkg);
        return effectiveCategory(
          pkg,
          row?.androidCategory ?? null,
          (row?.manualCategory as AppCategory | null) ?? null,
        );
      },
    };
  }, [installed, rows]);
}
