// Agenda do próprio Android, lida e escrita pelo expo-calendar (decisão 3 das
// propostas de 19/12/2026): o Google Agenda já sincroniza com o calendário do
// aparelho, então não precisa de login, servidor nem token.
//
// Leitura: todos os calendários visíveis, menos o "Dívida". Escrita: só no
// calendário "Dívida", criado na primeira escrita como conta local do aparelho
// (ADR 0016). Nunca escreve nos calendários do usuário.
import * as Calendar from 'expo-calendar';

import type { CalendarEvent, CalendarPort, WrittenEventSpec } from './calendar-port';
import {
  isOwnCalendar,
  mapDeviceEvents,
  OWN_CALENDAR_OWNER,
  OWN_CALENDAR_TITLE,
  readableCalendars,
} from './device-mapping';

/** Cor do calendário "Dívida" (o acento do app). */
const OWN_CALENDAR_COLOR = '#D4F35B';

export interface DeviceCalendarOptions {
  /** Id do calendário "Dívida" guardado antes (null se ainda não existe). */
  ownCalendarId: string | null;
  /** Guarda o id quando o calendário é criado ou reencontrado. */
  saveOwnCalendarId: (id: string) => Promise<void>;
}

export class DeviceCalendar implements CalendarPort {
  readonly connected = true;
  readonly writable = true;

  constructor(
    private readonly options: DeviceCalendarOptions = {
      ownCalendarId: null,
      saveOwnCalendarId: async () => {},
    },
  ) {}

  async listEvents(from: number, to: number): Promise<CalendarEvent[]> {
    const calendars = readableCalendars(await Calendar.getCalendars(), this.options.ownCalendarId);
    if (calendars.length === 0) return [];
    const raw = await Calendar.listEvents(calendars, new Date(from), new Date(to));
    return mapDeviceEvents(raw).filter((e) => e.start < to && e.end > from);
  }

  /** O calendário "Dívida": o guardado, um já existente da conta local, ou um novo. */
  private async ensureOwnCalendar(): Promise<Calendar.ExpoCalendar> {
    const calendars = await Calendar.getCalendars();
    const found = calendars.find((c) => isOwnCalendar(c, this.options.ownCalendarId));
    if (found) {
      if (found.id !== this.options.ownCalendarId) {
        await this.options.saveOwnCalendarId(found.id);
      }
      return found;
    }
    const created = await Calendar.createCalendar({
      title: OWN_CALENDAR_TITLE,
      name: OWN_CALENDAR_OWNER,
      color: OWN_CALENDAR_COLOR,
      ownerAccount: OWN_CALENDAR_OWNER,
      accessLevel: Calendar.CalendarAccessLevel.OWNER,
      entityType: Calendar.EntityTypes.EVENT,
      source: { isLocalAccount: true, name: OWN_CALENDAR_TITLE, type: 'local' },
    });
    await this.options.saveOwnCalendarId(created.id);
    return created;
  }

  async createEvent(spec: WrittenEventSpec): Promise<string> {
    const calendar = await this.ensureOwnCalendar();
    const event = await calendar.createEvent({
      title: spec.title,
      notes: spec.notes,
      startDate: new Date(spec.start),
      endDate: new Date(spec.end),
      allDay: false,
      availability: Calendar.Availability.FREE,
    });
    return event.id;
  }

  async updateEvent(id: string, spec: WrittenEventSpec): Promise<boolean> {
    let event: Calendar.ExpoCalendarEvent;
    try {
      event = await Calendar.ExpoCalendarEvent.get(id);
    } catch {
      return false; // o evento sumiu (calendário apagado no Google Agenda, por exemplo)
    }
    await event.update({
      title: spec.title,
      notes: spec.notes,
      startDate: new Date(spec.start),
      endDate: new Date(spec.end),
    });
    return true;
  }

  async deleteEvent(id: string): Promise<void> {
    let event: Calendar.ExpoCalendarEvent;
    try {
      event = await Calendar.ExpoCalendarEvent.get(id);
    } catch {
      return; // já não existe
    }
    await event.delete();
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

/** Pede a permissão da agenda (ler e escrever, é o mesmo grupo no Android). true se ficou dada. */
export async function requestCalendarPermission(): Promise<boolean> {
  try {
    return (await Calendar.requestCalendarPermissions()).granted;
  } catch (e) {
    console.warn('[agenda] falha ao pedir a permissão', e);
    return false;
  }
}
