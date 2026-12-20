// Dívida por ausência (PROJETO.md 3.5 e 12; ADR 0007). Funções puras: o `now`
// vem de fora e os eventos chegam já lidos do log de guarda.
//
// 1. reconstructOffIntervals: monta, a partir dos eventos guard_off / guard_on /
//    time_changed registrados pelo Kotlin, os intervalos em que o bloqueio
//    esteve desligado.
// 2. planAbsenceDebts: decide quais intervalos viram dívida (uma por intervalo,
//    nunca duas pro mesmo período).
// 3. absenceTask: monta a tarefa já vencida "Explicar ausência do bloqueio".
import { activeContract, effectiveHistory } from './contract';
import { hasRuleScope } from './rules';
import { ABSENCE_THRESHOLD_MS, TASK_DEFAULTS, type Contract, type Task } from './types';

/** Evento do log de guarda, com o meta já convertido de JSON. */
export interface GuardSignal {
  type: string;
  at: number;
  meta: Record<string, unknown> | null;
}

/** O que a causa desliga: apps inteiros (TikTok, Kwai) ou conteúdo (Reels, Shorts). */
export type AbsenceScope = 'apps' | 'content';

/**
 * Escopo de cada causa. O serviço de Accessibility roda à parte e lê a timeline
 * sozinho, então serviço morto e Acesso ao uso só desligam os apps inteiros.
 * Causa desconhecida (Kotlin mais novo) não gera dívida: falha aberta.
 */
export const ABSENCE_CAUSE_SCOPE: Record<string, AbsenceScope> = {
  service_dead: 'apps',
  service_stopped: 'apps',
  permission_usageAccess: 'apps',
  permission_overlay: 'apps',
  permission_accessibility: 'content',
};

export interface OffInterval {
  /** Chave estável do intervalo: `${cause}:${since}`. */
  key: string;
  cause: string;
  /** Início registrado no guard_off (relógio de parede). */
  since: number;
  /** Início efetivo (depois de um reinício, conta só desde o boot). */
  from: number;
  /** Fim: guard_on, ou `now` se ainda aberto. */
  end: number;
  /** Duração pelo relógio monotônico (fechado) ou pelo de parede (aberto). */
  durationMs: number;
  /** Tempo de tela ligada na janela, se o Kotlin conseguiu medir. */
  screenOnMs: number | null;
  open: boolean;
  /** Houve mudança de hora (não de fuso) dentro do intervalo. */
  clockChanged: boolean;
}

function num(meta: Record<string, unknown> | null, key: string): number | null {
  const value = meta?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function str(meta: Record<string, unknown> | null, key: string): string | null {
  const value = meta?.[key];
  return typeof value === 'string' && value !== '' ? value : null;
}

/**
 * Intervalos desligados, em ordem de início. Um guard_on fecha a causa aberta
 * (ou traz o próprio `since`, quando o guard_off se perdeu); o que sobra aberto
 * termina em `now`. Mudança de hora só conta com kind 'time': trocar de fuso
 * não mexe no epoch.
 */
export function reconstructOffIntervals(
  signals: readonly GuardSignal[],
  now: number,
): OffInterval[] {
  const sorted = [...signals].sort((a, b) => a.at - b.at);
  const timeChanges = sorted
    .filter((s) => s.type === 'time_changed' && str(s.meta, 'kind') !== 'timezone')
    .map((s) => s.at);
  const openByCause = new Map<string, number>();
  const intervals: Omit<OffInterval, 'clockChanged'>[] = [];

  for (const signal of sorted) {
    const cause = str(signal.meta, 'cause');
    if (!cause) continue;
    if (signal.type === 'guard_off') {
      if (!openByCause.has(cause)) openByCause.set(cause, num(signal.meta, 'since') ?? signal.at);
    } else if (signal.type === 'guard_on') {
      const since = num(signal.meta, 'since') ?? openByCause.get(cause);
      openByCause.delete(cause);
      if (since === undefined || since === null) continue;
      const from = num(signal.meta, 'from') ?? since;
      const end = Math.max(signal.at, from);
      const offMs = num(signal.meta, 'offMs');
      intervals.push({
        key: `${cause}:${since}`,
        cause,
        since,
        from,
        end,
        durationMs: offMs !== null && offMs >= 0 ? offMs : end - from,
        screenOnMs: num(signal.meta, 'screenOnMs'),
        open: false,
      });
    }
  }

  for (const [cause, since] of openByCause) {
    const end = Math.max(now, since);
    intervals.push({
      key: `${cause}:${since}`,
      cause,
      since,
      from: since,
      end,
      durationMs: end - since,
      screenOnMs: null,
      open: true,
    });
  }

  return intervals
    .map((i) => ({ ...i, clockChanged: timeChanges.some((at) => at >= i.from && at <= i.end) }))
    .sort((a, b) => a.from - b.from || a.key.localeCompare(b.key));
}

function hasScope(contract: Contract | null, scope: AbsenceScope): boolean {
  if (!contract) return false;
  return hasRuleScope(contract.rules, scope === 'apps' ? 'app' : 'short_video');
}

/** Quanto de [from, end] teve contrato ativo com alvo no escopo. */
export function contractCoverageMs(
  contracts: readonly Contract[],
  from: number,
  end: number,
  scope: AbsenceScope,
): number {
  if (end <= from) return 0;
  const cuts = effectiveHistory(contracts)
    .map((c) => c.effectiveAt)
    .filter((at) => at > from && at < end);
  const points = [from, ...Array.from(new Set(cuts)).sort((a, b) => a - b), end];
  let covered = 0;
  for (let i = 0; i < points.length - 1; i++) {
    if (hasScope(activeContract(contracts, points[i]), scope)) covered += points[i + 1] - points[i];
  }
  return covered;
}

export type AbsenceVerdict =
  | { status: 'charge'; chargeableMs: number }
  | { status: 'below'; chargeableMs: number }
  | { status: 'no_contract' }
  | { status: 'unknown_cause' }
  | { status: 'wait' };

/**
 * Avalia um intervalo, sem olhar dívidas já criadas:
 * - só conta o tempo com contrato ativo no escopo da causa;
 * - fechado: duração monotônica (mudar a hora não encurta nem alonga) limitada
 *   ao tempo de tela ligada (celular parado na mesa não é ausência). Se a hora
 *   mudou no meio, o tempo de tela (medido no relógio de parede) é ignorado;
 * - aberto: duração de parede limitada ao tempo de tela; se a hora mudou no
 *   meio, espera fechar (wait), quando a duração monotônica fica disponível.
 */
export function assessOffInterval(
  interval: OffInterval,
  contracts: readonly Contract[],
  thresholdMs: number = ABSENCE_THRESHOLD_MS,
): AbsenceVerdict {
  const scope = ABSENCE_CAUSE_SCOPE[interval.cause];
  if (!scope) return { status: 'unknown_cause' };
  if (interval.open && interval.clockChanged) return { status: 'wait' };

  const span = interval.end - interval.from;
  const fraction =
    span > 0
      ? contractCoverageMs(contracts, interval.from, interval.end, scope) / span
      : hasScope(activeContract(contracts, interval.from), scope)
        ? 1
        : 0;
  if (fraction <= 0) return { status: 'no_contract' };

  const useScreen = interval.screenOnMs !== null && !interval.clockChanged;
  const active = useScreen
    ? Math.min(interval.durationMs, interval.screenOnMs as number)
    : interval.durationMs;
  const chargeableMs = Math.max(0, Math.round(active * fraction));
  return chargeableMs > thresholdMs
    ? { status: 'charge', chargeableMs }
    : { status: 'below', chargeableMs };
}

/** Dívida por ausência já criada (tabela absence_debts). */
export interface AbsenceRecord {
  key: string;
  from: number;
  end: number;
}

export interface AbsenceCharge {
  key: string;
  cause: string;
  from: number;
  end: number;
  chargeableMs: number;
  open: boolean;
}

function overlaps(a: { from: number; end: number }, b: { from: number; end: number }): boolean {
  return a.from < b.end && b.from < a.end;
}

/**
 * Intervalos que viram dívida agora. Idempotente: pula a chave já cobrada e
 * qualquer intervalo que se sobreponha a uma dívida existente ou a outro
 * escolhido na mesma chamada (duas causas ao mesmo tempo = uma ausência só).
 */
export function planAbsenceDebts(
  intervals: readonly OffInterval[],
  contracts: readonly Contract[],
  existing: readonly AbsenceRecord[],
  thresholdMs: number = ABSENCE_THRESHOLD_MS,
): AbsenceCharge[] {
  const taken: { from: number; end: number }[] = [...existing];
  const keys = new Set(existing.map((e) => e.key));
  const charges: AbsenceCharge[] = [];
  for (const interval of intervals) {
    if (keys.has(interval.key)) continue;
    if (taken.some((t) => overlaps(t, interval))) continue;
    const verdict = assessOffInterval(interval, contracts, thresholdMs);
    if (verdict.status !== 'charge') continue;
    charges.push({
      key: interval.key,
      cause: interval.cause,
      from: interval.from,
      end: interval.end,
      chargeableMs: verdict.chargeableMs,
      open: interval.open,
    });
    taken.push(interval);
    keys.add(interval.key);
  }
  return charges;
}

/**
 * Tarefa da dívida: com horário, já vencida (vence no fim do intervalo, ou 1 ms
 * antes de `now` se ele ainda está aberto). Segue as regras de qualquer tarefa
 * atrasada: bloqueia, não se apaga nem edita, sai concluindo ou arquivando com
 * justificativa (Acertos). Título e id vêm de quem chama.
 */
export function absenceTask(charge: AbsenceCharge, id: string, title: string, now: number): Task {
  const dueAt = Math.min(charge.end, now - 1);
  return {
    ...TASK_DEFAULTS,
    id,
    title,
    kind: 'timed',
    dueAt,
    plannedAt: dueAt,
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: now,
  };
}
