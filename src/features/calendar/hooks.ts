// Hook da agenda do dia: lê o cache, relê quando a agenda sincroniza e acorda
// quando um evento começa ou termina.
import { useEffect, useMemo, useState } from 'react';

import { useContractState } from '@/features/contract';
import { now as clockNow } from '@/lib/clock';

import type { CalendarEvent } from './calendar-port';
import { loadCalendarCache, subscribeCalendarChanged } from './cache';
import { nextAgendaTick, todayAgenda, type TodayAgenda } from './view';

/** Maior atraso aceito pelo setTimeout (cerca de 24,8 dias). */
const MAX_TIMEOUT_MS = 2_147_483_647;

export function useTodayAgenda(now: number): TodayAgenda {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tick, setTick] = useState(0);
  const { active } = useContractState();

  useEffect(() => {
    let alive = true;
    const load = () => {
      void loadCalendarCache().then((cache) => {
        if (alive) setEvents(cache?.events ?? []);
      });
    };
    load();
    const unsubscribe = subscribeCalendarChanged(load);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  // Acorda no início ou fim do próximo evento (o `now` da tela anda de 30 em 30 s).
  useEffect(() => {
    const next = nextAgendaTick(events, clockNow());
    if (next === null) return;
    const delay = Math.min(Math.max(next - clockNow(), 0) + 50, MAX_TIMEOUT_MS);
    const timer = setTimeout(() => setTick((t) => t + 1), delay);
    return () => clearTimeout(timer);
  }, [events, tick]);

  return useMemo(() => {
    void tick;
    const current = Math.max(now, clockNow());
    return todayAgenda(events, active ? [active] : [], current);
  }, [events, active, now, tick]);
}
