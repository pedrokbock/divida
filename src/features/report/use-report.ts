// Hook da tela do relatório: copia o tempo de tela do Android, lê e agrega.
// Recarrega ao trocar o período e ao voltar pro primeiro plano.
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { now as clockNow, utcOffset } from '@/lib/clock';

import type { ReportPeriodKind } from './period';
import { loadReport, type ReportData } from './service';
import { syncUsageDaily } from './usage-sync';

export function useReport(kind: ReportPeriodKind): {
  data: ReportData | null;
  loading: boolean;
} {
  // Guarda de qual pedido veio o resultado: "carregando" é o pedido atual ainda sem resposta.
  const [result, setResult] = useState<{ key: string; data: ReportData | null } | null>(null);
  const [tick, setTick] = useState(0);
  const key = `${kind}:${tick}`;

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const at = clockNow();
      await syncUsageDaily(at);
      const data = await loadReport(kind, at, utcOffset(at));
      if (alive) setResult({ key, data });
    })().catch((e) => {
      console.warn('[relatorio] falha ao montar o relatório', e);
      if (alive) setResult({ key, data: null });
    });
    return () => {
      alive = false;
    };
  }, [kind, key]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const loading = result?.key !== key;
  // Ao trocar de período, some com os números antigos (seriam de outro período).
  const sameKind = result?.key.startsWith(`${kind}:`) ?? false;
  return { data: sameKind ? (result?.data ?? null) : null, loading };
}
