import {
  legacyRules,
  type Contract,
  type AppTarget,
  type ContentTarget,
  type ContractChange as LegacyChange,
} from '@/core/rules-engine';

import {
  describePlannedChange,
  describeRule,
  describeRules,
  formatDay,
  formatDayTime,
  scopeLabel,
} from './format';

type LegacyTargets = { apps?: AppTarget[]; content?: ContentTarget[] };
/** Pedido de mudança no formato antigo, convertido em regras "com dívida". */
const chg = (apps: AppTarget[], content: ContentTarget[]): LegacyChange => ({
  rules: legacyRules(apps, content),
});

// Datas montadas no fuso local, como a tela mostra.
const at = (d: number, m: number, h = 0, min = 0) => new Date(2027, m - 1, d, h, min).getTime();

const contract = (patch: Partial<Contract> & LegacyTargets): Contract => {
  const { apps = ['tiktok'] as AppTarget[], content = [] as ContentTarget[], ...rest } = patch;
  return {
    id: 'c',
    rules: legacyRules(apps, content),
    effectiveAt: 0,
    lockedUntil: 0,
    createdAt: 0,
    ...rest,
  };
};

describe('format', () => {
  it('formata dia e dia com hora', () => {
    expect(formatDay(at(7, 1))).toBe('07/01');
    expect(formatDayTime(at(7, 1, 9, 5))).toBe('07/01 às 09:05');
  });

  it('descreve as regras, uma por linha e por nome', () => {
    expect(describeRules(chg(['kwai'], ['instagram_reels']))).toBe(
      'Instagram: só Reels, com dívida\nKwai: app inteiro, com dívida',
    );
    expect(describeRules(chg([], []))).toBe('Nenhum app');
  });

  it('nomeia o vídeo curto de cada app', () => {
    expect(scopeLabel({ packageName: 'com.google.android.youtube', scope: 'short_video' })).toBe(
      'só Shorts',
    );
    expect(
      describeRule({
        packageName: 'com.whatsapp',
        label: 'WhatsApp',
        scope: 'app',
        when: 'always',
      }),
    ).toBe('WhatsApp: app inteiro, sempre');
  });

  it('endurecer: vale agora e renova a trava', () => {
    const now = at(1, 1, 12);
    const planned = contract({ effectiveAt: now, lockedUntil: at(22, 1, 12) });
    expect(describePlannedChange(planned, now, { hasActive: true, scheduled: null })).toBe(
      'A mudança só endurece, então vale agora e renova a trava até 22/01.',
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
      'A mudança afrouxa o contrato, então só vale em 03/01 às 18:30. Até lá, continua o que está valendo. O afrouxamento agendado para 02/01 às 10:00 será substituído.',
    );
  });
});
