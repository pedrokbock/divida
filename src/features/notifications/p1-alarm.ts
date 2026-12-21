// Decisão de entrega do aviso P1: alarme em tela cheia (módulo nativo p1-alarm)
// ou, sem permissão ou com falha, a notificação normal do canal urgente.
// Puro: recebe a "porta" do módulo, então roda em Jest sem Android. Ver ADR 0018.
import type { PlannedReminder } from './schedule';

/** O que o módulo nativo oferece (subconjunto de modules/p1-alarm). */
export interface P1AlarmPort {
  getStatus(): { fullScreenIntent: boolean; exactAlarm: boolean };
  schedule(id: string, taskId: string, title: string, fireAt: number): void;
  cancelAll(): void;
}

export type UrgentDelivery = 'alarm' | 'notification';

/**
 * Só o aviso urgente (P1) vira alarme, e só se o módulo existe e a tela cheia
 * está liberada. Sem módulo (build antigo, iOS, Jest) ou sem permissão: notificação.
 */
export function chooseDelivery(
  reminder: Pick<PlannedReminder, 'channel' | 'own'>,
  status: ReturnType<P1AlarmPort['getStatus']> | null,
): UrgentDelivery {
  // Lembrete próprio de P1 usa o canal urgente, mas nunca acende a tela cheia.
  if (reminder.channel !== 'urgent' || reminder.own) return 'notification';
  return status?.fullScreenIntent ? 'alarm' : 'notification';
}

/** Lê a permissão sem deixar uma falha nativa derrubar o agendamento. */
export function readStatus(port: P1AlarmPort | null): ReturnType<P1AlarmPort['getStatus']> | null {
  if (!port) return null;
  try {
    return port.getStatus();
  } catch (e) {
    console.warn('[p1-alarm] falha ao ler o estado', e);
    return null;
  }
}

/**
 * Separa o plano em alarmes e notificações e agenda os alarmes. O que o módulo
 * recusar volta na lista de notificações (falha graciosa: o aviso nunca some).
 * `titleOf` dá o título puro da tarefa pra tela do alarme.
 */
export function deliverReminders(
  plan: readonly PlannedReminder[],
  port: P1AlarmPort | null,
  titleOf: (taskId: string) => string,
): { notifications: PlannedReminder[]; alarms: PlannedReminder[] } {
  const status = readStatus(port);
  const notifications: PlannedReminder[] = [];
  const alarms: PlannedReminder[] = [];
  for (const r of plan) {
    if (port && chooseDelivery(r, status) === 'alarm') {
      try {
        port.schedule(r.identifier, r.taskId, titleOf(r.taskId), r.fireAt);
        alarms.push(r);
        continue;
      } catch (e) {
        console.warn('[p1-alarm] falha ao agendar, usando a notificação', e);
      }
    }
    notifications.push(r);
  }
  return { notifications, alarms };
}

/** Cancela todos os alarmes; falha nativa só vira aviso no log. */
export function cancelAlarms(port: P1AlarmPort | null): void {
  if (!port) return;
  try {
    port.cancelAll();
  } catch (e) {
    console.warn('[p1-alarm] falha ao cancelar', e);
  }
}
