import { chooseDelivery, deliverReminders, readStatus, type P1AlarmPort } from './p1-alarm';
import type { PlannedReminder } from './schedule';

const reminder = (channel: 'tasks' | 'urgent', id = 'r1'): PlannedReminder => ({
  identifier: id,
  taskId: 't1',
  fireAt: 1000,
  title: 'x',
  body: 'y',
  channel,
});

function fakePort(
  status = { fullScreenIntent: true, exactAlarm: true },
  schedule: P1AlarmPort['schedule'] = jest.fn(),
): P1AlarmPort {
  return { getStatus: () => status, schedule, cancelAll: jest.fn() };
}

describe('chooseDelivery', () => {
  it('só o canal urgente vira alarme, e só com tela cheia liberada', () => {
    const ok = { fullScreenIntent: true, exactAlarm: false };
    expect(chooseDelivery(reminder('urgent'), ok)).toBe('alarm');
    expect(chooseDelivery(reminder('tasks'), ok)).toBe('notification');
    expect(chooseDelivery(reminder('urgent'), { ...ok, fullScreenIntent: false })).toBe(
      'notification',
    );
    expect(chooseDelivery(reminder('urgent'), null)).toBe('notification');
  });
});

describe('readStatus', () => {
  it('sem módulo ou com falha nativa devolve null', () => {
    expect(readStatus(null)).toBeNull();
    const port = fakePort();
    port.getStatus = () => {
      throw new Error('nativo');
    };
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(readStatus(port)).toBeNull();
  });
});

describe('deliverReminders', () => {
  const titleOf = () => 'Entregar relatório';

  it('agenda a P1 como alarme e deixa as outras como notificação', () => {
    const schedule = jest.fn();
    const plan = [reminder('tasks', 'a'), reminder('urgent', 'b')];
    const out = deliverReminders(plan, fakePort(undefined, schedule), titleOf);
    expect(out.alarms.map((r) => r.identifier)).toEqual(['b']);
    expect(out.notifications.map((r) => r.identifier)).toEqual(['a']);
    expect(schedule).toHaveBeenCalledWith('b', 't1', 'Entregar relatório', 1000);
  });

  it('sem permissão de tela cheia, tudo cai na notificação', () => {
    const schedule = jest.fn();
    const port = fakePort({ fullScreenIntent: false, exactAlarm: true }, schedule);
    const out = deliverReminders([reminder('urgent')], port, titleOf);
    expect(out.alarms).toEqual([]);
    expect(out.notifications).toHaveLength(1);
    expect(schedule).not.toHaveBeenCalled();
  });

  it('sem módulo nativo, tudo cai na notificação', () => {
    const out = deliverReminders([reminder('urgent')], null, titleOf);
    expect(out.alarms).toEqual([]);
    expect(out.notifications).toHaveLength(1);
  });

  it('se o módulo falhar ao agendar, o aviso volta como notificação', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const port = fakePort(undefined, () => {
      throw new Error('recusou');
    });
    const out = deliverReminders([reminder('urgent')], port, titleOf);
    expect(out.alarms).toEqual([]);
    expect(out.notifications.map((r) => r.identifier)).toEqual(['r1']);
  });
});

describe('lembrete próprio de P1', () => {
  it('usa o canal urgente mas nunca vira alarme em tela cheia', () => {
    const status = { fullScreenIntent: true, exactAlarm: true };
    expect(chooseDelivery({ channel: 'urgent', own: true }, status)).toBe('notification');
    expect(chooseDelivery({ channel: 'urgent' }, status)).toBe('alarm');
  });
});
