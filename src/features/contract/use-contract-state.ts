// Hook reativo do contrato: relê quando a tabela muda (useLiveQuery) e quando o
// relógio passa do instante em que um afrouxamento agendado começa a valer.
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { activeContract, pendingContract, type Contract } from '@/core/rules-engine';
import { now as clockNow } from '@/lib/clock';

import { rowsToContracts } from './mapping';
import { selectAllContractsQuery } from './repository';

/** Maior atraso aceito pelo setTimeout (cerca de 24,8 dias). */
const MAX_TIMEOUT_MS = 2_147_483_647;

export function useContractStateImpl(): { active: Contract | null; scheduled: Contract | null } {
  const { data } = useLiveQuery(selectAllContractsQuery());
  const contracts = useMemo(() => rowsToContracts(data ?? []), [data]);
  // `tick` força reler o relógio; o banco mudar também (contrato novo vale na hora).
  const [tick, setTick] = useState(0);

  const state = useMemo(() => {
    void tick;
    const now = clockNow();
    // Só existe um agendamento não cancelado por vez; é ele que muda o estado depois.
    const scheduled = pendingContract(contracts, now);
    return {
      active: activeContract(contracts, now),
      scheduled,
      next: scheduled?.effectiveAt ?? null,
    };
  }, [contracts, tick]);

  // Acorda quando o próximo agendado passa a valer.
  const { next } = state;
  useEffect(() => {
    if (next === null) return;
    const delay = Math.min(Math.max(next - clockNow(), 0) + 50, MAX_TIMEOUT_MS);
    const timer = setTimeout(() => setTick((t) => t + 1), delay);
    return () => clearTimeout(timer);
  }, [next, tick]);

  // O setTimeout não corre com o app suspenso: ao voltar pro primeiro plano, relê o relógio.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setTick((t) => t + 1);
    });
    return () => sub.remove();
  }, []);

  return useMemo(
    () => ({ active: state.active, scheduled: state.scheduled }),
    [state.active, state.scheduled],
  );
}
