// Histórico da tarefa (task_events) em linguagem de gente. A lógica de texto é pura e
// testada; o hook só lê o banco (ao vivo).

import type { TaskEventType } from '@/core/rules-engine';

export interface TaskHistoryItem {
  id: string;
  type: TaskEventType;
  at: number;
  /** Linha principal ("Concluída com atraso"). */
  title: string;
  /** Instantes citados no evento (ex.: prazo antigo e novo), na ordem do texto. */
  instants: number[];
}

function parseMeta(meta: string | null): Record<string, unknown> {
  if (!meta) return {};
  try {
    const value: unknown = JSON.parse(meta);
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Texto do evento. `meta` é o JSON gravado em task_events.meta. */
export function describeTaskEvent(
  type: string,
  meta: string | null,
): { title: string; instants: number[] } {
  const m = parseMeta(meta);
  switch (type) {
    case 'created':
      return { title: 'Criada', instants: [] };
    case 'edited': {
      const fields = Array.isArray(m.fields) ? (m.fields as unknown[]) : [];
      if (fields.includes('description') && fields.includes('durationMin')) {
        return { title: 'Descrição e duração editadas', instants: [] };
      }
      if (fields.includes('description')) return { title: 'Descrição editada', instants: [] };
      if (fields.includes('durationMin')) return { title: 'Duração mudou', instants: [] };
      if (fields.includes('reminderOffsetMin')) return { title: 'Lembrete mudou', instants: [] };
      return { title: 'Editada (título ou prazo)', instants: [] };
    }
    case 'rescheduled': {
      const instants = [num(m.from), num(m.to)].filter((v): v is number => v !== null);
      return { title: 'Prazo reagendado', instants };
    }
    case 'date_changed': {
      const to = num(m.to);
      return {
        title: m.deadlineSet === true ? 'Ganhou data e prazo' : 'Data mudou',
        instants: to === null ? [] : [to],
      };
    }
    case 'done':
      return { title: m.late === true ? 'Concluída com atraso' : 'Concluída', instants: [] };
    case 'uncompleted':
      return {
        title:
          m.returnsDebt === true ? 'Conclusão desfeita: a dívida voltou' : 'Conclusão desfeita',
        instants: [],
      };
    case 'archived':
      return { title: 'Arquivada com justificativa', instants: [] };
    case 'deleted':
      return { title: 'Apagada', instants: [] };
    default:
      return { title: 'Alteração', instants: [] };
  }
}
