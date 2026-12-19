// Monta os dados da tela do relatório: resolve o período, lê o banco e agrega.
import { activeContract, type UtcOffsetMinutes } from '@/core/rules-engine';
import { loadContracts } from '@/features/contract';

import { buildReport, type Report } from './aggregate';
import {
  resolvePeriod,
  localDays,
  type Range,
  type ReportPeriod,
  type ReportPeriodKind,
} from './period';
import { readAllTasks, readGuardEventsForReport, readUsageRows } from './repository';

export interface ReportData {
  period: ReportPeriod;
  current: Report;
  /** Período de comparação (semana anterior), ou null. */
  previous: Report | null;
  /** Trava do contrato que vale agora, ou null sem contrato. */
  lockedUntil: number | null;
}

async function reportFor(
  range: Range,
  offset: UtcOffsetMinutes,
  tasks: Awaited<ReturnType<typeof readAllTasks>>,
): Promise<Report> {
  const [guardEvents, usage] = await Promise.all([
    readGuardEventsForReport(range),
    readUsageRows(localDays(range, offset).map((d) => d.day)),
  ]);
  return buildReport({ range, offset, tasks, guardEvents, usage });
}

/** null quando o período não existe (contrato pedido sem contrato valendo). */
export async function loadReport(
  kind: ReportPeriodKind,
  now: number,
  offset: UtcOffsetMinutes,
): Promise<ReportData | null> {
  const contract = activeContract(await loadContracts(), now);
  const period = resolvePeriod(kind, now, offset, contract);
  if (period === null) return null;
  const tasks = await readAllTasks();
  const [current, previous] = await Promise.all([
    reportFor(period.range, offset, tasks),
    period.compare ? reportFor(period.compare, offset, tasks) : Promise.resolve(null),
  ]);
  return { period, current, previous, lockedUntil: contract?.lockedUntil ?? null };
}
