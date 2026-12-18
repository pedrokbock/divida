// Textos da saúde do bloqueio e da dívida por ausência. Funções puras: quem
// chama passa os dados e o `now` (testável sem celular nem banco).
import { differenceInCalendarDays, format } from 'date-fns';
import type { GuardOffCause } from 'focus-guard';

import type { AbsenceVerdict, OffInterval } from '@/core/rules-engine';

import { formatDurationMs, formatEventTime } from './diagnostics';

export const OFF_CAUSE_LABEL: Record<GuardOffCause, string> = {
  service_dead: 'Serviço de bloqueio parado',
  service_stopped: 'Serviço parado por você',
  permission_usageAccess: 'Acesso ao uso desligado',
  permission_overlay: 'Sobrepor a outros apps desligado',
  permission_accessibility: 'Acessibilidade desligada',
};

export function offCauseLabel(cause: string): string {
  return (OFF_CAUSE_LABEL as Record<string, string>)[cause] ?? cause;
}

/** "17/12, de 14:05 a 18:30" ou "17/12 23:10 a 18/12 01:40". */
export function formatPeriod(from: number, end: number): string {
  if (differenceInCalendarDays(end, from) === 0) {
    return `${format(from, 'dd/MM')}, de ${format(from, 'HH:mm')} a ${format(end, 'HH:mm')}`;
  }
  return `${format(from, 'dd/MM HH:mm')} a ${format(end, 'dd/MM HH:mm')}`;
}

/** Título da tarefa criada pela dívida por ausência. */
export function absenceTaskTitle(from: number, end: number): string {
  return `Explicar ausência do bloqueio (${formatPeriod(from, end)})`;
}

/** "agora há pouco", "há 5 min", "há 3 h" (último batimento). */
export function formatAgo(at: number, now: number): string {
  const diff = now - at;
  if (diff < 60 * 1000) return 'agora há pouco';
  return `há ${formatDurationMs(diff)}`;
}

/** Batimento velho demais com o serviço desejado = provavelmente morto. */
export const HEARTBEAT_STALE_MS = 3 * 60 * 1000;

export type HeartbeatState = 'fresh' | 'stale' | 'none';

export function heartbeatState(wall: number | null, now: number): HeartbeatState {
  if (wall === null) return 'none';
  return now - wall > HEARTBEAT_STALE_MS ? 'stale' : 'fresh';
}

export function describeHeartbeat(wall: number | null, now: number): string {
  if (wall === null) return 'Nenhum batimento (serviço parado ou nunca iniciado).';
  return `Último batimento ${formatAgo(wall, now)} (${formatEventTime(wall, now)}).`;
}

export interface IntervalRow {
  key: string;
  title: string;
  period: string;
  detail: string;
  tone: 'danger' | 'warning' | 'info';
}

/** Linha da lista de intervalos desligados recentes. */
export function describeInterval(
  interval: OffInterval,
  verdict: AbsenceVerdict,
  charged: boolean,
): IntervalRow {
  const period = interval.open
    ? `desde ${format(interval.from, 'dd/MM HH:mm')} (ainda desligado)`
    : formatPeriod(interval.from, interval.end);
  const parts = [`${formatDurationMs(interval.durationMs)} desligado`];
  if (interval.screenOnMs !== null)
    parts.push(`tela ligada ${formatDurationMs(interval.screenOnMs)}`);
  if (interval.clockChanged) parts.push('hora alterada no meio');

  let status: string;
  let tone: IntervalRow['tone'];
  if (charged) {
    status = 'virou dívida';
    tone = 'danger';
  } else {
    switch (verdict.status) {
      case 'charge':
        status = 'vai virar dívida';
        tone = 'danger';
        break;
      case 'below':
        status = `abaixo do limite (${formatDurationMs(verdict.chargeableMs)} contados)`;
        tone = 'warning';
        break;
      case 'no_contract':
        status = 'sem contrato ativo, não conta';
        tone = 'info';
        break;
      case 'wait':
        status = 'hora alterada: decide quando voltar';
        tone = 'warning';
        break;
      default:
        status = 'causa desconhecida, não conta';
        tone = 'info';
    }
  }
  parts.push(status);
  return {
    key: interval.key,
    title: offCauseLabel(interval.cause),
    period,
    detail: parts.join(' · '),
    tone,
  };
}
