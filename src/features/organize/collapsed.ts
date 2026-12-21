// Seções recolhidas: o estado fica no banco (settings) e vale entre aberturas do app.
import { useEffect, useState } from 'react';

import { getSetting, setSetting } from '@/data/settings-repo';

import { COLLAPSED_KEY, parseCollapsed, serializeCollapsed, toggleKey } from './logic';

let current: Set<string> = new Set();
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((l) => l());

function load(): Promise<void> {
  if (loaded) return Promise.resolve();
  loading ??= getSetting(COLLAPSED_KEY)
    .then((raw) => {
      current = parseCollapsed(raw);
    })
    .catch((e) => console.warn('[organizar] falha ao ler seções recolhidas', e))
    .finally(() => {
      loaded = true;
      notify();
    });
  return loading;
}

/** Liga ou desliga a seção e grava. Falha de gravação só perde a lembrança, não a ação. */
export function toggleCollapsed(key: string): void {
  current = toggleKey(current, key);
  notify();
  void setSetting(COLLAPSED_KEY, serializeCollapsed(current)).catch((e) =>
    console.warn('[organizar] falha ao gravar seções recolhidas', e),
  );
}

/** Conjunto de chaves recolhidas (ver `sectionKey`), reativo. */
export function useCollapsed(): ReadonlySet<string> {
  const [value, setValue] = useState<ReadonlySet<string>>(current);
  useEffect(() => {
    const sync = () => setValue(current);
    listeners.add(sync);
    void load();
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);
  return value;
}
