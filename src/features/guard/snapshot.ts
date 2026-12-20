// Ponte do bloqueio: compila a timeline (rules-engine) com as tarefas abertas e
// o histórico de contratos (mais os eventos de foco do cache da agenda e as
// regras do Controle de uso e as categorias dos apps) e grava
// o snapshot que o serviço Kotlin lê.
// Contrato do arquivo: docs/timeline-snapshot.md.
//
// Gravação atômica: escreve timeline.json.tmp na mesma pasta e move por cima de
// timeline.json. Nada aqui pode derrubar o app: qualquer erro vira log e o
// snapshot anterior continua valendo.
import { File } from 'expo-file-system';

import { compileTimeline } from '@/core/rules-engine';
import type { Timeline } from '@/core/rules-engine';
import { getSetting, setSetting } from '@/data/settings-repo';
import { findOpenTasks } from '@/data/tasks-repo';
import { loadFocusEvents } from '@/features/calendar/cache';
import { loadContracts } from '@/features/contract';
import { subscribeTasksChanged } from '@/features/tasks/events';
import { loadCategoryApps, loadUsageRules, syncAppCategories } from '@/features/usage-control';
import { now } from '@/lib/clock';

import { guardNative } from './native';

/** Chave em settings com a versão do último snapshot gravado. */
export const TIMELINE_VERSION_KEY = 'guard.timeline_version';

/** O módulo devolve caminho absoluto (/data/...); o File do Expo quer URI. */
export function toFileUri(path: string): string {
  return /^[a-z]+:\/\//i.test(path) ? path : `file://${path}`;
}

/** Versão gravada no snapshot atual, ou 0 se não há arquivo ou ele não é legível. */
function readFileVersion(file: File): number {
  try {
    if (!file.exists) return 0;
    const parsed: unknown = JSON.parse(file.textSync());
    const version = (parsed as { version?: unknown } | null)?.version;
    return typeof version === 'number' && Number.isFinite(version) ? version : 0;
  } catch {
    return 0;
  }
}

/**
 * Próxima versão: maior que a do arquivo atual e que a última que o JS gravou
 * (vale mesmo se o arquivo sumir ou o banco for restaurado de backup).
 */
async function nextVersion(file: File): Promise<number> {
  const stored = Number(await getSetting(TIMELINE_VERSION_KEY));
  const last = Math.max(Number.isFinite(stored) ? stored : 0, readFileVersion(file));
  return last + 1;
}

/** Grava `content` em `target` de forma atômica (tmp na mesma pasta + move). */
export async function writeFileAtomic(target: File, content: string): Promise<void> {
  const dir = target.parentDirectory;
  dir.create({ intermediates: true, idempotent: true });
  const tmp = new File(dir, `${target.name}.tmp`);
  // write cria o arquivo se não existe e substitui o conteúdo se existe.
  await tmp.write(content);
  // No Android o move com overwrite apaga o destino e faz rename (mesma pasta,
  // mesmo sistema de arquivos): o leitor nunca vê JSON pela metade.
  await tmp.move(target, { overwrite: true });
}

async function writeSnapshotOnce(): Promise<void> {
  try {
    const path = guardNative.getTimelinePath();
    if (!path) return; // sem módulo nativo (web, testes, Expo Go): nada a gravar
    const target = new File(toFileUri(path));

    // Apps novos entram nas categorias antes de compilar (a sincronização nunca rejeita).
    await syncAppCategories();
    const [tasks, contracts, focusEvents, usageRules, categoryApps] = await Promise.all([
      findOpenTasks(),
      loadContracts(),
      loadFocusEvents(),
      loadUsageRules(),
      loadCategoryApps(),
    ]);
    const version = await nextVersion(target);
    const timeline: Timeline = compileTimeline(
      tasks,
      contracts,
      now(),
      version,
      focusEvents,
      usageRules,
      categoryApps,
    );

    await writeFileAtomic(target, JSON.stringify(timeline));
    await setSetting(TIMELINE_VERSION_KEY, String(version));
    guardNative.notifyTimelineChanged();
  } catch (e) {
    console.warn('[guard] falha ao gravar o snapshot da timeline', e);
  }
}

// Fila: uma gravação por vez (duas ao mesmo tempo brigariam pelo .tmp). Pedidos
// que chegam durante uma gravação se juntam numa só, que roda logo depois.
let tail: Promise<void> = Promise.resolve();
let queued: Promise<void> | null = null;

/** Recompila e grava o snapshot do bloqueio. Nunca rejeita. */
export function refreshGuardSnapshot(): Promise<void> {
  if (queued) return queued;
  const run = tail.then(() => {
    queued = null;
    return writeSnapshotOnce();
  });
  queued = run;
  tail = run;
  return run;
}

let unsubscribe: (() => void) | null = null;

/** Recompila o snapshot sempre que as tarefas mudam. Chamar mais de uma vez não duplica. */
export function startGuardSnapshotSync(): void {
  if (unsubscribe) return;
  unsubscribe = subscribeTasksChanged(refreshGuardSnapshot);
}
