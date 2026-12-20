// Qual agenda o app lê e escreve agora. Padrão: nenhuma (NoopCalendar). Depois
// que você liga em Ajustes e dá a permissão, vira a agenda do Android
// (DeviceCalendar). Ler e escrever são chaves separadas (ADR 0016).
// Com EXPO_PUBLIC_FAKE_CALENDAR=1, uma agenda de demonstração pra testar a tela
// e o bloqueio de foco sem eventos reais.
import { getSetting, setSetting } from '@/data/settings-repo';
import { findAllTasks } from '@/data/tasks-repo';
import { subscribeTasksChanged } from '@/features/tasks/events';
import { now } from '@/lib/clock';

import { demoCalendar, NoopCalendar, type CalendarPort } from './calendar-port';
import { syncCalendar } from './cache';
import { parseEventMap, reconcileEvents } from './write-sync';

/** '1' quando você ligou a leitura da agenda em Ajustes. */
export const CALENDAR_ENABLED_KEY = 'calendar.enabled';
/** '1' quando você ligou a escrita das tarefas na agenda (desligada por padrão). */
export const CALENDAR_WRITE_ENABLED_KEY = 'calendar.write.enabled';
/** Id do calendário "Dívida" no aparelho. */
export const OWN_CALENDAR_ID_KEY = 'calendar.write.calendarId';
/** Mapa tarefa -> evento (JSON). */
export const EVENT_MAP_KEY = 'calendar.write.map';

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

async function deviceCalendar() {
  const { DeviceCalendar } = await device();
  return new DeviceCalendar({
    ownCalendarId: await getSetting(OWN_CALENDAR_ID_KEY),
    saveOwnCalendarId: (id) => setSetting(OWN_CALENDAR_ID_KEY, id),
  });
}

async function currentPort(): Promise<CalendarPort> {
  if (fake) return fake;
  if (!(await isCalendarConnected())) return new NoopCalendar();
  return deviceCalendar();
}

/** A escrita das tarefas na agenda está ligada em Ajustes? */
export async function isWriteEnabled(): Promise<boolean> {
  return (await getSetting(CALENDAR_WRITE_ENABLED_KEY)) === '1';
}

/** A escrita está ligada e com a permissão dada? */
export async function isWriteConnected(): Promise<boolean> {
  if (!(await isWriteEnabled())) return false;
  return fake ? true : (await device()).hasCalendarPermission();
}

/** A porta pra escrever, ou null se a escrita está desligada ou sem permissão. */
export async function currentWritePort(): Promise<CalendarPort | null> {
  if (!(await isWriteEnabled())) return null;
  if (fake) return fake;
  if (!(await (await device()).hasCalendarPermission())) return null;
  return deviceCalendar();
}

/**
 * Sincroniza o cache com a agenda atual. true se os eventos mudaram. Sem agenda
 * ligada, o cache fica vazio (some com os eventos de foco). Nunca rejeita.
 */
export async function refreshCalendar(): Promise<boolean> {
  startTaskEventSync(); // idempotente: a escrita das tarefas pega carona na abertura do app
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

// ---------- Escrita das tarefas na agenda (reconciliador em write-sync.ts) ----------

let running: Promise<void> | null = null;
let again = false;

async function runOnce(): Promise<void> {
  if (!(await isWriteEnabled())) return;
  const port = await currentWritePort();
  if (!port) return;
  const tasks = await findAllTasks();
  const previous = parseEventMap(await getSetting(EVENT_MAP_KEY));
  await reconcileEvents(port, tasks, previous, now(), (map) =>
    setSetting(EVENT_MAP_KEY, JSON.stringify(map)),
  );
}

/** Reconcilia tarefas e eventos agora (ou logo depois da rodada em andamento). Nunca rejeita. */
export function syncTaskEvents(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        try {
          await runOnce();
        } catch (e) {
          console.warn('[agenda] falha ao escrever as tarefas na agenda', e);
        }
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

let unsubscribe: (() => void) | null = null;

/** Passa a reconciliar a cada mudança nas tarefas. Pode chamar várias vezes. */
export function startTaskEventSync(): void {
  if (unsubscribe) return;
  unsubscribe = subscribeTasksChanged(() => {
    void syncTaskEvents(); // sem esperar: salvar a tarefa não depende da agenda
  });
  void syncTaskEvents();
}

/** Pede a permissão e liga a escrita das tarefas na agenda. true se ficou ligada. */
export async function connectCalendarWrite(): Promise<boolean> {
  if (!fake) {
    const granted = await (await device()).requestCalendarPermission();
    if (!granted) return false;
  }
  await setSetting(CALENDAR_WRITE_ENABLED_KEY, '1');
  startTaskEventSync();
  await syncTaskEvents();
  return true;
}

/**
 * Desliga a escrita. Os eventos que já estão no calendário "Dívida" ficam lá
 * (apague o calendário no Google Agenda se não os quiser).
 */
export async function disconnectCalendarWrite(): Promise<void> {
  await setSetting(CALENDAR_WRITE_ENABLED_KEY, '0');
}
