// Cálculo puro dos horários das notificações. Nada de Expo aqui: recebe as
// tarefas, o `now` e o fuso, devolve o que agendar. Testado em schedule.test.ts.
import { chargingTasks, type Task, type UtcOffsetMinutes } from '@/core/rules-engine';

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
  /** `urgent` usa o canal de alta importância que passa pelo silencioso. */
  channel: 'tasks' | 'urgent';
  /** Lembrete próprio da tarefa (escolhido no detalhe). Nunca vira alarme em tela cheia. */
  own?: boolean;
}

/** Tarefas que o planejamento lê: a lista completa, pra achar quem de fato cobra. */
type ReminderTask = Task;

/** Antecedências oferecidas pro lembrete próprio da tarefa (minutos antes do prazo). */
export const OWN_REMINDER_CHOICES = [
  { minutes: 0, label: 'Na hora' },
  { minutes: 10, label: '10 min antes' },
  { minutes: 60, label: '1 h antes' },
  { minutes: 24 * 60, label: '1 dia antes' },
] as const;

const OWN_SUFFIX = 'own';

/** Texto curto da antecedência, ou null se não for uma das opções. */
export function ownReminderLabel(minutes: number | null): string | null {
  return OWN_REMINDER_CHOICES.find((c) => c.minutes === minutes)?.label ?? null;
}

function ownReminderBody(title: string, minutes: number): string {
  if (minutes === 0) return `Vence agora: ${title}.`;
  const when =
    minutes % (24 * 60) === 0
      ? minutes === 24 * 60
        ? '1 dia'
        : `${minutes / (24 * 60)} dias`
      : minutes % 60 === 0
        ? minutes === 60
          ? '1 hora'
          : `${minutes / 60} horas`
        : `${minutes} minutos`;
  return `Vence em ${when}: ${title}.`;
}

const END_OF_DAY_SUFFIX = 'eod';
const URGENT_SUFFIX = 'urgent';

/** Identificador estável de um aviso: muda se a tarefa ou o deslocamento mudam. */
export function taskReminderIdentifier(taskId: string, beforeMs: number): string {
  return `${TASK_REMINDER_PREFIX}${taskId}:${Math.round(beforeMs / MINUTE_MS)}`;
}

export function isTaskReminderIdentifier(identifier: string): boolean {
  return identifier.startsWith(TASK_REMINDER_PREFIX);
}

/** Vídeos curtos que trancam quando uma tarefa vence (texto dos avisos). */
export const LOCKED_APPS_TEXT = 'Reels, Shorts, TikTok e Kwai';

/** Texto do aviso de 1h e 15 min. */
export function taskReminderBody(title: string, label: string): string {
  return `Vence em ${label}: ${title}. Se vencer, ${LOCKED_APPS_TEXT} trancam.`;
}

/** Hora (local) do aviso das tarefas de fim do dia. */
export const END_OF_DAY_REMINDER_HOUR = 21;

/** Antecedência do lembrete urgente das P1. */
export const URGENT_BEFORE_MS = 5 * MINUTE_MS;

/** Segundo aviso da manhã (só se nada foi planejado até lá). */
export const MORNING_SECOND_HOUR = 10;
export const MORNING_SECOND_IDENTIFIER = 'morning-second';

export const TASK_REMINDER_TITLE = 'Tarefa perto de vencer';
export const OWN_REMINDER_TITLE = 'Lembrete da tarefa';
export const END_OF_DAY_TITLE = 'Falta cumprir o dia';
export const URGENT_TITLE = 'P1 vencendo agora';
export const MORNING_SECOND_TITLE = 'Ainda dá pra planejar o dia';
export const MORNING_SECOND_BODY =
  'Nada planejado hoje. Sem planejar não vira dívida, é só um lembrete.';

export interface ReminderOptions {
  /** Fuso local em minutos (Brasília = -180), pra achar o dia do prazo. */
  utcOffset: UtcOffsetMinutes;
  /** Liga o aviso das 21h da tarefa de fim do dia (padrão: ligado). */
  endOfDayEnabled?: boolean;
  /** Liga o lembrete urgente das P1 (padrão: desligado). */
  urgentP1Enabled?: boolean;
  /**
   * Liga os avisos automáticos (1h, 15 min, 21h e urgente). Desligado, sobram só os
   * lembretes próprios das tarefas, que o Pedro escolheu à mão (padrão: ligado).
   */
  autoEnabled?: boolean;
}

/**
 * Avisos a agendar. Só cobra quem `chargingTasks` diz que cobra: aberta, com
 * prazo e que não é passo de pai ativo (sem prazo, passo, concluída e arquivada
 * nunca avisam). Pra cada uma: 1h e 15 min antes do prazo; fim do dia ganha um
 * aviso às 21h do dia do prazo; P1 ganha o lembrete urgente (se ligado). Só o
 * que ainda está no futuro, ordenado pelo horário, no máximo `MAX_TASK_REMINDERS`.
 */
export function planTaskReminders(
  tasks: readonly ReminderTask[],
  now: number,
  options: ReminderOptions,
): PlannedReminder[] {
  const {
    utcOffset,
    endOfDayEnabled = true,
    urgentP1Enabled = false,
    autoEnabled = true,
  } = options;
  const planned: PlannedReminder[] = [];
  const push = (r: PlannedReminder) => {
    if (r.fireAt > now) planned.push(r);
  };
  for (const task of chargingTasks(tasks)) {
    const own = task.reminderOffsetMin;
    if (own !== null && own !== undefined && own >= 0) {
      const fireAt = task.dueAt - own * MINUTE_MS;
      // Se coincide com um aviso automático ativo da mesma tarefa, não duplica.
      const duplicate =
        autoEnabled &&
        (TASK_REMINDER_OFFSETS.some((o) => o.beforeMs === own * MINUTE_MS) ||
          (urgentP1Enabled && task.priority === 1 && own * MINUTE_MS === URGENT_BEFORE_MS));
      if (!duplicate) {
        push({
          identifier: `${TASK_REMINDER_PREFIX}${task.id}:${OWN_SUFFIX}`,
          taskId: task.id,
          fireAt,
          title: OWN_REMINDER_TITLE,
          body: ownReminderBody(task.title, own),
          // P1 mantém o canal urgente (passa pelo silencioso), mas sem alarme em tela cheia.
          channel: task.priority === 1 ? 'urgent' : 'tasks',
          own: true,
        });
      }
    }
    if (!autoEnabled) continue;
    for (const offset of TASK_REMINDER_OFFSETS) {
      push({
        identifier: taskReminderIdentifier(task.id, offset.beforeMs),
        taskId: task.id,
        fireAt: task.dueAt - offset.beforeMs,
        title: TASK_REMINDER_TITLE,
        body: taskReminderBody(task.title, offset.label),
        channel: 'tasks',
      });
    }
    if (endOfDayEnabled && task.kind === 'end_of_day') {
      const offsetMs = utcOffset * MINUTE_MS;
      const localDayStart = Math.floor((task.dueAt + offsetMs) / DAY_MS) * DAY_MS;
      push({
        identifier: `${TASK_REMINDER_PREFIX}${task.id}:${END_OF_DAY_SUFFIX}`,
        taskId: task.id,
        fireAt: localDayStart + END_OF_DAY_REMINDER_HOUR * 60 * MINUTE_MS - offsetMs,
        title: END_OF_DAY_TITLE,
        body: `Vence hoje às 23h59: ${task.title}. Se vencer, ${LOCKED_APPS_TEXT} trancam.`,
        channel: 'tasks',
      });
    }
    if (urgentP1Enabled && task.priority === 1) {
      push({
        identifier: `${TASK_REMINDER_PREFIX}${task.id}:${URGENT_SUFFIX}`,
        taskId: task.id,
        fireAt: task.dueAt - URGENT_BEFORE_MS,
        title: URGENT_TITLE,
        body: `Vence em 5 minutos: ${task.title}. ${LOCKED_APPS_TEXT} trancam em seguida.`,
        channel: 'urgent',
      });
    }
  }
  planned.sort((a, b) => a.fireAt - b.fireAt || a.identifier.localeCompare(b.identifier));
  return planned.slice(0, MAX_TASK_REMINDERS);
}

/**
 * Segundo aviso da manhã: próximo 10h local (estritamente depois de `now`) em
 * que nada ainda tenha sido planejado. "Planejado" = alguma tarefa criada
 * naquele dia local. Se esse dia já tem tarefa criada, vale o 10h do dia
 * seguinte. Devolve null se o aviso da manhã é às 10h ou depois (o segundo
 * não faria sentido). Como depende das tarefas, o serviço recalcula a cada
 * mudança de tarefa e ao abrir o app.
 */
export function planMorningSecond(
  tasks: readonly Pick<Task, 'createdAt'>[],
  now: number,
  morningHour: number,
  morningMinute: number,
  utcOffset: UtcOffsetMinutes,
): number | null {
  if (morningHour * 60 + morningMinute >= MORNING_SECOND_HOUR * 60) return null;
  const offsetMs = utcOffset * MINUTE_MS;
  let fireAt = nextMorningAt(now, MORNING_SECOND_HOUR, 0, utcOffset);
  const start = Math.floor((fireAt + offsetMs) / DAY_MS) * DAY_MS - offsetMs;
  if (tasks.some((t) => t.createdAt >= start && t.createdAt < start + DAY_MS)) fireAt += DAY_MS;
  return fireAt;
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
