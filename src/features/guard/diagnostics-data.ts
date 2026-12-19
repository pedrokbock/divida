// Leitura dos dados da tela de diagnóstico: eventos no banco, arquivo do
// snapshot como o Kotlin vê e a timeline recompilada agora. Só lê; nada aqui
// grava o snapshot (quem grava é snapshot.ts).
import { File } from 'expo-file-system';

import { compileTimeline, type Timeline } from '@/core/rules-engine';
import { listGuardEvents, type GuardEventRow } from '@/data/guard-events-repo';
import { getSetting } from '@/data/settings-repo';
import { findOpenTasks } from '@/data/tasks-repo';
import { loadFocusEvents } from '@/features/calendar/cache';
import { loadContracts } from '@/features/contract';
import { loadUsageRules } from '@/features/usage-control';

import { parseSnapshotText, type SnapshotParse } from './diagnostics';
import { guardNative } from './native';
import { TIMELINE_VERSION_KEY, toFileUri } from './snapshot';

/** Quantos eventos a tela mostra. */
export const DIAGNOSTIC_EVENT_LIMIT = 100;

export function loadRecentEvents(): Promise<GuardEventRow[]> {
  return listGuardEvents(DIAGNOSTIC_EVENT_LIMIT);
}

export type SnapshotFileInfo =
  | { state: 'no_module' }
  | { state: 'missing'; path: string }
  | { state: 'unreadable'; path: string; error: string }
  | { state: 'present'; path: string; length: number; parse: SnapshotParse };

/** Estado do arquivo timeline.json que o serviço Kotlin lê. Nunca lança. */
export function readSnapshotFile(): SnapshotFileInfo {
  const path = guardNative.getTimelinePath();
  if (!path) return { state: 'no_module' };
  try {
    const file = new File(toFileUri(path));
    if (!file.exists) return { state: 'missing', path };
    const text = file.textSync();
    return { state: 'present', path, length: text.length, parse: parseSnapshotText(text) };
  } catch (e) {
    return { state: 'unreadable', path, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Versão do último snapshot que o JS registrou ter gravado (settings). */
export async function loadStoredSnapshotVersion(): Promise<string | null> {
  return getSetting(TIMELINE_VERSION_KEY);
}

/**
 * Timeline recompilada com os mesmos dados do snapshot (tarefas, contratos,
 * eventos de foco e Controle de uso), sem gravar nada.
 * Versão 0: não é um snapshot de verdade, é só pra comparar com o arquivo.
 */
export async function compileCurrentTimeline(now: number): Promise<Timeline> {
  const [tasks, contracts, focusEvents, usageRules] = await Promise.all([
    findOpenTasks(),
    loadContracts(),
    loadFocusEvents(),
    loadUsageRules(),
  ]);
  return compileTimeline(tasks, contracts, now, 0, focusEvents, usageRules);
}
