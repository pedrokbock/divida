// O que cada gesto de deslizar na linha pode fazer. Puro: a tela só desenha os botões
// que esta função liberar. Respeita as regras: excluir só rascunho ou sem data (1 h
// depois de criada a tarefa fica travada); "amanhã" só muda a data PLANEJADA (livre),
// nunca o prazo, e não vale pra sem data (dar a primeira data criaria dívida).
import { differenceInCalendarDays } from 'date-fns';

import { canDelete, type Task } from '@/core/rules-engine';

export interface SwipeActions {
  complete: boolean;
  tomorrow: boolean;
  remove: boolean;
  /** Atrasada: não muda de dia; deslizar pra esquerda mostra só a dica. */
  overdueHint: boolean;
}

type SwipeTask = Task & { phase: string };

export function swipeActions(task: SwipeTask, now: number): SwipeActions {
  const open = task.status === 'open';
  const when = task.plannedAt ?? task.dueAt;
  return {
    complete: open,
    tomorrow:
      open &&
      task.phase !== 'overdue' &&
      when !== null &&
      differenceInCalendarDays(when, now) !== 1,
    remove: open && canDelete(task, now).ok,
    overdueHint: open && task.phase === 'overdue',
  };
}
