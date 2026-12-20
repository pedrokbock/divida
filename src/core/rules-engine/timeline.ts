// Compilação da timeline de bloqueio lida pelo Kotlin. PROJETO.md, seção 4.2,
// e docs/timeline-snapshot.md. Cada regra do contrato (rules.ts) diz se o app
// bloqueia sempre ou só com dívida. Um degrau só: qualquer tarefa atrasada liga
// todas as regras "com dívida". Evento "[foco]" da agenda conta como dívida
// durante o horário dele (regra em focus.ts). TikTok e Kwai sem bloqueio
// continuam vigiados (camada de atrito, seção 3.6).
import { activeContract, effectiveHistory } from './contract';
import { focusEventsAt, focusInstants, sameFocus, type FocusEvent } from './focus';
import { isOverdue } from './overdue';
import { layerTargets } from './layers';
import { compileTimeLimits } from './time-limits';
import { chargingTasks, type DatedTask } from './subtasks';
import {
  FRICTION_DELAY_MS,
  FRICTION_GRACE_MS,
  TIMELINE_SCHEMA_VERSION,
  type CategoryApp,
  type Contract,
  type Task,
  type Timeline,
  type TimelineEntry,
  type UsageRule,
} from './types';

/** Estado de bloqueio num instante. */
function entryAt(
  tasks: readonly DatedTask[],
  contracts: readonly Contract[],
  focusEvents: readonly FocusEvent[],
  usageRules: readonly UsageRule[],
  apps: readonly CategoryApp[],
  at: number,
): TimelineEntry {
  const overdue = tasks
    .filter((task) => isOverdue(task, at))
    .sort((a, b) => a.dueAt - b.dueAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((task) => ({ id: task.id, title: task.title, dueAt: task.dueAt }));

  const focus = focusEventsAt(focusEvents, at);
  const contract = activeContract(contracts, at);
  // Duas camadas (layers.ts): o controle vale sempre; a dívida (tarefa atrasada ou foco) liga por cima.
  const targets = layerTargets(
    { control: { usageRules }, contract, apps },
    overdue.length > 0 || focus.length > 0,
  );

  // Limites por dia (ADR 0017): valem sempre, com ou sem dívida; só o Kotlin sabe o uso do dia.
  const timeLimits = compileTimeLimits(contract?.timeLimits ?? [], apps);

  return {
    at,
    ...targets,
    overdue,
    // Só com foco valendo: sem agenda, o snapshot fica idêntico ao de antes.
    ...(focus.length > 0 ? { focus } : {}),
    ...(timeLimits.length > 0 ? { timeLimits } : {}),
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
    sameList(a.watchedPackages, b.watchedPackages) &&
    sameList(a.blockedPackages, b.blockedPackages) &&
    sameList(a.blockedContent, b.blockedContent) &&
    a.overdue.length === b.overdue.length &&
    sameFocus(a.focus, b.focus) &&
    JSON.stringify(a.timeLimits ?? []) === JSON.stringify(b.timeLimits ?? [])
  );
}

/**
 * Compila a timeline de bloqueio a partir de `now`: uma entrada em `now` com o
 * estado atual e uma entrada a cada instante em que o estado muda no futuro
 * (vencimento de tarefa aberta, contrato que passa a valer, início ou fim de
 * evento de foco). Entradas seguidas iguais se juntam. As regras do Controle de
 * uso (ADR 0011) e as categorias "sempre" (ADR 0015) valem sempre, com ou sem contrato. Sem contrato ativo, só elas
 * bloqueiam; as tarefas atrasadas e os eventos de foco continuam listados.
 */
export function compileTimeline(
  tasks: readonly Task[],
  contracts: readonly Contract[],
  now: number,
  version: number,
  focusEvents: readonly FocusEvent[] = [],
  usageRules: readonly UsageRule[] = [],
  installedApps: readonly CategoryApp[] = [],
): Timeline {
  // Só cobra quem tem prazo e não é passo de pai ativo (ADR 0014): tarefa sem data
  // nunca entra na timeline.
  const charging = chargingTasks(tasks);
  const instants = new Set<number>([now]);
  for (const task of charging) {
    // Atrasada é `now > dueAt`: passa a contar 1 ms depois do prazo.
    if (task.status === 'open' && task.dueAt + 1 > now) instants.add(task.dueAt + 1);
  }
  for (const contract of effectiveHistory(contracts)) {
    if (contract.effectiveAt > now) instants.add(contract.effectiveAt);
  }
  for (const at of focusInstants(focusEvents, now)) instants.add(at);

  const entries: TimelineEntry[] = [];
  for (const at of [...instants].sort((a, b) => a - b)) {
    const entry = entryAt(charging, contracts, focusEvents, usageRules, installedApps, at);
    const previous = entries[entries.length - 1];
    if (previous === undefined || !sameState(previous, entry)) entries.push(entry);
  }

  return {
    schemaVersion: TIMELINE_SCHEMA_VERSION,
    version,
    generatedAtWall: now,
    friction: { delayMs: FRICTION_DELAY_MS, graceMs: FRICTION_GRACE_MS },
    entries,
  };
}
