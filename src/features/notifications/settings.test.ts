import { DEFAULT_NOTIFICATION_SETTINGS, parseNotificationSettings } from './settings';

jest.mock('@/data/db', () => ({ db: {} }));

describe('parseNotificationSettings', () => {
  it('sem valor guardado, volta o padrão (8h00, tudo ligado)', () => {
    expect(parseNotificationSettings(null)).toEqual(DEFAULT_NOTIFICATION_SETTINGS);
    expect(DEFAULT_NOTIFICATION_SETTINGS).toEqual({
      morningEnabled: true,
      morningHour: 8,
      morningMinute: 0,
      taskRemindersEnabled: true,
      morningSecondEnabled: true,
      endOfDayReminderEnabled: true,
      urgentP1Enabled: false,
    });
  });

  it('JSON estragado volta o padrão', () => {
    expect(parseNotificationSettings('{nada')).toEqual(DEFAULT_NOTIFICATION_SETTINGS);
    expect(parseNotificationSettings('42')).toEqual(DEFAULT_NOTIFICATION_SETTINGS);
  });

  it('lê os valores válidos', () => {
    const raw = JSON.stringify({
      morningEnabled: false,
      morningHour: 7,
      morningMinute: 30,
      taskRemindersEnabled: false,
      urgentP1Enabled: true,
    });
    expect(parseNotificationSettings(raw)).toEqual({
      ...DEFAULT_NOTIFICATION_SETTINGS,
      morningEnabled: false,
      morningHour: 7,
      morningMinute: 30,
      taskRemindersEnabled: false,
      urgentP1Enabled: true,
    });
  });

  it('campo inválido fica com o padrão e o resto se mantém', () => {
    const raw = JSON.stringify({ morningHour: 25, morningMinute: 15, morningEnabled: 'sim' });
    expect(parseNotificationSettings(raw)).toEqual({
      ...DEFAULT_NOTIFICATION_SETTINGS,
      morningMinute: 15,
    });
  });
});
