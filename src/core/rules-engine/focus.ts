// Eventos de foco da agenda (PROJETO.md, seções 3.7 e 4.6; FASES.md, fase 7).
// Evento cujo título contém "[foco]" tranca os alvos do contrato ativo durante
// [start, end), mesmo sem dívida. Sem contrato ativo, não bloqueia nada.
// A junção com a dívida fica em timeline.ts; aqui só a regra do foco.
import { activeContract } from './contract';
import type { Contract, TimelineFocusEvent } from './types';

/** Evento da agenda, já normalizado (instantes em epoch ms). */
export interface FocusEvent {
  id: string;
  title: string;
  /** Início, inclusivo. */
  start: number;
  /** Fim, exclusivo. */
  end: number;
  /** Evento de dia inteiro: nunca vale como foco (trancaria o dia todo por engano). */
  allDay?: boolean;
}

/**
 * Marca de foco no título: "[foco]" em qualquer lugar, sem diferenciar
 * maiúsculas, com ou sem espaço dentro dos colchetes ("[ Foco ]") e com ou sem
 * espaço depois ("[foco]estudar").
 */
export const FOCUS_TAG = /\[\s*foco\s*\]/i;

export function isFocusTitle(title: string): boolean {
  return FOCUS_TAG.test(title);
}

/** Evento que vale como foco: marca no título, horário válido e não é de dia inteiro. */
export function isFocusEvent(event: FocusEvent): boolean {
  return (
    isFocusTitle(event.title) &&
    event.allDay !== true &&
    Number.isFinite(event.start) &&
    Number.isFinite(event.end) &&
    event.end > event.start
  );
}

function byStartThenId(a: FocusEvent, b: FocusEvent): number {
  return a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/**
 * Eventos de foco valendo em `at` (start <= at < end), por início e id, sem
 * repetir id (fica o primeiro da lista de entrada).
 */
export function focusEventsAt(events: readonly FocusEvent[], at: number): TimelineFocusEvent[] {
  const seen = new Set<string>();
  const active: FocusEvent[] = [];
  for (const event of events) {
    if (seen.has(event.id) || !isFocusEvent(event)) continue;
    if (event.start <= at && at < event.end) {
      seen.add(event.id);
      active.push(event);
    }
  }
  return active.sort(byStartThenId).map(({ id, title, start, end }) => ({ id, title, start, end }));
}

/** Instantes depois de `now` em que o conjunto de eventos de foco valendo muda. */
export function focusInstants(events: readonly FocusEvent[], now: number): number[] {
  const instants: number[] = [];
  for (const event of events) {
    if (!isFocusEvent(event)) continue;
    if (event.start > now) instants.push(event.start);
    if (event.end > now) instants.push(event.end);
  }
  return instants;
}

/** Mesmos eventos de foco (pelo id, na ordem). */
export function sameFocus(
  a: readonly TimelineFocusEvent[] | undefined,
  b: readonly TimelineFocusEvent[] | undefined,
): boolean {
  const x = a ?? [];
  const y = b ?? [];
  return x.length === y.length && x.every((event, i) => event.id === y[i].id);
}

export interface FocusStatus {
  /** Eventos de foco valendo agora. */
  active: TimelineFocusEvent[];
  /** O foco está trancando algo agora (há evento e o contrato ativo tem alvo). */
  blocking: boolean;
  /**
   * Fim do bloco contínuo de foco: junta eventos sobrepostos ou encostados.
   * null se não há foco valendo agora.
   */
  until: number | null;
}

/** Situação do foco em `now`, pra tela ("bloqueio de foco ativo até 15:00"). */
export function focusStatus(
  events: readonly FocusEvent[],
  contracts: readonly Contract[],
  now: number,
): FocusStatus {
  const active = focusEventsAt(events, now);
  if (active.length === 0) return { active, blocking: false, until: null };

  let until = Math.max(...active.map((event) => event.end));
  const valid = events.filter(isFocusEvent);
  // Estende enquanto algum evento começa antes (ou no instante) do fim atual.
  let extended = true;
  while (extended) {
    extended = false;
    for (const event of valid) {
      if (event.start <= until && event.end > until) {
        until = event.end;
        extended = true;
      }
    }
  }

  const contract = activeContract(contracts, now);
  // Foco liga as regras "com dívida"; sem nenhuma, o foco não muda nada.
  const blocking = contract !== null && contract.rules.some((rule) => rule.when === 'debt');
  return { active, blocking, until };
}
