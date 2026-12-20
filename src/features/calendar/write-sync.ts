// Tarefas -> eventos do calendário "Dívida" (ADR 0016). O reconciliador é puro
// (recebe tarefas, mapa e porta) e idempotente: compara o que deveria existir
// com o que o mapa diz que existe e só mexe na diferença. Quem liga isso ao app
// (inscrição em "as tarefas mudaram", leitura do banco) fica em write-runner.ts.
import type { Task } from '@/core/rules-engine';

import type { CalendarPort, WrittenEventSpec } from './calendar-port';

/** Duração do evento, que termina no prazo da tarefa. */
export const TASK_EVENT_DURATION_MS = 30 * 60 * 1000;
/** Tarefa concluída fica na agenda (com "✓") por este tempo, depois o evento some. */
export const DONE_EVENT_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

export const DONE_PREFIX = '✓ ';
const NOTES = 'Tarefa do Dívida. Edite no app: mudar aqui não muda a tarefa.';

export interface MappedEvent {
  eventId: string;
  /** Assinatura do que foi escrito (título, início e fim): igual = nada a fazer. */
  sig: string;
}

/** Mapa tarefa -> evento escrito. */
export type EventMap = Record<string, MappedEvent>;

const sigOf = (s: WrittenEventSpec): string => `${s.title}|${s.start}|${s.end}`;

/**
 * Os eventos que deveriam existir: só tarefa pai, com prazo, aberta (ou
 * concluída há pouco, com "✓"). Arquivada, sub-tarefa e sem prazo não têm.
 */
export function desiredEvents(tasks: readonly Task[], now: number): Map<string, WrittenEventSpec> {
  const out = new Map<string, WrittenEventSpec>();
  for (const t of tasks) {
    if (t.parentId !== null || t.dueAt === null) continue;
    let title: string;
    if (t.status === 'open') title = t.title;
    else if (t.status === 'done' && t.doneAt !== null && now - t.doneAt <= DONE_EVENT_KEEP_MS) {
      title = DONE_PREFIX + t.title;
    } else continue;
    out.set(t.id, {
      title,
      start: t.dueAt - TASK_EVENT_DURATION_MS,
      end: t.dueAt,
      notes: NOTES,
    });
  }
  return out;
}

export interface ReconcileResult {
  map: EventMap;
  created: number;
  updated: number;
  deleted: number;
  failed: number;
}

/**
 * Leva o calendário ao estado desejado. Falha de uma tarefa (permissão perdida,
 * evento travado) deixa a entrada dela como estava e tenta de novo na próxima
 * vez; as outras seguem. Nunca rejeita. `save` grava o mapa depois de cada
 * mudança, pra uma queda no meio não duplicar eventos.
 */
export async function reconcileEvents(
  port: CalendarPort,
  tasks: readonly Task[],
  previous: EventMap,
  now: number,
  save: (map: EventMap) => Promise<void> = async () => {},
): Promise<ReconcileResult> {
  const wanted = desiredEvents(tasks, now);
  const map: EventMap = { ...previous };
  const result: ReconcileResult = { map, created: 0, updated: 0, deleted: 0, failed: 0 };

  const persist = async () => {
    try {
      await save({ ...map });
    } catch (e) {
      console.warn('[agenda] falha ao guardar o mapa de eventos', e);
    }
  };

  for (const [taskId, spec] of wanted) {
    const current = map[taskId];
    const sig = sigOf(spec);
    if (current && current.sig === sig) continue;
    try {
      if (current && (await port.updateEvent(current.eventId, spec))) {
        map[taskId] = { eventId: current.eventId, sig };
        result.updated++;
      } else {
        map[taskId] = { eventId: await port.createEvent(spec), sig };
        result.created++;
      }
      await persist();
    } catch (e) {
      console.warn('[agenda] falha ao escrever o evento da tarefa', e);
      result.failed++;
    }
  }

  for (const [taskId, current] of Object.entries(previous)) {
    if (wanted.has(taskId)) continue;
    try {
      await port.deleteEvent(current.eventId);
      delete map[taskId];
      result.deleted++;
      await persist();
    } catch (e) {
      console.warn('[agenda] falha ao apagar o evento da tarefa', e);
      result.failed++;
    }
  }

  return result;
}

/** Lê o mapa guardado. Texto ausente ou estragado vira mapa vazio. */
export function parseEventMap(raw: string | null): EventMap {
  if (raw === null) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const map: EventMap = {};
    for (const [taskId, v] of Object.entries(parsed)) {
      const m = v as Partial<MappedEvent> | null;
      if (m && typeof m.eventId === 'string' && typeof m.sig === 'string') {
        map[taskId] = { eventId: m.eventId, sig: m.sig };
      }
    }
    return map;
  } catch {
    return {};
  }
}
