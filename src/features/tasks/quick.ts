// Criação rápida e atalhos de horário (propostas de 19/12/2026, ideias 1 e 2).
// Puro: recebe `now` e o fuso de fora, pra testar sem relógio.
import { DRAFT_WINDOW_MS, type NewTaskInput, type UtcOffsetMinutes } from '@/core/rules-engine';
import { parseDictation } from '@/features/voice/parse';

const HOUR_MS = 60 * 60 * 1000;
/** Mesma margem do formulário: o prazo não fica no limite da hora de rascunho. */
const MIN_MARGIN_MS = 60_000;

/**
 * Texto do campo rápido da tela Hoje para tarefa nova. Sem pista de horário,
 * vira fim do dia; "às 18h", "amanhã", "sexta 9h" viram tarefa com horário
 * (mesmo parser da voz). Quem salva confere a regra da hora de rascunho.
 */
export function quickAddInput(text: string, now: number, offset: UtcOffsetMinutes): NewTaskInput {
  const hints = parseDictation(text, now, offset);
  const title = hints.title.trim() || text.trim();
  if (hints.kind === 'timed' && hints.dueAt !== null) {
    return { title, kind: 'timed', dueAt: hints.dueAt };
  }
  return { title, kind: 'end_of_day' };
}

export interface QuickTime {
  label: string;
  at: number;
}

/** Horário local `hour`:00 do dia de `at`, mais `days`. */
function atHour(at: number, hour: number, days = 0): number {
  const d = new Date(at);
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
}

/**
 * Atalhos de horário pra tarefa com horário: "em 2h" (arredondado pra cima em
 * 15 min), 12h, 18h e 21h de hoje que ainda caibam depois da hora de rascunho, e
 * "amanhã 9h". No máximo quatro, sem repetir horário.
 */
export function quickTimes(now: number): QuickTime[] {
  const min = now + DRAFT_WINDOW_MS + MIN_MARGIN_MS;
  const inTwo = new Date(now + 2 * HOUR_MS);
  inTwo.setSeconds(0, 0);
  const rest = inTwo.getMinutes() % 15;
  if (rest !== 0) inTwo.setMinutes(inTwo.getMinutes() + 15 - rest);

  const candidates: QuickTime[] = [
    { label: 'Em 2h', at: inTwo.getTime() },
    ...[12, 18, 21].map((h) => ({ label: `Hoje ${h}h`, at: atHour(now, h) })),
    { label: 'Amanhã 9h', at: atHour(now, 9, 1) },
  ];
  const out: QuickTime[] = [];
  for (const c of candidates) {
    if (c.at < min || out.some((o) => o.at === c.at)) continue;
    out.push(c);
  }
  // "Amanhã 9h" fica sempre (é o atalho da noite), mesmo que passe de quatro.
  return out.length > 4 ? [...out.slice(0, 3), out[out.length - 1]] : out;
}
