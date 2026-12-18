// Agenda na tela do dia: funções puras (recebem `now`), testáveis sem tela.
import { addDays, startOfDay } from 'date-fns';

import { focusStatus, isFocusEvent, type Contract, type FocusStatus } from '@/core/rules-engine';

import type { CalendarEvent } from './calendar-port';

export interface AgendaItem extends CalendarEvent {
  /** Vale como evento de foco ("[foco]" no título, com horário). */
  focus: boolean;
  /** Está acontecendo agora. */
  now: boolean;
}

export interface TodayAgenda {
  items: AgendaItem[];
  focus: FocusStatus;
}

/**
 * Eventos que tocam o dia local de `now` (dia inteiro primeiro, depois por
 * início) e a situação do foco agora.
 */
export function todayAgenda(
  events: readonly CalendarEvent[],
  contracts: readonly Contract[],
  now: number,
): TodayAgenda {
  const from = startOfDay(now).getTime();
  const to = addDays(from, 1).getTime();
  const items = events
    .filter((e) => e.start < to && e.end > from)
    .map((e) => ({
      ...e,
      focus: isFocusEvent(e),
      now: e.start <= now && now < e.end,
    }))
    .sort(
      (a, b) =>
        Number(b.allDay) - Number(a.allDay) ||
        a.start - b.start ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  return { items, focus: focusStatus(events, contracts, now) };
}

/** Próximo instante em que a agenda do dia muda de estado (pra tela acordar). */
export function nextAgendaTick(events: readonly CalendarEvent[], now: number): number | null {
  let next: number | null = null;
  for (const e of events) {
    for (const at of [e.start, e.end]) {
      if (at > now && (next === null || at < next)) next = at;
    }
  }
  return next;
}
