// Converte os eventos lidos da agenda do Android (expo-calendar) pro formato da
// porta. Função pura, sem importar o expo-calendar, pra testar no Jest.
import type { CalendarEvent } from './calendar-port';

/** O pedaço do evento do expo-calendar que interessa aqui. */
export interface RawDeviceEvent {
  id: string;
  title?: string | null;
  startDate: string | Date;
  endDate: string | Date;
  allDay?: boolean;
  status?: string | null;
}

function toMs(value: string | Date): number {
  return value instanceof Date ? value.getTime() : Date.parse(value);
}

/**
 * Eventos válidos, sem cancelados e sem repetidos, por início. O id junta o id
 * do evento e o início, porque no Android as repetições de um evento
 * recorrente voltam com o mesmo id.
 */
export function mapDeviceEvents(raw: readonly RawDeviceEvent[]): CalendarEvent[] {
  const seen = new Set<string>();
  const events: CalendarEvent[] = [];
  for (const e of raw) {
    if (e.status === 'canceled') continue;
    const start = toMs(e.startDate);
    const end = toMs(e.endDate);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    const id = `${e.id}@${start}`;
    if (seen.has(id)) continue;
    seen.add(id);
    events.push({
      id,
      title: (e.title ?? '').trim() || '(sem título)',
      start,
      end,
      allDay: e.allDay === true,
    });
  }
  return events.sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Nome do calendário que o app cria (e também o dono da conta local). */
export const OWN_CALENDAR_TITLE = 'Dívida';
export const OWN_CALENDAR_OWNER = 'divida';

/** O pedaço do calendário do expo-calendar que interessa pra reconhecer o "Dívida". */
export interface RawDeviceCalendar {
  id: string;
  title?: string | null;
  ownerAccount?: string | null;
  isVisible?: boolean;
}

/**
 * É o calendário do próprio app? Pelo id guardado; sem id (ou se o Android o
 * recriou), pela conta local "divida". Os eventos dele nunca voltam como
 * eventos de agenda nem como "[foco]".
 */
export function isOwnCalendar(c: RawDeviceCalendar, ownId: string | null): boolean {
  return (ownId !== null && c.id === ownId) || c.ownerAccount === OWN_CALENDAR_OWNER;
}

/** Calendários de onde se lê: visíveis e que não são o "Dívida". */
export function readableCalendars<T extends RawDeviceCalendar>(
  calendars: readonly T[],
  ownId: string | null,
): T[] {
  return calendars.filter((c) => c.isVisible !== false && !isOwnCalendar(c, ownId));
}
