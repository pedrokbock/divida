// Implementação real dos passos do "apagar tudo" (aparelho). A ordem e as
// regras ficam em wipe.ts; aqui só o "como" de cada passo.
import { File } from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { db } from '@/data/db';
import { getSetting, setSetting } from '@/data/settings-repo';
import { guardNative } from '@/features/guard/native';
import { toFileUri } from '@/features/guard/snapshot';

import { buildWipeSql, LIST_TABLES_SQL, tablesToWipe } from './sql';
import { WIPE_REQUEST_KEY, type WipePorts } from './wipe';

async function stopGuard(): Promise<void> {
  // stopService também zera a flag que o boot e o WorkManager usam pra religar.
  guardNative.stopService();
}

async function clearGuardFiles(): Promise<void> {
  // Descarta os eventos pendentes do lado nativo (o log fica na mesma pasta).
  guardNative.drainGuardEvents();
  const path = guardNative.getTimelinePath();
  if (!path) return; // sem módulo nativo (web, testes)
  // A pasta guard/ inteira: timeline.json, o .tmp e events.jsonl. O Kotlin
  // recria a pasta quando precisar. Sem snapshot o bloqueio falha aberto.
  const dir = new File(toFileUri(path)).parentDirectory;
  if (dir.exists) dir.delete();
  guardNative.notifyTimelineChanged();
}

async function clearNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.dismissAllNotificationsAsync();
}

async function clearDatabase(): Promise<void> {
  const client = db.$client;
  const names = client.getAllSync<{ name: string }>(LIST_TABLES_SQL).map((r) => r.name);
  const sql = buildWipeSql(tablesToWipe(names));
  client.withTransactionSync(() => client.execSync(sql));
}

async function getRequestedAt(): Promise<number | null> {
  const raw = await getSetting(WIPE_REQUEST_KEY);
  if (raw === null) return null;
  const at = Number(raw);
  return Number.isFinite(at) ? at : null;
}

async function setRequestedAt(at: number | null): Promise<void> {
  if (at === null) {
    db.$client.runSync('DELETE FROM settings WHERE key = ?', WIPE_REQUEST_KEY);
    return;
  }
  await setSetting(WIPE_REQUEST_KEY, String(at));
}

export const deviceWipePorts: WipePorts = {
  stopGuard,
  clearGuardFiles,
  clearNotifications,
  clearDatabase,
  getRequestedAt,
  setRequestedAt,
};
