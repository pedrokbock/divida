import { formatDuration } from '@/core/rules-engine';

// Textos da tela Hoje. Puro, testável.

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Contador abaixo do título: "5 tarefas · 2 atrasadas", "1 tarefa", "Tudo em dia". */
export function todayHeadline(overdue: number, today: number): string {
  const total = overdue + today;
  if (total === 0) return 'Tudo em dia';
  const base = plural(total, 'tarefa', 'tarefas');
  return overdue > 0 ? `${base} · ${plural(overdue, 'atrasada', 'atrasadas')}` : base;
}

/** Texto do estado vazio conforme o que existe fora de hoje. */
export function todayEmpty(elsewhere: number): { title: string; message: string } {
  if (elsewhere > 0) {
    return {
      title: 'Nada pra hoje',
      message: `${plural(elsewhere, 'tarefa espera', 'tarefas esperam')} em outro dia ou sem data. Veja em Em breve.`,
    };
  }
  return {
    title: 'Nenhuma tarefa aberta',
    message: 'Toque no + pra criar. Se vencer sem estar feita, os vídeos curtos travam.',
  };
}

/**
 * Soma das durações planejadas das tarefas de hoje (atrasadas e de hoje). Nulo se nenhuma
 * tem duração. Só planejamento: não cobra nada.
 */
export function plannedTimeLabel(tasks: readonly { durationMin: number | null }[]): string | null {
  const total = tasks.reduce((sum, t) => sum + (t.durationMin ?? 0), 0);
  return total > 0 ? `Tempo planejado: ${formatDuration(total)}` : null;
}
