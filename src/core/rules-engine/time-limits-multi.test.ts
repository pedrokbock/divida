// Limite com vários alvos (ADR 0019) e leitura do formato antigo.
import {
  compileTimeLimits,
  compileTimeline,
  formatRemaining,
  limitPackages,
  loosensTimeLimits,
  normalizeTimeLimits,
  sameTimeLimits,
  timeLimitLabel,
  upgradeTimeLimit,
  usedFraction,
  type CategoryApp,
  type Contract,
  type LegacyTimeLimitRule,
  type TimeLimitRule,
} from './index';

const MIN = 60 * 1000;
const now = Date.UTC(2026, 11, 20, 13, 0);
const INSTA = 'com.instagram.android';
const TIKTOK = 'com.zhiliaoapp.musically';
const GAME = 'com.exemplo.jogo';

const instaTarget = (scope: 'app' | 'short_video' = 'short_video') =>
  ({ packageName: INSTA, label: 'Instagram', scope }) as const;
const tiktokTarget = { packageName: TIKTOK, label: 'TikTok', scope: 'app' } as const;

const combo = (minutes = 30): TimeLimitRule => ({
  id: 'lim:abc',
  targets: [instaTarget(), tiktokTarget],
  dailyMs: minutes * MIN,
});

const apps: CategoryApp[] = [
  { packageName: GAME, label: 'Jogo', category: 'game' },
  { packageName: 'com.whatsapp', label: 'WhatsApp', category: 'game' },
  { packageName: 'com.exemplo.mapas', label: 'Mapas', category: 'game', exempt: true },
  { packageName: INSTA, label: 'Instagram', category: 'social' },
  { packageName: TIKTOK, label: 'TikTok', category: 'video' },
];

describe('compatibilidade com o formato antigo (um alvo por limite)', () => {
  const legacyApp: LegacyTimeLimitRule = {
    target: { packageName: INSTA, label: 'Instagram', scope: 'short_video' },
    dailyMs: 10 * MIN,
  };
  const legacyCat: LegacyTimeLimitRule = { target: { category: 'game' }, dailyMs: 60 * MIN };

  it('vira limite de um alvo só, com a mesma chave que já estava no snapshot', () => {
    expect(upgradeTimeLimit(legacyApp)).toEqual({
      id: 'app:com.instagram.android',
      targets: [legacyApp.target],
      dailyMs: 10 * MIN,
    });
    expect(upgradeTimeLimit(legacyCat).id).toBe('cat:game');
  });

  it('normalizeTimeLimits aceita o formato antigo e o novo na mesma lista', () => {
    const r = normalizeTimeLimits([legacyCat, combo()]);
    expect(r.ok && r.value.map((l) => l.id)).toEqual(['cat:game', 'lim:abc']);
  });

  it('o snapshot de um limite antigo é igual ao de antes', () => {
    const [limit] = compileTimeLimits([upgradeTimeLimit(legacyApp)], apps);
    expect(limit).toEqual({
      id: 'app:com.instagram.android',
      label: 'Instagram',
      dailyMs: 10 * MIN,
      apps: [{ packageName: INSTA, content: 'instagram_reels' }],
    });
  });

  it('contrato com limite antigo (sem targets) ainda gera timeline depois de normalizar', () => {
    const normalized = normalizeTimeLimits([legacyApp]);
    expect(normalized.ok).toBe(true);
    if (!normalized.ok) return;
    const contract: Contract = {
      id: 'c',
      rules: [],
      timeLimits: normalized.value,
      effectiveAt: now,
      lockedUntil: now + 1,
      createdAt: now,
    };
    const t = compileTimeline([], [contract], now, 1, [], [], apps);
    expect(t.entries[0].timeLimits?.[0].id).toBe('app:com.instagram.android');
  });
});

describe('vários alvos num limite', () => {
  it('soma apps e escopos diferentes numa lista só', () => {
    const [limit] = compileTimeLimits([combo()], apps);
    expect(limit.id).toBe('lim:abc');
    expect(limit.label).toBe('Instagram, TikTok');
    expect(limit.apps).toEqual([
      { packageName: INSTA, content: 'instagram_reels' },
      { packageName: TIKTOK },
    ]);
  });

  it('app escolhido junto com a categoria dele entra uma vez, e app inteiro vence', () => {
    const rule: TimeLimitRule = {
      id: 'lim:x',
      targets: [{ category: 'social' }, instaTarget('app')],
      dailyMs: 20 * MIN,
    };
    const [limit] = compileTimeLimits([rule], apps);
    expect(limit.apps).toEqual([{ packageName: INSTA }]);
    // E na ordem inversa dá o mesmo resultado.
    const reversed = { ...rule, targets: [...rule.targets].reverse() };
    expect(compileTimeLimits([reversed], apps)[0].apps).toEqual([{ packageName: INSTA }]);
  });

  it('nome da pessoa vence o nome derivado; mais de dois alvos resume', () => {
    expect(timeLimitLabel({ ...combo(), name: ' Vídeos curtos ' })).toBe('Vídeos curtos');
    const three: TimeLimitRule = {
      id: 'lim:3',
      targets: [instaTarget(), tiktokTarget, { category: 'game' }],
      dailyMs: MIN,
    };
    expect(timeLimitLabel(three)).toBe('Instagram, TikTok e mais 1');
  });

  it('recusa limite sem alvo, alvo repetido e id repetido', () => {
    expect(normalizeTimeLimits([{ ...combo(), targets: [] }]).ok).toBe(false);
    expect(normalizeTimeLimits([{ ...combo(), targets: [tiktokTarget, tiktokTarget] }]).ok).toBe(
      false,
    );
    expect(normalizeTimeLimits([combo(), combo(10)]).ok).toBe(false);
  });

  it('o nome não conta na comparação nem na rigidez', () => {
    expect(sameTimeLimits([combo()], [{ ...combo(), name: 'Outro' }])).toBe(true);
    expect(loosensTimeLimits([combo()], [{ ...combo(), name: 'Outro' }])).toBe(false);
  });

  it('tirar um alvo, aumentar o tempo ou tirar o limite afrouxam', () => {
    expect(loosensTimeLimits([combo()], [{ ...combo(), targets: [tiktokTarget] }])).toBe(true);
    expect(loosensTimeLimits([combo(10)], [combo(20)])).toBe(true);
    expect(loosensTimeLimits([combo()], [])).toBe(true);
  });

  it('juntar mais um alvo, diminuir o tempo ou pôr limite novo endurecem', () => {
    const more = { ...combo(), targets: [...combo().targets, { category: 'game' as const }] };
    expect(loosensTimeLimits([combo()], [more])).toBe(false);
    expect(loosensTimeLimits([combo(30)], [combo(10)])).toBe(false);
    expect(loosensTimeLimits([], [combo()])).toBe(false);
  });

  it('trocar o app inteiro de um alvo por só vídeo curto afrouxa', () => {
    const whole: TimeLimitRule = { ...combo(), targets: [instaTarget('app'), tiktokTarget] };
    expect(loosensTimeLimits([whole], [combo()])).toBe(true);
    expect(loosensTimeLimits([combo()], [whole])).toBe(false);
  });

  it('limitPackages devolve os pacotes que somam o uso', () => {
    expect(limitPackages(combo(), apps)).toEqual([INSTA, TIKTOK]);
  });
});

describe('limite por categoria e os isentos (soma e bloqueio)', () => {
  it('WhatsApp, mapas (por marca) e protegidos nunca entram na categoria', () => {
    const withProtected: CategoryApp[] = [
      ...apps,
      { packageName: 'dev.pedro.divida', label: 'Dívida', category: 'game' },
      { packageName: 'com.nu.production', label: 'Nubank', category: 'game' },
    ];
    const rule: TimeLimitRule = {
      id: 'cat:game',
      targets: [{ category: 'game' }],
      dailyMs: 5 * MIN,
    };
    const [limit] = compileTimeLimits([rule], withProtected);
    expect(limit.apps.map((a) => a.packageName)).toEqual([GAME]);
  });

  it('categoria feita só de isentos some do snapshot (não bloqueia ninguém)', () => {
    const only: CategoryApp[] = [
      { packageName: 'com.whatsapp', label: 'WhatsApp', category: 'social' },
      { packageName: 'com.google.android.apps.maps', label: 'Mapas', category: 'social' },
    ];
    const rule: TimeLimitRule = {
      id: 'cat:social',
      targets: [{ category: 'social' }],
      dailyMs: MIN,
    };
    expect(compileTimeLimits([rule], only)).toEqual([]);
  });

  it('com a timeline inteira, o isento fica fora de todas as entradas', () => {
    const contract: Contract = {
      id: 'c',
      rules: [],
      timeLimits: [{ id: 'cat:game', targets: [{ category: 'game' }], dailyMs: 5 * MIN }],
      effectiveAt: now,
      lockedUntil: now + 1,
      createdAt: now,
    };
    const t = compileTimeline([], [contract], now, 1, [], [], apps);
    const packages = t.entries.flatMap((e) => e.timeLimits ?? []).flatMap((l) => l.apps);
    expect(packages.map((a) => a.packageName)).toEqual([GAME]);
    expect(t.entries[0].blockedPackages).toEqual([]);
  });
});

describe('apoio da tela', () => {
  it('tempo restante e fração usada', () => {
    expect(formatRemaining(30 * MIN, 0)).toBe('30 min restantes');
    expect(formatRemaining(60 * MIN, 19 * MIN)).toBe('41 min restantes');
    expect(formatRemaining(30 * MIN, 30 * MIN)).toBe('Limite atingido');
    expect(formatRemaining(90 * MIN, 30 * MIN + 1)).toBe('1h restantes');
    expect(usedFraction(10 * MIN, 5 * MIN)).toBe(0.5);
    expect(usedFraction(10 * MIN, 99 * MIN)).toBe(1);
    expect(usedFraction(10 * MIN, -5)).toBe(0);
  });
});
