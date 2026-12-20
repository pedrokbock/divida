// Eventos da agenda (cache local) pra aba Em breve. Só leitura: nunca gera dívida.
import { useEffect, useState } from 'react';

import type { CalendarEvent } from '@/features/calendar';
import { loadCalendarCache, subscribeCalendarChanged } from '@/features/calendar/cache';

export function useAgendaEvents(): CalendarEvent[] {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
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
  return events;
}
