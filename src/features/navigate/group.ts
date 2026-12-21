// Agrupamento puro das tarefas abertas pra aba Navegar: contadores, seções,
// etiqueta e prioridade. Sem React nem banco: recebe tudo pronto.
import type { Priority, Section } from '@/core/rules-engine';
import { priorityPalettes } from '@/constants/tokens.generated';
import { sortByManualOrder } from '@/features/organize/logic';

/** O mínimo que o agrupamento precisa de uma tarefa (TaskView serve). */
export interface Groupable {
  id: string;
  projectId: string;
  sectionId: string | null;
  priority: Priority;
  dueAt: number | null;
  createdAt: number;
  /** Posição manual (arrastar); sem ela vale prioridade e prazo. */
  sortOrder?: number;
  status: string;
  /** Passo de tarefa aberta: não conta nem lista como tarefa solta. */
  isStep?: boolean;
}

const isOpenTask = (t: Groupable) => t.status === 'open' && !t.isStep;

/** Prioridade mais alta primeiro, depois prazo mais cedo (sem prazo no fim), depois criação. */
export function compareTasks(a: Groupable, b: Groupable): number {
  if (a.priority !== b.priority) return a.priority - b.priority;
  if (a.dueAt !== b.dueAt) {
    if (a.dueAt === null) return 1;
    if (b.dueAt === null) return -1;
    return a.dueAt - b.dueAt;
  }
  return a.createdAt - b.createdAt;
}

/** Quantas tarefas abertas cada projeto tem: { idDoProjeto: n }. */
export function openCountByProject(tasks: readonly Groupable[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of tasks) if (isOpenTask(t)) counts[t.projectId] = (counts[t.projectId] ?? 0) + 1;
  return counts;
}

/** Quantas tarefas abertas cada etiqueta tem, dado o mapa tarefa → etiquetas. */
export function openCountByLabel(
  tasks: readonly Groupable[],
  labelMap: Readonly<Record<string, readonly string[]>>,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of tasks) {
    if (t.status !== 'open') continue;
    for (const labelId of labelMap[t.id] ?? []) counts[labelId] = (counts[labelId] ?? 0) + 1;
  }
  return counts;
}

/** Quantas tarefas abertas há em cada prioridade (todas as chaves 1 a 4 existem). */
export function openCountByPriority(tasks: readonly Groupable[]): Record<Priority, number> {
  const counts: Record<Priority, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const t of tasks) if (t.status === 'open') counts[t.priority] += 1;
  return counts;
}

export interface SectionGroup<T> {
  /** Nulo = tarefas do projeto sem seção. */
  section: Section | null;
  tasks: T[];
}

/**
 * Tarefas abertas de um projeto agrupadas por seção. Primeiro as sem seção (se
 * houver), depois cada seção na ordem manual, mesmo vazia (pra poder renomear
 * e apagar). Tarefa apontando pra seção que não existe cai em "sem seção".
 */
export function groupProjectTasks<T extends Groupable>(
  tasks: readonly T[],
  sections: readonly Section[],
  projectId: string,
): SectionGroup<T>[] {
  const own = sections
    .filter((s) => s.projectId === projectId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt);
  const known = new Set(own.map((s) => s.id));
  const open = tasks.filter((t) => t.projectId === projectId && isOpenTask(t));

  const loose = open.filter((t) => t.sectionId === null || !known.has(t.sectionId));
  const groups: SectionGroup<T>[] = [];
  if (loose.length > 0)
    groups.push({ section: null, tasks: sortByManualOrder(loose, compareTasks) });
  for (const section of own) {
    groups.push({
      section,
      tasks: sortByManualOrder(
        open.filter((t) => t.sectionId === section.id),
        compareTasks,
      ),
    });
  }
  return groups;
}

/** Tarefas abertas com a etiqueta. */
export function tasksWithLabel<T extends Groupable>(
  tasks: readonly T[],
  labelMap: Readonly<Record<string, readonly string[]>>,
  labelId: string,
): T[] {
  return sortByManualOrder(
    tasks.filter((t) => t.status === 'open' && (labelMap[t.id] ?? []).includes(labelId)),
    compareTasks,
  );
}

/** Tarefas abertas com a prioridade. */
export function tasksWithPriority<T extends Groupable>(
  tasks: readonly T[],
  priority: Priority,
): T[] {
  return sortByManualOrder(
    tasks.filter((t) => t.status === 'open' && t.priority === priority),
    compareTasks,
  );
}

/** "3 tarefas", "1 tarefa", "Nenhuma tarefa". */
export function taskCountLabel(n: number): string {
  if (n === 0) return 'Nenhuma tarefa';
  return n === 1 ? '1 tarefa' : `${n} tarefas`;
}

/** Interpreta o parâmetro de rota da prioridade ("1" a "4" ou "p1"), ou null. */
export function parsePriorityParam(value: string | undefined): Priority | null {
  const n = Number((value ?? '').replace(/^p/i, ''));
  return n === 1 || n === 2 || n === 3 || n === 4 ? n : null;
}

/** Cores das prioridades: a paleta única do design system (tokens.json). */
export const PRIORITY_COLORS: Record<Priority, string> = { ...priorityPalettes.dark };

export interface ProjectProgress {
  open: number;
  overdue: number;
  done: number;
  /** 0 a 100: concluídas sobre (abertas + concluídas). 0 se o projeto nunca teve tarefa. */
  percent: number;
}

/** Resumo do cabeçalho do projeto: abertas, atrasadas, concluídas e o progresso. */
export function projectProgress(
  tasks: readonly (Groupable & { phase?: string })[],
  doneTasks: readonly Groupable[],
  projectId: string,
): ProjectProgress {
  const open = tasks.filter((t) => t.projectId === projectId && isOpenTask(t));
  const overdue = open.filter((t) => t.phase === 'overdue').length;
  const done = doneTasks.filter(
    (t) => t.projectId === projectId && t.status === 'done' && !t.isStep,
  ).length;
  const total = open.length + done;
  return {
    open: open.length,
    overdue,
    done,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
  };
}

/** "5 abertas · 2 atrasadas" / "Nenhuma aberta" (cabeçalho do projeto). */
export function projectSummary(p: ProjectProgress): string {
  const open = p.open === 0 ? 'Nenhuma aberta' : p.open === 1 ? '1 aberta' : `${p.open} abertas`;
  if (p.overdue === 0) return open;
  return `${open} · ${p.overdue === 1 ? '1 atrasada' : `${p.overdue} atrasadas`}`;
}
