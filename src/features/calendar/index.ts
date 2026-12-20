// API da agenda (fase 7, leitura; fase 6, escrita das tarefas). Porta em calendar-port.ts, instância em
// port.ts, cache em cache.ts (tabela settings), tela em agenda-section.tsx.
export type { CalendarEvent, CalendarPort } from './calendar-port';
export { FakeCalendar, NoopCalendar } from './calendar-port';
export { loadFocusEvents, subscribeCalendarChanged } from './cache';
export {
  CALENDAR_ENABLED_KEY,
  CALENDAR_WRITE_ENABLED_KEY,
  connectCalendar,
  connectCalendarWrite,
  disconnectCalendar,
  disconnectCalendarWrite,
  isCalendarConnected,
  refreshCalendar,
  startTaskEventSync,
  syncTaskEvents,
} from './port';
export { useTodayAgenda } from './hooks';
export { AgendaSection } from './agenda-section';
export type { AgendaItem, TodayAgenda } from './view';
