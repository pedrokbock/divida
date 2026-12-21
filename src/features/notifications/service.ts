// Lado de plataforma das notificações: canais, categoria com resposta em texto,
// permissão, agendamento e o que fazer quando o Pedro toca ou responde.
// O cálculo dos horários fica em schedule.ts (puro, testado).
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { Alert, Platform } from 'react-native';

import { createTask, listOpenTasks, subscribeTasksChanged } from '@/features/tasks';
import { now, utcOffset } from '@/lib/clock';

import { cancelAlarms, deliverReminders } from './p1-alarm';
import { getP1AlarmPort } from './p1-alarm-native';
import {
  isTaskReminderIdentifier,
  MORNING_IDENTIFIER,
  MORNING_SECOND_BODY,
  MORNING_SECOND_IDENTIFIER,
  MORNING_SECOND_TITLE,
  planMorningSecond,
  planTaskReminders,
} from './schedule';
import {
  loadNotificationSettings,
  saveNotificationSettings,
  type NotificationSettings,
} from './settings';

// ---------- Identificadores ----------

/** Canais Android. Depois de criado, o Android não deixa mudar a importância. */
export const CHANNEL_TASKS = 'task-reminders';
export const CHANNEL_MORNING = 'morning-plan';
/**
 * Lembrete urgente das P1: importância máxima e `bypassDnd`, que fura o modo
 * "Não perturbe" se o Pedro der esse acesso ao app nas configurações do Android.
 * O alarme em tela cheia não existe no expo-notifications: vem do módulo nativo
 * modules/p1-alarm (ADR 0018). Este canal é o plano B: sem o módulo ou sem a
 * permissão de tela cheia, o aviso sai como notificação heads-up, com som e vibração.
 */
export const CHANNEL_URGENT = 'urgent-p1';

/** Categoria da notificação de manhã (sem ":" nem "-", ver doc do expo-notifications). */
export const MORNING_CATEGORY = 'morning_plan';
/** Ação de resposta com texto: cria tarefa de fim do dia. */
export const ADD_TASK_ACTION = 'add_task';

export const MORNING_TITLE = 'Planeje seu dia';
export const MORNING_BODY = 'Quais tarefas você promete hoje?';

type NotificationKind = 'task-reminder' | 'morning';

// ---------- Inicialização ----------

let initPromise: Promise<void> | null = null;

/**
 * Configura tudo uma vez por processo: handler de primeiro plano, canais,
 * categoria, permissão, ouvinte de toques e agendamentos. Chamar de novo
 * devolve a mesma promessa.
 */
export function initNotificationsOnce(): Promise<void> {
  if (!initPromise) {
    initPromise = doInit().catch((e) => {
      console.warn('[notificacoes] falha ao iniciar', e);
    });
  }
  return initPromise;
}

async function doInit(): Promise<void> {
  if (Platform.OS === 'web') return;

  // Com o app aberto, mostra a notificação do mesmo jeito.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  // No Android 13+, o pedido de permissão só aparece depois de existir um canal.
  await setupChannels();
  await setupMorningCategory();
  await ensurePermission();

  Notifications.addNotificationResponseReceivedListener((response) => {
    void handleResponse(response);
  });
  // App aberto pelo toque numa notificação (estava fechado).
  const last = await Notifications.getLastNotificationResponseAsync();
  if (last) {
    await handleResponse(last);
    await Notifications.clearLastNotificationResponseAsync();
  }

  subscribeTasksChanged(() => rescheduleTaskReminders());

  await applySchedules();
}

async function setupChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_TASKS, {
    name: 'Lembretes de tarefas',
    description:
      'Avisos 1 hora e 15 minutos antes de uma tarefa vencer, e às 21h nas de fim do dia.',
    importance: AndroidImportance.HIGH,
  });
  await Notifications.setNotificationChannelAsync(CHANNEL_MORNING, {
    name: 'Planejamento do dia',
    description: 'Lembrete de manhã pra prometer as tarefas do dia.',
    importance: AndroidImportance.DEFAULT,
  });
  await Notifications.setNotificationChannelAsync(CHANNEL_URGENT, {
    name: 'Lembrete urgente (P1)',
    description: 'Aviso alto, 5 minutos antes de uma tarefa P1 vencer.',
    importance: AndroidImportance.MAX,
    bypassDnd: true,
    enableVibrate: true,
    vibrationPattern: [0, 500, 250, 500],
  });
}

async function setupMorningCategory(): Promise<void> {
  await Notifications.setNotificationCategoryAsync(MORNING_CATEGORY, [
    {
      identifier: ADD_TASK_ACTION,
      buttonTitle: 'Prometer tarefa',
      textInput: { placeholder: 'O que você promete hoje?', submitButtonTitle: 'Criar' },
      // Abre o app ao responder: sem o expo-task-manager não há como rodar JS com
      // o app fechado, e o texto se perderia. Ver relatório da fase 2.
      options: { opensAppToForeground: true },
    },
  ]);
}

// ---------- Permissão ----------

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export async function getNotificationPermission(): Promise<PermissionState> {
  const { status } = await Notifications.getPermissionsAsync();
  return status as PermissionState;
}

/** Pede a permissão se ainda dá pra pedir. Devolve o estado final. */
export async function ensurePermission(): Promise<PermissionState> {
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted' || !current.canAskAgain) {
    return current.status as PermissionState;
  }
  const asked = await Notifications.requestPermissionsAsync();
  return asked.status as PermissionState;
}

// ---------- Agendamento ----------

/** Fila: um reagendamento por vez, pra dois avisos de mudança não se atropelarem. */
let queue: Promise<void> = Promise.resolve();

function enqueue(job: () => Promise<void>): Promise<void> {
  const next = queue.then(job).catch((e) => {
    console.warn('[notificacoes] falha ao agendar', e);
  });
  queue = next;
  return next;
}

/** Agenda a notificação de manhã e os avisos de tarefa conforme as preferências. */
export function applySchedules(): Promise<void> {
  return enqueue(async () => {
    const settings = await loadNotificationSettings();
    await scheduleMorning(settings);
    await replaceTaskReminders(settings);
    await scheduleMorningSecond(settings);
  });
}

/** Cancela os avisos de tarefa e agenda de novo (a notificação de manhã fica). */
export function rescheduleTaskReminders(): Promise<void> {
  return enqueue(async () => {
    const settings = await loadNotificationSettings();
    await replaceTaskReminders(settings);
    // Criar tarefa hoje tira o segundo aviso de hoje (e deixa o de amanhã).
    await scheduleMorningSecond(settings);
  });
}

async function scheduleMorning(settings: NotificationSettings): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(MORNING_IDENTIFIER);
  if (!settings.morningEnabled) return;
  await Notifications.scheduleNotificationAsync({
    identifier: MORNING_IDENTIFIER,
    content: {
      title: MORNING_TITLE,
      body: MORNING_BODY,
      categoryIdentifier: MORNING_CATEGORY,
      data: { kind: 'morning' satisfies NotificationKind, url: '/manha' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: settings.morningHour,
      minute: settings.morningMinute,
      channelId: CHANNEL_MORNING,
    },
  });
}

/**
 * Segundo aviso das 10h: um disparo único (DATE), recalculado a cada mudança de
 * tarefa e ao abrir o app. Se já existe tarefa criada no dia, vai pro dia
 * seguinte. Não planejar não vira dívida: é só lembrete.
 */
async function scheduleMorningSecond(settings: NotificationSettings): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(MORNING_SECOND_IDENTIFIER);
  if (!settings.morningEnabled || !settings.morningSecondEnabled) return;
  const current = now();
  const fireAt = planMorningSecond(
    await listOpenTasks(),
    current,
    settings.morningHour,
    settings.morningMinute,
    utcOffset(current),
  );
  if (fireAt === null) return;
  await Notifications.scheduleNotificationAsync({
    identifier: MORNING_SECOND_IDENTIFIER,
    content: {
      title: MORNING_SECOND_TITLE,
      body: MORNING_SECOND_BODY,
      categoryIdentifier: MORNING_CATEGORY,
      data: { kind: 'morning' satisfies NotificationKind, url: '/manha' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fireAt,
      channelId: CHANNEL_MORNING,
    },
  });
}

async function replaceTaskReminders(settings: NotificationSettings): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => isTaskReminderIdentifier(n.identifier))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  // Alarmes P1 também são refeitos do zero a cada reagendamento.
  const alarmPort = getP1AlarmPort();
  cancelAlarms(alarmPort);
  const tasks = await listOpenTasks();
  const plan = planTaskReminders(tasks, now(), {
    utcOffset: utcOffset(),
    endOfDayEnabled: settings.endOfDayReminderEnabled,
    urgentP1Enabled: settings.urgentP1Enabled,
    autoEnabled: settings.taskRemindersEnabled,
  });
  const titles = new Map(tasks.map((t) => [t.id, t.title]));
  const { notifications } = deliverReminders(plan, alarmPort, (id) => titles.get(id) ?? 'Tarefa');
  for (const r of notifications) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.identifier,
      content: {
        title: r.title,
        body: r.body,
        data: {
          kind: 'task-reminder' satisfies NotificationKind,
          taskId: r.taskId,
          url: `/tarefa/${r.taskId}`,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.fireAt,
        channelId: r.channel === 'urgent' ? CHANNEL_URGENT : CHANNEL_TASKS,
      },
    });
  }
}

// ---------- Preferências (usado pela tela Ajustes) ----------

export { loadNotificationSettings };

/** Grava as preferências e reagenda tudo. */
export async function updateNotificationSettings(
  patch: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  const next = await saveNotificationSettings(patch);
  await applySchedules();
  return next;
}

// ---------- Toques e respostas ----------

/** Respostas já tratadas (a mesma pode chegar pelo ouvinte e pela "última resposta"). */
const handled = new Set<string>();

function responseKey(r: Notifications.NotificationResponse): string {
  return `${r.notification.request.identifier}|${r.notification.date}|${r.actionIdentifier}`;
}

export async function handleResponse(response: Notifications.NotificationResponse): Promise<void> {
  const key = responseKey(response);
  if (handled.has(key)) return;
  handled.add(key);

  const { request } = response.notification;

  if (response.actionIdentifier === ADD_TASK_ACTION) {
    await Notifications.dismissNotificationAsync(request.identifier).catch(() => {});
    const title = response.userText?.trim() ?? '';
    if (!title) {
      router.push('/manha');
      return;
    }
    const result = await createTask({ title, kind: 'end_of_day' });
    if (result.ok) {
      // A aba Hoje (index do grupo de abas).
      router.navigate('/');
    } else {
      Alert.alert('Não deu pra criar a tarefa', result.error);
    }
    return;
  }

  if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  const url = request.content.data?.url;
  if (typeof url === 'string' && url.startsWith('/')) {
    // Rotas montadas a partir do `data` que nós mesmos agendamos.
    router.push(url as Parameters<typeof router.push>[0]);
  }
}
