// Qual agenda o app lê agora. Padrão: nenhuma (NoopCalendar). Depois que você
// liga em Ajustes e dá a permissão, vira a agenda do Android (DeviceCalendar).
// Com EXPO_PUBLIC_FAKE_CALENDAR=1, uma agenda de demonstração pra testar a tela
// e o bloqueio de foco sem eventos reais.
import { getSetting, setSetting } from '@/data/settings-repo';
import { now } from '@/lib/clock';

import { demoCalendar, NoopCalendar, type CalendarPort } from './calendar-port';
import { syncCalendar } from './cache';

/** '1' quando você ligou a leitura da agenda em Ajustes. */
export const CALENDAR_ENABLED_KEY = 'calendar.enabled';

const fake = process.env.EXPO_PUBLIC_FAKE_CALENDAR === '1' ? demoCalendar(now()) : null;

// O expo-calendar entra só quando a agenda está ligada (import tardio): assim o
// resto do app, e os testes, não carregam o módulo nativo.
async function device() {
  return import('./device-calendar');
}

/** A leitura da agenda está ligada e com a permissão dada? */
export async function isCalendarConnected(): Promise<boolean> {
  if (fake) return true;
  if ((await getSetting(CALENDAR_ENABLED_KEY)) !== '1') return false;
  return (await device()).hasCalendarPermission();
}

async function currentPort(): Promise<CalendarPort> {
  if (fake) return fake;
  if (!(await isCalendarConnected())) return new NoopCalendar();
  return new (await device()).DeviceCalendar();
}

/**
 * Sincroniza o cache com a agenda atual. true se os eventos mudaram. Sem agenda
 * ligada, o cache fica vazio (some com os eventos de foco). Nunca rejeita.
 */
export async function refreshCalendar(): Promise<boolean> {
  try {
    return await syncCalendar(await currentPort(), now());
  } catch (e) {
    console.warn('[agenda] falha ao escolher a agenda', e);
    return false;
  }
}

/** Pede a permissão e liga a leitura. true se ficou ligada. */
export async function connectCalendar(): Promise<boolean> {
  const granted = await (await device()).requestCalendarPermission();
  if (!granted) return false;
  await setSetting(CALENDAR_ENABLED_KEY, '1');
  await refreshCalendar();
  return true;
}

/** Desliga a leitura e esvazia o cache. */
export async function disconnectCalendar(): Promise<void> {
  await setSetting(CALENDAR_ENABLED_KEY, '0');
  await refreshCalendar();
}
