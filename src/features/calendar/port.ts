// Instância da porta da agenda usada pelo app. Hoje é o NoopCalendar; com
// EXPO_PUBLIC_FAKE_CALENDAR=1 vira uma agenda de demonstração pra testar a tela
// e o bloqueio de foco no aparelho. O Google entra depois do spike de OAuth
// (docs/spikes/7-google-agenda.md), trocando só esta instância.
import { now } from '@/lib/clock';

import { demoCalendar, NoopCalendar, type CalendarPort } from './calendar-port';
import { syncCalendar } from './cache';

export const calendarPort: CalendarPort =
  process.env.EXPO_PUBLIC_FAKE_CALENDAR === '1' ? demoCalendar(now()) : new NoopCalendar();

/** Sincroniza o cache com a porta. true se os eventos mudaram. Nunca rejeita. */
export function refreshCalendar(): Promise<boolean> {
  return syncCalendar(calendarPort, now());
}
