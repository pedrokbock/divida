import type { Contract } from '@/core/rules-engine';

import { describePlannedChange, describeTargets, formatDay, formatDayTime } from './format';

// Datas montadas no fuso local, como a tela mostra.
const at = (d: number, m: number, h = 0, min = 0) => new Date(2027, m - 1, d, h, min).getTime();

const contract = (patch: Partial<Contract>): Contract => ({
  id: 'c',
  apps: ['tiktok'],
  content: [],
  effectiveAt: 0,
  lockedUntil: 0,
  createdAt: 0,
  ...patch,
});

describe('format', () => {
  it('formata dia e dia com hora', () => {
    expect(formatDay(at(7, 1))).toBe('07/01');
    expect(formatDayTime(at(7, 1, 9, 5))).toBe('07/01 às 09:05');
  });

  it('descreve os alvos', () => {
    expect(describeTargets({ apps: ['kwai'], content: ['instagram_reels'] })).toBe(
      'Kwai (app inteiro), Reels do Instagram',
    );
    expect(describeTargets({ apps: [], content: [] })).toBe('nenhum alvo');
  });

  it('endurecer: vale agora e renova a trava', () => {
    const now = at(1, 1, 12);
    const planned = contract({ effectiveAt: now, lockedUntil: at(22, 1, 12) });
    expect(describePlannedChange(planned, now, { hasActive: true, scheduled: null })).toBe(
      'Endurecer vale agora e renova a trava até 22/01.',
    );
  });

  it('assinar: vale agora e fica travado', () => {
    const now = at(1, 1, 12);
    const planned = contract({ effectiveAt: now, lockedUntil: at(22, 1, 12) });
    expect(describePlannedChange(planned, now, { hasActive: false, scheduled: null })).toContain(
      'fica travado até 22/01',
    );
  });

  it('afrouxar: só vale no futuro e avisa que substitui o agendado', () => {
    const now = at(1, 1, 12);
    const planned = contract({ effectiveAt: at(3, 1, 18, 30), lockedUntil: at(24, 1) });
    const scheduled = contract({ effectiveAt: at(2, 1, 10) });
    expect(describePlannedChange(planned, now, { hasActive: true, scheduled })).toBe(
      'Afrouxar só vale em 03/01 às 18:30. O afrouxamento agendado para 02/01 às 10:00 será substituído.',
    );
  });
});
