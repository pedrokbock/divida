import type { NotificationResponse } from 'expo-notifications';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { createTask, listOpenTasks } from '@/features/tasks';
import { now } from '@/lib/clock';

import { MORNING_IDENTIFIER } from './schedule';
import {
  ADD_TASK_ACTION,
  applySchedules,
  CHANNEL_MORNING,
  CHANNEL_TASKS,
  handleResponse,
  MORNING_CATEGORY,
  rescheduleTaskReminders,
} from './service';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  loadNotificationSettings,
  type NotificationSettings,
} from './settings';

// jest.mock sobe pro topo do arquivo na hora de rodar (babel-jest).
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5, HIGH: 6 },
  SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date' },
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  scheduleNotificationAsync: jest.fn(async (r: { identifier: string }) => r.identifier),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  dismissNotificationAsync: jest.fn(async () => {}),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@/data/db', () => ({ db: {} }));
jest.mock('@/lib/clock', () => ({ now: jest.fn() }));
jest.mock('@/features/tasks', () => ({
  createTask: jest.fn(),
  listOpenTasks: jest.fn(async () => []),
  subscribeTasksChanged: jest.fn(),
}));
jest.mock('./settings', () => ({
  ...jest.requireActual('./settings'),
  loadNotificationSettings: jest.fn(),
  saveNotificationSettings: jest.fn(),
}));

const N = jest.mocked(Notifications);
const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 17, 13, 0);

function settingsWith(patch: Partial<NotificationSettings> = {}) {
  jest.mocked(loadNotificationSettings).mockResolvedValue({
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...patch,
  });
}

function scheduledIds(): string[] {
  return N.scheduleNotificationAsync.mock.calls.map((c) => c[0].identifier as string);
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(now).mockReturnValue(NOW);
  settingsWith();
});

describe('applySchedules', () => {
  it('agenda a notificação de manhã diária no horário salvo, com a categoria de resposta', async () => {
    settingsWith({ morningHour: 7, morningMinute: 45 });
    await applySchedules();
    const morning = N.scheduleNotificationAsync.mock.calls.find(
      (c) => c[0].identifier === MORNING_IDENTIFIER,
    )?.[0];
    expect(morning?.trigger).toEqual({
      type: 'daily',
      hour: 7,
      minute: 45,
      channelId: CHANNEL_MORNING,
    });
    expect(morning?.content.categoryIdentifier).toBe(MORNING_CATEGORY);
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith(MORNING_IDENTIFIER);
  });

  it('com a de manhã desligada, só cancela', async () => {
    settingsWith({ morningEnabled: false });
    await applySchedules();
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith(MORNING_IDENTIFIER);
    expect(scheduledIds()).not.toContain(MORNING_IDENTIFIER);
  });
});

describe('rescheduleTaskReminders', () => {
  it('cancela só os avisos de tarefa antigos e agenda os novos com link pra tarefa', async () => {
    N.getAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: 'task-reminder:velha:60' },
      { identifier: MORNING_IDENTIFIER },
    ] as never);
    jest.mocked(listOpenTasks).mockResolvedValue([
      {
        id: 'a',
        title: 'Pagar a conta',
        kind: 'timed',
        dueAt: NOW + 2 * HOUR,
        status: 'open',
        doneAt: null,
        archivedAt: null,
        archiveReason: null,
        reschedules: 0,
        createdAt: NOW - HOUR,
      },
    ]);

    await rescheduleTaskReminders();

    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith('task-reminder:velha:60');
    expect(N.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(MORNING_IDENTIFIER);
    expect(scheduledIds()).toEqual(['task-reminder:a:60', 'task-reminder:a:15']);
    const first = N.scheduleNotificationAsync.mock.calls[0][0];
    expect(first.trigger).toEqual({ type: 'date', date: NOW + HOUR, channelId: CHANNEL_TASKS });
    expect(first.content.data).toMatchObject({ url: '/tarefa/a', taskId: 'a' });
  });

  it('com os avisos desligados, cancela e não agenda nada', async () => {
    settingsWith({ taskRemindersEnabled: false });
    N.getAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: 'task-reminder:x:15' },
    ] as never);
    await rescheduleTaskReminders();
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith('task-reminder:x:15');
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(listOpenTasks).not.toHaveBeenCalled();
  });
});

describe('handleResponse', () => {
  let seq = 0;
  function response(
    actionIdentifier: string,
    data: Record<string, unknown>,
    userText?: string,
  ): NotificationResponse {
    seq += 1;
    return {
      actionIdentifier,
      userText,
      notification: {
        date: seq,
        request: { identifier: `id-${seq}`, content: { data }, trigger: null },
      },
    } as unknown as NotificationResponse;
  }

  it('toque num aviso de tarefa abre a tarefa', async () => {
    await handleResponse(response(N.DEFAULT_ACTION_IDENTIFIER, { url: '/tarefa/a' }));
    expect(router.push).toHaveBeenCalledWith('/tarefa/a');
  });

  it('a mesma resposta duas vezes só navega uma', async () => {
    const r = response(N.DEFAULT_ACTION_IDENTIFIER, { url: '/tarefa/b' });
    await handleResponse(r);
    await handleResponse(r);
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('resposta em texto cria tarefa de fim do dia', async () => {
    jest.mocked(createTask).mockResolvedValue({ ok: true, value: {} as never });
    await handleResponse(response(ADD_TASK_ACTION, {}, '  Ligar pro banco  '));
    expect(createTask).toHaveBeenCalledWith({ title: 'Ligar pro banco', kind: 'end_of_day' });
    expect(N.dismissNotificationAsync).toHaveBeenCalled();
  });

  it('resposta vazia abre a tela de nova tarefa', async () => {
    await handleResponse(response(ADD_TASK_ACTION, {}, '   '));
    expect(createTask).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith('/tarefa/nova');
  });

  it('se criar falhar, mostra o erro', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.mocked(createTask).mockResolvedValue({ ok: false, error: 'Título vazio.' });
    await handleResponse(response(ADD_TASK_ACTION, {}, 'algo'));
    expect(alert).toHaveBeenCalledWith('Não deu pra criar a tarefa', 'Título vazio.');
  });
});
