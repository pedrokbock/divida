// Compilação da timeline de bloqueio lida pelo Kotlin. PROJETO.md, seção 4.2,
// e docs/timeline-snapshot.md. Um degrau só: qualquer tarefa atrasada bloqueia
// todos os alvos do contrato que vale naquele instante.
import { activeContract, effectiveHistory } from './contract';
import { isOverdue } from './overdue';
import {
  ALL_APP_TARGETS,
  ALL_CONTENT_TARGETS,
  APP_TARGET_PACKAGES,
  TIMELINE_SCHEMA_VERSION,
  type Contract,
  type Task,
  type Timeline,
  type TimelineEntry,
} from './types';

/** Estado de bloqueio num instante. */
function entryAt(
  tasks: readonly Task[],
  contracts: readonly Contract[],
  at: number,
): TimelineEntry {
  const overdue = tasks
    .filter((task) => isOverdue(task, at))
    .sort((a, b) => a.dueAt - b.dueAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((task) => ({ id: task.id, title: task.title, dueAt: task.dueAt }));

  const contract = activeContract(contracts, at);
  const blocking = contract !== null && overdue.length > 0;

  return {
    at,
    blockedPackages: blocking
      ? ALL_APP_TARGETS.filter((app) => contract.apps.includes(app)).map(
          (app) => APP_TARGET_PACKAGES[app],
        )
      : [],
    blockedContent: blocking
      ? ALL_CONTENT_TARGETS.filter((item) => contract.content.includes(item))
      : [],
    overdue,
  };
}

function sameList<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/**
 * Duas entradas seguidas com o mesmo estado (ignora o `at`). Com o tempo andando,
 * a lista de atrasadas só cresce (nenhuma tarefa deixa de estar atrasada sozinha),
 * então entre entradas seguidas basta comparar o tamanho dela.
 */
function sameState(a: TimelineEntry, b: TimelineEntry): boolean {
  return (
    sameList(a.blockedPackages, b.blockedPackages) &&
    sameList(a.blockedContent, b.blockedContent) &&
    a.overdue.length === b.overdue.length
  );
}

/**
 * Compila a timeline de bloqueio a partir de `now`: uma entrada em `now` com o
 * estado atual e uma entrada a cada instante em que o estado muda no futuro
 * (vencimento de tarefa aberta, contrato que passa a valer). Entradas seguidas
 * iguais se juntam. Sem contrato ativo, nada é bloqueado; as tarefas atrasadas
 * continuam listadas em `overdue`.
 */
export function compileTimeline(
  tasks: readonly Task[],
  contracts: readonly Contract[],
  now: number,
  version: number,
): Timeline {
  const instants = new Set<number>([now]);
  for (const task of tasks) {
    // Atrasada é `now > dueAt`: passa a contar 1 ms depois do prazo.
    if (task.status === 'open' && task.dueAt + 1 > now) instants.add(task.dueAt + 1);
  }
  for (const contract of effectiveHistory(contracts)) {
    if (contract.effectiveAt > now) instants.add(contract.effectiveAt);
  }

  const entries: TimelineEntry[] = [];
  for (const at of [...instants].sort((a, b) => a - b)) {
    const entry = entryAt(tasks, contracts, at);
    const previous = entries[entries.length - 1];
    if (previous === undefined || !sameState(previous, entry)) entries.push(entry);
  }

  return {
    schemaVersion: TIMELINE_SCHEMA_VERSION,
    version,
    generatedAtWall: now,
    entries,
  };
}
