import type { OffInterval } from '@/core/rules-engine';

import {
  absenceTaskTitle,
  describeHeartbeat,
  describeInterval,
  formatPeriod,
  heartbeatState,
  offCauseLabel,
} from './health-view';

const local = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const NOW = local(17, 15);

const interval: OffInterval = {
  key: 'k',
  cause: 'permission_usageAccess',
  since: local(17, 9),
  from: local(17, 9),
  end: local(17, 12, 30),
  durationMs: 3.5 * 60 * 60 * 1000,
  screenOnMs: null,
  open: false,
  clockChanged: false,
};

it('formata o período no mesmo dia e entre dias', () => {
  expect(formatPeriod(local(17, 9), local(17, 12, 30))).toBe('17/12, de 09:00 a 12:30');
  expect(formatPeriod(local(17, 23, 10), local(18, 1, 40))).toBe('17/12 23:10 a 18/12 01:40');
  expect(absenceTaskTitle(local(17, 9), local(17, 12, 30))).toBe(
    'Explicar ausência do bloqueio (17/12, de 09:00 a 12:30)',
  );
});

it('traduz a causa e deixa a desconhecida crua', () => {
  expect(offCauseLabel('service_dead')).toBe('Serviço de bloqueio parado');
  expect(offCauseLabel('nova')).toBe('nova');
});

it('estado e texto do batimento', () => {
  expect(heartbeatState(null, NOW)).toBe('none');
  expect(heartbeatState(NOW - 60 * 1000, NOW)).toBe('fresh');
  expect(heartbeatState(NOW - 10 * 60 * 1000, NOW)).toBe('stale');
  expect(describeHeartbeat(NOW - 5 * 60 * 1000, NOW)).toBe(
    'Último batimento há 5 min (hoje 14:55:00).',
  );
});

it('descreve o intervalo conforme o veredito', () => {
  expect(describeInterval(interval, { status: 'charge', chargeableMs: 1 }, true)).toMatchObject({
    title: 'Acesso ao uso desligado',
    period: '17/12, de 09:00 a 12:30',
    detail: '3 h 30 min desligado · virou dívida',
    tone: 'danger',
  });
  expect(
    describeInterval(
      { ...interval, screenOnMs: 20 * 60 * 1000, clockChanged: true },
      { status: 'below', chargeableMs: 20 * 60 * 1000 },
      false,
    ).detail,
  ).toBe(
    '3 h 30 min desligado · tela ligada 20 min · hora alterada no meio · abaixo do limite (20 min contados)',
  );
  expect(describeInterval(interval, { status: 'no_contract' }, false).tone).toBe('info');
  expect(describeInterval({ ...interval, open: true }, { status: 'wait' }, false).period).toBe(
    'desde 17/12 09:00 (ainda desligado)',
  );
});
