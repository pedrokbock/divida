// Rascunho da lista da dívida ANTES de assinar o contrato. Mora fora do componente
// pra não se perder ao trocar de aba (a tela é desmontada). Depois de assinado não há
// rascunho: cada mudança mostra o efeito, pede confirmação e vale.
import { useSyncExternalStore } from 'react';

import type { AppRule } from '@/core/rules-engine';

let draft: AppRule[] | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function setDebtDraft(next: AppRule[] | null): void {
  draft = next;
  emit();
}

export function getDebtDraft(): AppRule[] | null {
  return draft;
}

export function useDebtDraft(): AppRule[] | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getDebtDraft,
    getDebtDraft,
  );
}
