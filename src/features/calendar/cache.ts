// Cache local dos eventos da agenda, na tabela settings (JSON numa chave só).
// Sem tabela nova: a janela é pequena (hoje até +60 dias), sempre trocada
// inteira a cada sincronização e nunca consultada por SQL. Se um dia precisar
// de sincronização incremental (syncToken do Google) ou de histórico, vira
// tabela própria com migração.
//
// O snapshot do bloqueio lê daqui (nunca da rede): sem agenda ou sem internet,
// vale o último cache.
import { addDays, startOfDay } from 'date-fns';

import type { FocusEvent } from '@/core/rules-engine';
import { getSetting, setSetting } from '@/data/settings-repo';

import type { CalendarEvent, CalendarPort } from './calendar-port';

export const CALENDAR_CACHE_KEY = 'calendar.cache';

/** Dias pra frente na janela, além de hoje (aba Em breve). */
export const CALENDAR_WINDOW_DAYS = 60;

/** Dias pra frente que o bloqueio enxerga (eventos de foco). Mais longe não muda o snapshot. */
export const FOCUS_WINDOW_DAYS = 7;

export interface CalendarCache {
  fetchedAt: number;
  from: number;
  to: number;
  events: CalendarEvent[];
}

/** Janela da sincronização: do começo de hoje (local) ao fim do 60º dia depois. */
export function calendarWindow(now: number): { from: number; to: number } {
  const from = startOfDay(now).getTime();
  return { from, to: addDays(from, CALENDAR_WINDOW_DAYS + 1).getTime() };
}

function isEvent(value: unknown): value is CalendarEvent {
  const e = value as Partial<CalendarEvent> | null;
  return (
    typeof e === 'object' &&
    e !== null &&
    typeof e.id === 'string' &&
    typeof e.title === 'string' &&
    typeof e.start === 'number' &&
    typeof e.end === 'number' &&
    typeof e.allDay === 'boolean'
  );
}

/** Lê o cache do texto guardado. Texto ausente ou estragado vira cache vazio. */
export function parseCache(raw: string | null): CalendarCache | null {
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CalendarCache> | null;
    if (typeof parsed !== 'object' || parsed === null || !Array.isArray(parsed.events)) {
      return null;
    }
    return {
      fetchedAt: typeof parsed.fetchedAt === 'number' ? parsed.fetchedAt : 0,
      from: typeof parsed.from === 'number' ? parsed.from : 0,
      to: typeof parsed.to === 'number' ? parsed.to : 0,
      events: parsed.events.filter(isEvent),
    };
  } catch {
    return null;
  }
}

export async function loadCalendarCache(): Promise<CalendarCache | null> {
  return parseCache(await getSetting(CALENDAR_CACHE_KEY));
}

/**
 * Eventos do cache, no formato do rules-engine (o snapshot do bloqueio usa).
 * Erro ao ler vira lista vazia: a agenda nunca impede gravar o bloqueio da dívida.
 */
export async function loadFocusEvents(): Promise<FocusEvent[]> {
  let cache: CalendarCache | null = null;
  try {
    cache = await loadCalendarCache();
  } catch (e) {
    console.warn('[agenda] falha ao ler o cache; segue sem eventos de foco', e);
  }
  // O cache cobre 60 dias pra aba Em breve; o bloqueio segue olhando só a janela curta de antes.
  const focusLimit = cache ? addDays(cache.from, FOCUS_WINDOW_DAYS + 1).getTime() : Infinity;
  return (cache?.events ?? [])
    .filter((e) => cache?.from === 0 || e.start < focusLimit)
    .map(({ id, title, start, end, allDay }) => ({
      id,
      title,
      start,
      end,
      allDay,
    }));
}

// ---------- Aviso de "a agenda mudou" (pra tela reler o cache) ----------

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeCalendarChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitCalendarChanged(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch (e) {
      console.warn('[agenda] inscrito falhou', e);
    }
  }
}

/**
 * Busca a janela na porta e troca o cache. Devolve true se os eventos mudaram
 * (aí quem chama recompila o snapshot). Falha da porta não apaga o cache: loga
 * e devolve false. Nunca rejeita.
 */
export async function syncCalendar(port: CalendarPort, now: number): Promise<boolean> {
  try {
    const { from, to } = calendarWindow(now);
    const events = (await port.listEvents(from, to)).filter(isEvent);
    const previous = await loadCalendarCache();
    const changed = JSON.stringify(previous?.events ?? []) !== JSON.stringify(events);
    const cache: CalendarCache = { fetchedAt: now, from, to, events };
    await setSetting(CALENDAR_CACHE_KEY, JSON.stringify(cache));
    if (changed) emitCalendarChanged();
    return changed;
  } catch (e) {
    console.warn('[agenda] falha ao sincronizar; fica o cache anterior', e);
    return false;
  }
}
