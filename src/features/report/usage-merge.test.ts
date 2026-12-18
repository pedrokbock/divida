import type { ReportUsageRow } from './aggregate';
import { mergeUsageRows, usageSyncWindows } from './usage-merge';
import { formatCountDiff, formatDuration, formatDurationDiff } from './format';

const BRT = -180;
const MIN = 60_000;
const brt = (y: number, mo: number, d: number, h = 0, mi = 0) =>
  Date.UTC(y, mo - 1, d, h, mi) + 180 * MIN;

const row = (day: string, pkg: string, foregroundMs: number, opens: number): ReportUsageRow => ({
  day,
  package: pkg,
  foregroundMs,
  opens,
});

describe('usageSyncWindows', () => {
  it('últimos 7 dias locais, hoje terminando agora', () => {
    const now = brt(2026, 12, 17, 15);
    const w = usageSyncWindows(now, BRT);
    expect(w.map((d) => d.day)).toEqual([
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
    ]);
    expect(w[0]).toEqual({ day: '2026-12-11', from: brt(2026, 12, 11), to: brt(2026, 12, 12) });
    expect(w[6]).toEqual({ day: '2026-12-17', from: brt(2026, 12, 17), to: now });
  });

  it('logo depois da meia-noite: hoje é um trecho curto', () => {
    const now = brt(2026, 12, 17, 0, 1);
    const w = usageSyncWindows(now, BRT, 2);
    expect(w).toEqual([
      { day: '2026-12-16', from: brt(2026, 12, 16), to: brt(2026, 12, 17) },
      { day: '2026-12-17', from: brt(2026, 12, 17), to: now },
    ]);
  });
});

describe('mergeUsageRows', () => {
  it('linha nova entra', () => {
    expect(mergeUsageRows([], [row('2026-12-17', 'a', 10, 1)])).toEqual([
      row('2026-12-17', 'a', 10, 1),
    ]);
  });

  it('valor maior substitui (dia de hoje crescendo)', () => {
    expect(mergeUsageRows([row('d', 'a', 10, 1)], [row('d', 'a', 50, 2)])).toEqual([
      row('d', 'a', 50, 2),
    ]);
  });

  it('valor menor (Android já descartou eventos) mantém o do banco e não grava', () => {
    expect(mergeUsageRows([row('d', 'a', 50, 3)], [row('d', 'a', 0, 0)])).toEqual([]);
  });

  it('campos independentes: fica com o maior de cada um', () => {
    expect(mergeUsageRows([row('d', 'a', 50, 1)], [row('d', 'a', 10, 4)])).toEqual([
      row('d', 'a', 50, 4),
    ]);
  });

  it('igual não grava; outros dias e pacotes não se misturam', () => {
    const existing = [row('d1', 'a', 10, 1), row('d1', 'b', 5, 1)];
    const fresh = [row('d1', 'a', 10, 1), row('d2', 'a', 7, 1), row('d1', 'b', 6, 1)];
    expect(mergeUsageRows(existing, fresh)).toEqual([row('d2', 'a', 7, 1), row('d1', 'b', 6, 1)]);
  });

  it('repetido na mesma leva junta pelo maior', () => {
    expect(mergeUsageRows([], [row('d', 'a', 10, 5), row('d', 'a', 20, 1)])).toEqual([
      row('d', 'a', 20, 5),
    ]);
  });
});

describe('formatos', () => {
  it('formatDuration', () => {
    expect(formatDuration(0)).toBe('0 min');
    expect(formatDuration(-5)).toBe('0 min');
    expect(formatDuration(30_000)).toBe('menos de 1 min');
    expect(formatDuration(45 * MIN)).toBe('45 min');
    expect(formatDuration(120 * MIN)).toBe('2 h');
    expect(formatDuration(135 * MIN)).toBe('2 h 15 min');
    expect(formatDuration((24 * 3 + 4) * 60 * MIN)).toBe('3 d 4 h');
    expect(formatDuration(48 * 60 * MIN)).toBe('2 d');
  });

  it('diferenças', () => {
    expect(formatCountDiff(3)).toBe('+3');
    expect(formatCountDiff(-2)).toBe('−2');
    expect(formatCountDiff(0)).toBe('igual');
    expect(formatDurationDiff(15 * MIN)).toBe('+15 min');
    expect(formatDurationDiff(-65 * MIN)).toBe('−1 h 5 min');
    expect(formatDurationDiff(20_000)).toBe('igual');
  });
});
