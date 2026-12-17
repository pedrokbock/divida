// API das notificações. `initNotifications` é chamado uma vez ao abrir o app
// (src/features/bootstrap.ts); o resto é usado pela tela Ajustes.
import { initNotificationsOnce } from './service';

export {
  applySchedules,
  ensurePermission,
  getNotificationPermission,
  loadNotificationSettings,
  rescheduleTaskReminders,
  updateNotificationSettings,
  type PermissionState,
} from './service';
export { formatTime, nextMorningAt } from './schedule';
export { DEFAULT_NOTIFICATION_SETTINGS, type NotificationSettings } from './settings';

/** Configura canais, categorias e agendamentos. Chamado uma vez ao abrir o app. */
export function initNotifications(): Promise<void> {
  return initNotificationsOnce();
}
