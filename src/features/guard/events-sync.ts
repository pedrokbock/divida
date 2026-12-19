// Copia os eventos registrados pelo lado nativo (serviço, permissões, bloqueios)
// para a tabela guard_events e repassa à porta de sincronização (NoopSync na v1).
import type { NativeGuardEvent } from 'focus-guard';

import { insertGuardEvents, type GuardEventRow } from '@/data/guard-events-repo';
import { newId } from '@/lib/id';
import { syncPort, type GuardEvent } from '@/sync';

import { guardNative } from './native';

export function toGuardEventRow(event: NativeGuardEvent): GuardEventRow {
  return { id: newId(), type: event.type, at: event.at, meta: event.meta ?? null };
}

function parseMeta(meta: string | null): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  try {
    const parsed: unknown = JSON.parse(meta);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : { value: parsed };
  } catch {
    return { raw: meta };
  }
}

/** Nunca rejeita: falha vira log. */
export async function syncNativeGuardEvents(): Promise<void> {
  try {
    // drainGuardEvents apaga os eventos do lado nativo: daqui em diante só o banco tem.
    const drained = guardNative.drainGuardEvents();
    if (drained.length === 0) return;
    const rows = drained.map(toGuardEventRow);
    await insertGuardEvents(rows);
    const events: GuardEvent[] = rows.map((r) => ({
      type: r.type,
      at: r.at,
      meta: parseMeta(r.meta),
    }));
    await syncPort.sendEvents(events);
  } catch (e) {
    console.warn('[guard] falha ao copiar os eventos nativos', e);
  }
}
