// Apps da gaveta do celular, lidos uma vez pelo módulo nativo e guardados em
// memória enquanto o app está aberto (carregar os ícones demora).
import { useEffect, useState } from 'react';

import type { InstalledApp } from 'focus-guard';

import { guardNative } from '@/features/guard/native';

let cache: InstalledApp[] | null = null;
let pending: Promise<InstalledApp[]> | null = null;

function load(): Promise<InstalledApp[]> {
  if (cache) return Promise.resolve(cache);
  pending ??= guardNative.listInstalledApps().then((apps) => {
    cache = apps;
    pending = null;
    return apps;
  });
  return pending;
}

export function useInstalledApps(): { apps: InstalledApp[]; loading: boolean } {
  const [apps, setApps] = useState<InstalledApp[] | null>(cache);
  useEffect(() => {
    if (apps !== null) return;
    let alive = true;
    void load().then((list) => {
      if (alive) setApps(list);
    });
    return () => {
      alive = false;
    };
  }, [apps]);
  return { apps: apps ?? [], loading: apps === null };
}

/** Ícone do app em base64 pra usar no <Image>, ou null. */
export function iconUri(app: Pick<InstalledApp, 'icon'> | undefined): string | null {
  return app?.icon ? `data:image/png;base64,${app.icon}` : null;
}
