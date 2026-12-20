// Agenda do próprio Android, lida pelo expo-calendar (decisão 3 das propostas de
// 19/12/2026): o Google Agenda já sincroniza com o calendário do aparelho, então
// não precisa de login, servidor nem token. Só leitura.
import * as Calendar from 'expo-calendar';

import type { CalendarEvent, CalendarPort } from './calendar-port';
import { mapDeviceEvents } from './device-mapping';

export class DeviceCalendar implements CalendarPort {
  readonly connected = true;

  async listEvents(from: number, to: number): Promise<CalendarEvent[]> {
    const calendars = (await Calendar.getCalendars()).filter((c) => c.isVisible !== false);
    if (calendars.length === 0) return [];
    const raw = await Calendar.listEvents(calendars, new Date(from), new Date(to));
    return mapDeviceEvents(raw).filter((e) => e.start < to && e.end > from);
  }
}

/** A permissão de ler a agenda já foi dada? Erro conta como não. */
export async function hasCalendarPermission(): Promise<boolean> {
  try {
    return (await Calendar.getCalendarPermissions()).granted;
  } catch {
    return false;
  }
}

/** Pede a permissão de ler a agenda. true se ficou dada. */
export async function requestCalendarPermission(): Promise<boolean> {
  try {
    return (await Calendar.requestCalendarPermissions()).granted;
  } catch (e) {
    console.warn('[agenda] falha ao pedir a permissão', e);
    return false;
  }
}
