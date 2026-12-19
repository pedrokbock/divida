// Cálculo puro dos horários das notificações. Nada de Expo aqui: recebe as
// tarefas, o `now` e o fuso, devolve o que agendar. Testado em schedule.test.ts.
import type { Task, UtcOffsetMinutes } from '@/core/rules-engine';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Prefixo dos identificadores dos avisos de tarefa (pra cancelar só eles). */
export const TASK_REMINDER_PREFIX = 'task-reminder:';

/** Identificador fixo da notificação de manhã. */
export const MORNING_IDENTIFIER = 'morning-plan';

/** Avisos antes de vencer: 1h e 15 min antes. */
export const TASK_REMINDER_OFFSETS = [
  { beforeMs: 60 * MINUTE_MS, label: '1 hora' },
  { beforeMs: 15 * MINUTE_MS, label: '15 minutos' },
] as const;

/**
 * Teto de avisos agendados de uma vez. O Android limita os alarmes por app
 * (cerca de 500); com folga, ficam os mais próximos. Os outros entram quando
 * as tarefas mudarem ou o app abrir de novo.
 */
export const MAX_TASK_REMINDERS = 100;

export interface PlannedReminder {
  identifier: string;
  taskId: string;
  fireAt: number;
  title: string;
  body: string;
}

type ReminderTask = Pick<Task, 'id' | 'title' | 'dueAt' | 'status'>;

/** Identificador estável de um aviso: muda se a tarefa ou o deslocamento mudam. */
export function taskReminderIdentifier(taskId: string, beforeMs: number): string {
  return `${TASK_REMINDER_PREFIX}${taskId}:${Math.round(beforeMs / MINUTE_MS)}`;
}

export function isTaskReminderIdentifier(identifier: string): boolean {
  return identifier.startsWith(TASK_REMINDER_PREFIX);
}

/** Texto do aviso. */
export function taskReminderBody(title: string, label: string): string {
  return `Vence em ${label}: ${title}. Se vencer, os vídeos curtos travam.`;
}

/**
 * Avisos a agendar: para cada tarefa aberta, 1h e 15 min antes do vencimento,
 * só os que ainda estão no futuro. Ordenados pelo horário, no máximo
 * `MAX_TASK_REMINDERS`.
 */
export function planTaskReminders(tasks: readonly ReminderTask[], now: number): PlannedReminder[] {
  const planned: PlannedReminder[] = [];
  for (const task of tasks) {
    if (task.status !== 'open') continue;
    for (const offset of TASK_REMINDER_OFFSETS) {
      const fireAt = task.dueAt - offset.beforeMs;
      if (fireAt <= now) continue;
      planned.push({
        identifier: taskReminderIdentifier(task.id, offset.beforeMs),
        taskId: task.id,
        fireAt,
        title: 'Tarefa perto de vencer',
        body: taskReminderBody(task.title, offset.label),
      });
    }
  }
  planned.sort((a, b) => a.fireAt - b.fireAt || a.identifier.localeCompare(b.identifier));
  return planned.slice(0, MAX_TASK_REMINDERS);
}

/**
 * Próximo disparo da notificação de manhã (epoch ms), estritamente depois de `now`.
 * `utcOffset` é o fuso local em minutos (Brasília = -180).
 */
export function nextMorningAt(
  now: number,
  hour: number,
  minute: number,
  utcOffset: UtcOffsetMinutes,
): number {
  const offsetMs = utcOffset * MINUTE_MS;
  const localNow = now + offsetMs;
  const localMidnight = Math.floor(localNow / DAY_MS) * DAY_MS;
  let localFire = localMidnight + (hour * 60 + minute) * MINUTE_MS;
  if (localFire <= localNow) localFire += DAY_MS;
  return localFire - offsetMs;
}

/** "08:00". */
export function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** Hora seguinte ou anterior, dando a volta no dia. */
export function stepHour(hour: number, delta: 1 | -1): number {
  return (hour + delta + 24) % 24;
}

/**
 * Minuto seguinte ou anterior em passos de `step`, dando a volta na hora (sem
 * mexer na hora). Fora do passo, encosta no múltiplo mais próximo naquela
 * direção (08:07 + 5 → 08:10; 08:07 − 5 → 08:05).
 */
export function stepMinute(minute: number, delta: 1 | -1, step: number): number {
  const next =
    minute % step === 0
      ? minute + delta * step
      : delta > 0
        ? Math.ceil(minute / step) * step
        : Math.floor(minute / step) * step;
  return ((next % 60) + 60) % 60;
}
