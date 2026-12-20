// Organização das tarefas no estilo Todoist (REDESENHO-2026-12-20.md, seção 7;
// ADR 0014): projetos, seções, etiquetas, prioridade, data planejada e sub-tarefas.
// Tudo aqui é organização livre: nada disso mexe no prazo final, então não
// esconde nem cria dívida (a única exceção, virar passo de outra tarefa, tem trava).
// Funções puras: `now` e o fuso vêm de fora.
import { taskPhase } from './task';
import { descendantsOf } from './subtasks';
import { INBOX_PROJECT_ID, PRIORITIES, type Priority, type Result, type Task } from './types';

// ---------- Nomes e cores ----------

export const MAX_NAME_LENGTH = 60;

/** Paleta do Todoist (hex), pra escolher cor de projeto e etiqueta. */
export const COLOR_PALETTE: readonly string[] = [
  '#b8255f',
  '#db4035',
  '#ff9933',
  '#fad000',
  '#afb83b',
  '#7ecc49',
  '#299438',
  '#6accbc',
  '#158fad',
  '#14aaf5',
  '#96c3eb',
  '#4073ff',
  '#884dff',
  '#af38eb',
  '#eb96eb',
  '#e05194',
  '#ff8d85',
  '#808080',
  '#b8b8b8',
  '#ccac93',
];
export const DEFAULT_COLOR = '#808080';

const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export function isValidColor(color: string): boolean {
  return COLOR_PATTERN.test(color);
}

/** Cor pronta pra gravar (minúscula), ou erro. */
export function normalizeColor(color: string): Result<string> {
  const trimmed = color.trim();
  if (!isValidColor(trimmed)) return { ok: false, error: 'Escolha uma cor válida.' };
  return { ok: true, value: trimmed.toLowerCase() };
}

function sameName(a: string, b: string): boolean {
  return a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }) === 0;
}

/**
 * Nome de projeto, seção ou etiqueta: sem espaços nas pontas, de 1 a 60
 * caracteres e diferente (sem contar maiúsculas e acentos) dos que já existem.
 * `what` entra na mensagem ("projeto", "seção", "etiqueta").
 */
export function normalizeName(
  name: string,
  existing: readonly string[],
  what: 'projeto' | 'seção' | 'etiqueta',
): Result<string> {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (trimmed === '')
    return { ok: false, error: `Escreva o nome d${what === 'seção' ? 'a' : 'o'} ${what}.` };
  if (Array.from(trimmed).length > MAX_NAME_LENGTH) {
    return { ok: false, error: `O nome pode ter até ${MAX_NAME_LENGTH} caracteres.` };
  }
  if (existing.some((e) => sameName(e, trimmed))) {
    return {
      ok: false,
      error: `Já existe ${what === 'seção' ? 'uma' : 'um'} ${what} com esse nome.`,
    };
  }
  return { ok: true, value: trimmed };
}

/** A Entrada não se renomeia nem se apaga. */
export function canChangeProject(projectId: string, action: 'renomear' | 'apagar'): Result {
  if (projectId === INBOX_PROJECT_ID) {
    return { ok: false, error: `A Entrada é fixa e não dá pra ${action}.` };
  }
  return { ok: true, value: undefined };
}

// ---------- Tarefa ----------

function openOnly(task: Task): Result {
  if (task.status === 'done') return { ok: false, error: 'A tarefa já foi concluída.' };
  if (task.status === 'archived') return { ok: false, error: 'A tarefa foi arquivada.' };
  return { ok: true, value: undefined };
}

export function isPriority(value: unknown): value is Priority {
  return PRIORITIES.includes(value as Priority);
}

/** Prioridade (P1 a P4): livre em qualquer tarefa aberta, a qualquer hora. */
export function setPriority(task: Task, priority: number): Result<Task> {
  const open = openOnly(task);
  if (!open.ok) return open;
  if (!isPriority(priority)) return { ok: false, error: 'A prioridade vai de P1 a P4.' };
  return { ok: true, value: { ...task, priority } };
}

/** Mover de projeto e seção: livre em qualquer tarefa aberta. (Quem chama confere que a seção é do projeto.) */
export function moveTask(task: Task, projectId: string, sectionId: string | null): Result<Task> {
  const open = openOnly(task);
  if (!open.ok) return open;
  return { ok: true, value: { ...task, projectId, sectionId } };
}

/**
 * Mudar a data planejada de uma tarefa que já tem prazo: livre, quantas vezes
 * quiser, não conta como reagendamento e não mexe no prazo (a dívida nasce do
 * prazo final). `null` tira a data planejada.
 */
export function changePlannedAt(task: Task, plannedAt: number | null): Result<Task> {
  const open = openOnly(task);
  if (!open.ok) return open;
  if (task.dueAt === null) {
    return { ok: false, error: 'A tarefa não tem data ainda: escolha o prazo dela.' };
  }
  if (plannedAt !== null && !Number.isFinite(plannedAt)) {
    return { ok: false, error: 'Escolha uma data válida.' };
  }
  return { ok: true, value: { ...task, plannedAt } };
}

/**
 * Tarefa sem data que ganha a primeira data: a data vira prazo e a tarefa passa
 * a cobrar (ADR 0014). Não conta como reagendamento.
 */
export function giveFirstDate(
  task: Task,
  due: { kind: Task['kind']; dueAt: number },
): Result<Task> {
  const open = openOnly(task);
  if (!open.ok) return open;
  if (task.dueAt !== null) return { ok: false, error: 'A tarefa já tem prazo.' };
  return {
    ok: true,
    value: { ...task, kind: due.kind, dueAt: due.dueAt, plannedAt: due.dueAt },
  };
}

/**
 * Mudar o pai de uma tarefa (`parent` = null tira do pai). Regras:
 * - a tarefa tem que estar aberta e o pai também;
 * - não pode virar passo de si mesma nem de uma descendente (ciclo);
 * - tarefa com prazo que já travou (passou da primeira hora) não vira passo: o
 *   prazo dela sumiria da dívida. Em rascunho ou sem prazo, pode;
 * - tirar do pai sempre pode (a tarefa passa a cobrar de novo).
 */
export function canSetParent(
  task: Task,
  parent: Task | null,
  tasks: readonly Task[],
  now: number,
): Result {
  if (task.status !== 'open') return { ok: false, error: 'Só tarefa aberta muda de lugar.' };
  if (parent === null) return { ok: true, value: undefined };
  if (parent.status !== 'open') {
    return { ok: false, error: 'A tarefa principal precisa estar aberta.' };
  }
  if (parent.id === task.id || descendantsOf(task.id, tasks).some((d) => d.id === parent.id)) {
    return { ok: false, error: 'Uma tarefa não pode ser passo dela mesma.' };
  }
  if (task.parentId === parent.id) return { ok: true, value: undefined };
  const phase = taskPhase(task, now);
  if (phase === 'locked' || phase === 'overdue') {
    return {
      ok: false,
      error: 'Tarefa com prazo já travada não vira passo de outra: o prazo dela sumiria da dívida.',
    };
  }
  return { ok: true, value: undefined };
}
