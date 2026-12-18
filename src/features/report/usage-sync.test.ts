import { guardNative } from '@/features/guard/native';

import { REPORT_PACKAGES } from './apps';
import { readUsageRows, writeUsageRows } from './repository';
import { syncUsageDaily } from './usage-sync';

jest.mock('@/features/guard/native', () => ({ guardNative: { getUsageSummary: jest.fn() } }));
jest.mock('./repository', () => ({ readUsageRows: jest.fn(), writeUsageRows: jest.fn() }));
jest.mock('@/lib/clock', () => ({ now: () => 0, utcOffset: () => -180 }));

const summary = jest.mocked(guardNative.getUsageSummary);
const read = jest.mocked(readUsageRows);
const write = jest.mocked(writeUsageRows);

const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 17, 15) + 180 * MIN; // 17/12/2026 15h em Brasília

beforeEach(() => {
  jest.clearAllMocks();
  read.mockResolvedValue([]);
  write.mockResolvedValue();
});

it('pede um dia por vez ao Android e grava o que mudou', async () => {
  summary.mockImplementation((from) =>
    from === Date.UTC(2026, 11, 17) + 180 * MIN
      ? [{ package: REPORT_PACKAGES[0], foregroundMs: 600_000, opens: 2 }]
      : [],
  );
  read.mockResolvedValue([
    { day: '2026-12-17', package: REPORT_PACKAGES[0], foregroundMs: 100, opens: 1 },
  ]);
  await syncUsageDaily(NOW);
  expect(summary).toHaveBeenCalledTimes(7);
  expect(summary).toHaveBeenLastCalledWith(Date.UTC(2026, 11, 17) + 180 * MIN, NOW, [
    ...REPORT_PACKAGES,
  ]);
  expect(read).toHaveBeenCalledWith([
    '2026-12-11',
    '2026-12-12',
    '2026-12-13',
    '2026-12-14',
    '2026-12-15',
    '2026-12-16',
    '2026-12-17',
  ]);
  expect(write).toHaveBeenCalledWith([
    { day: '2026-12-17', package: REPORT_PACKAGES[0], foregroundMs: 600_000, opens: 2 },
  ]);
});

it('sem permissão (lista vazia) não lê nem grava nada', async () => {
  summary.mockReturnValue([]);
  await syncUsageDaily(NOW);
  expect(read).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

it('falha no banco não rejeita', async () => {
  summary.mockReturnValue([{ package: REPORT_PACKAGES[1], foregroundMs: 1, opens: 1 }]);
  read.mockRejectedValueOnce(new Error('falhou'));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await expect(syncUsageDaily(NOW)).resolves.toBeUndefined();
});
