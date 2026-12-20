// Montagem da tela de resolução (deep link divida://resolver/<id>?acao=...).
// Função pura: recebe o que o app já sabe e devolve o que a tela mostra.
import { ARCHIVE_REASON_MIN_LENGTH } from '@/core/rules-engine';

export type ResolveAction = 'concluir' | 'arquivar';
export type ResolveOutcome = 'done' | 'archived';

/** O pedaço da tarefa que a tela precisa (TaskView serve). */
export interface ResolvableTask {
  title: string;
  status: 'open' | 'done' | 'archived';
  phase: string;
  dueAt: number | null;
}

/** `acao` do link: valor desconhecido ou ausente vira null (a pessoa escolhe). */
export function parseAction(value: string | string[] | undefined): ResolveAction | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const normalized = raw?.trim().toLowerCase();
  return normalized === 'concluir' || normalized === 'arquivar' ? normalized : null;
}

/** O id chega codificado como URL; id malformado é usado como veio. */
export function parseTaskId(value: string | string[] | undefined): string {
  const raw = (Array.isArray(value) ? value[0] : value) ?? '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export type ResolveView =
  | { kind: 'loading' }
  | { kind: 'missing' }
  /** Já estava feita ou arquivada quando o link abriu. */
  | { kind: 'already'; title: string; outcome: ResolveOutcome }
  /** Acabou de resolver aqui: "Dívida paga" ou "Ainda há N". */
  | { kind: 'paid'; title: string; outcome: ResolveOutcome; remaining: number }
  | {
      kind: 'resolve';
      title: string;
      /** Quanto venceu há (ms); null se ainda não venceu. */
      overdueMs: number | null;
      canComplete: true;
      canArchive: boolean;
      /** Qual caminho abrir em destaque; 'both' mostra os dois. */
      mode: ResolveAction | 'both';
      /** Pediu arquivar, mas a tarefa não está atrasada (não dá). */
      archiveUnavailable: boolean;
    };

export interface ResolveInput {
  /** undefined = carregando; null = não existe. */
  task: ResolvableTask | null | undefined;
  action: ResolveAction | null;
  now: number;
  /** Preenchido depois que concluir/arquivar deu certo nesta tela. */
  justResolved: ResolveOutcome | null;
  /** Tarefas atrasadas que restam (já sem a que acabou de ser resolvida). */
  remainingOverdue: number;
}

export function buildResolveView(input: ResolveInput): ResolveView {
  const { task, action, now, justResolved, remainingOverdue } = input;
  if (task === undefined) return { kind: 'loading' };
  if (task === null) return { kind: 'missing' };

  if (justResolved) {
    return {
      kind: 'paid',
      title: task.title,
      outcome: justResolved,
      remaining: Math.max(0, remainingOverdue),
    };
  }
  if (task.status === 'done') return { kind: 'already', title: task.title, outcome: 'done' };
  if (task.status === 'archived') {
    return { kind: 'already', title: task.title, outcome: 'archived' };
  }

  const overdue = task.phase === 'overdue';
  const overdueMs = task.dueAt !== null && now > task.dueAt ? now - task.dueAt : null;
  const archiveUnavailable = action === 'arquivar' && !overdue;
  return {
    kind: 'resolve',
    title: task.title,
    overdueMs,
    canComplete: true,
    canArchive: overdue,
    mode: archiveUnavailable ? 'concluir' : (action ?? 'both'),
    archiveUnavailable,
  };
}

/** Contador da justificativa: conta por ponto de código, sem espaços nas pontas. */
export function reasonProgress(reason: string): {
  length: number;
  enough: boolean;
  missing: number;
} {
  const length = Array.from(reason.trim()).length;
  return {
    length,
    enough: length >= ARCHIVE_REASON_MIN_LENGTH,
    missing: Math.max(0, ARCHIVE_REASON_MIN_LENGTH - length),
  };
}

/** Texto do fim: "Dívida paga" ou "Ainda há N tarefas atrasadas". */
export function paidMessage(
  outcome: ResolveOutcome,
  remaining: number,
): { title: string; body: string; tone: 'success' | 'warning' } {
  const how = outcome === 'done' ? 'Tarefa concluída.' : 'Tarefa arquivada nos Acertos.';
  if (remaining === 0) {
    return {
      title: 'Dívida paga',
      body: `${how} Os vídeos curtos estão liberados.`,
      tone: 'success',
    };
  }
  return {
    title:
      remaining === 1 ? 'Ainda há 1 tarefa atrasada' : `Ainda há ${remaining} tarefas atrasadas`,
    body: `${how} Os vídeos curtos continuam bloqueados até resolver o resto.`,
    tone: 'warning',
  };
}
