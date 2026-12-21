// Data curta da linha da tarefa e sua cor, no estilo Todoist. Funções puras: recebem
// `now`. Cores por papel (o componente traduz o tom pro tema):
// vermelho = atrasada, verde = hoje, âmbar = amanhã, roxo = 2 a 7 dias, neutro = depois.
import { differenceInCalendarDays, format, isSameYear } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';

import type { Task } from '@/core/rules-engine';

export type DateTone = 'danger' | 'success' | 'warning' | 'violet' | 'muted';

export interface RowDate {
  label: string;
  tone: DateTone;
}

type DateTask = Pick<Task, 'status' | 'kind' | 'dueAt' | 'plannedAt' | 'doneAt'> & {
  phase: string;
};

function time(at: number): string {
  const d = new Date(at);
  const m = d.getMinutes();
  return m === 0 ? `${d.getHours()}h` : `${d.getHours()}h${String(m).padStart(2, '0')}`;
}

/** "Hoje", "Amanhã", "Ontem", "sex." (até 6 dias), "20 dez." (com ano se for outro). */
export function shortDay(at: number, now: number): string {
  const diff = differenceInCalendarDays(at, now);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Amanhã';
  if (diff === -1) return 'Ontem';
  if (diff > 1 && diff < 7) return format(at, 'EEE', { locale: ptBR });
  return format(at, isSameYear(at, now) ? 'd MMM' : 'd MMM yyyy', { locale: ptBR });
}

/** Tom da data conforme a distância em dias do calendário. */
export function toneForDays(diff: number, overdue: boolean): DateTone {
  if (overdue || diff < 0) return 'danger';
  if (diff === 0) return 'success';
  if (diff === 1) return 'warning';
  if (diff <= 7) return 'violet';
  return 'muted';
}

/**
 * Data que aparece na linha: a planejada (ou o prazo). Tarefa só com horário mostra
 * a hora ("Hoje 14h"). Sem data: nada. Concluída: "Concluída hoje" em neutro.
 * Planejada que passou sem o prazo vencer fica âmbar (não é dívida).
 */
export function rowDate(task: DateTask, now: number): RowDate | null {
  if (task.status === 'done') {
    return task.doneAt === null
      ? null
      : { label: `Concluída ${shortDay(task.doneAt, now).toLowerCase()}`, tone: 'muted' };
  }
  if (task.status === 'archived') return null;
  const when = task.plannedAt ?? task.dueAt;
  if (when === null) return null;

  const diff = differenceInCalendarDays(when, now);
  const overdue = task.phase === 'overdue';
  const withTime = task.kind === 'timed' && task.dueAt === when;
  const label = withTime ? `${shortDay(when, now)} ${time(when)}` : shortDay(when, now);

  if (overdue) return { label, tone: 'danger' };
  if (diff < 0) return { label, tone: 'warning' };
  return { label, tone: toneForDays(diff, false) };
}
