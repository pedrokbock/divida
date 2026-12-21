import {
  CONTRACT_LOCK_MS,
  CONTRACT_LOOSEN_WAIT_MS,
  compileTimeLimits,
  compileTimeline,
  formatLimit,
  loosensTimeLimits,
  normalizeTimeLimits,
  planContractChange,
  sameTimeLimits,
  timeLimitKey,
  withTimeLimit,
  type CategoryApp,
  type Contract,
  type TimeLimitRule,
} from './index';

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
const now = Date.UTC(2026, 11, 20, 13, 0);

const INSTA = 'com.instagram.android';
const GAME = 'com.exemplo.jogo';

const insta = (minutes: number, scope: 'app' | 'short_video' = 'short_video'): TimeLimitRule => ({
  id: 'app:com.instagram.android',
  targets: [{ packageName: INSTA, label: 'Instagram', scope }],
  dailyMs: minutes * MIN,
});
const games = (minutes: number): TimeLimitRule => ({
  id: 'cat:game',
  targets: [{ category: 'game' }],
  dailyMs: minutes * MIN,
});

const apps: CategoryApp[] = [
  { packageName: GAME, label: 'Jogo', category: 'game' },
  { packageName: 'com.exemplo.jogo2', label: 'Jogo 2', category: 'game' },
  { packageName: 'com.whatsapp', label: 'WhatsApp', category: 'game' }, // isento
  { packageName: INSTA, label: 'Instagram', category: 'social' },
];

describe('normalizeTimeLimits', () => {
  it('ordena por chave e aceita app e categoria', () => {
    const r = normalizeTimeLimits([games(60), insta(10)]);
    expect(r.ok && r.value.map(timeLimitKey)).toEqual(['app:com.instagram.android', 'cat:game']);
  });

  it('recusa tempo fora de 1 min a 23h59 e tempo quebrado', () => {
    expect(normalizeTimeLimits([insta(0)]).ok).toBe(false);
    expect(normalizeTimeLimits([insta(24 * 60)]).ok).toBe(false);
    expect(normalizeTimeLimits([{ ...insta(10), dailyMs: 90_000.5 }]).ok).toBe(false);
    expect(normalizeTimeLimits([{ ...insta(10), dailyMs: NaN }]).ok).toBe(false);
  });

  it('recusa app protegido, repetido, escopo inválido e categoria desconhecida', () => {
    const protegido: TimeLimitRule = {
      id: 'lim:x',
      targets: [{ packageName: 'dev.pedro.divida', label: 'Dívida', scope: 'app' }],
      dailyMs: 10 * MIN,
    };
    expect(normalizeTimeLimits([protegido]).ok).toBe(false);
    expect(normalizeTimeLimits([insta(10), insta(20)]).ok).toBe(false);
    const semReels: TimeLimitRule = {
      id: 'lim:y',
      targets: [{ packageName: GAME, label: 'Jogo', scope: 'short_video' }],
      dailyMs: 10 * MIN,
    };
    expect(normalizeTimeLimits([semReels]).ok).toBe(false);
    const cat = {
      id: 'lim:z',
      targets: [{ category: 'musica' }],
      dailyMs: 10 * MIN,
    } as unknown as TimeLimitRule;
    expect(normalizeTimeLimits([cat]).ok).toBe(false);
  });
});

describe('comparação e rigidez', () => {
  it('o nome do app não conta na comparação', () => {
    const a = insta(10);
    const b: TimeLimitRule = {
      ...a,
      targets: [{ packageName: INSTA, label: 'Outro nome', scope: 'short_video' }],
    };
    expect(sameTimeLimits([a], [b])).toBe(true);
  });

  it('pôr, diminuir e trocar pra app inteiro endurecem', () => {
    expect(loosensTimeLimits([], [insta(10)])).toBe(false);
    expect(loosensTimeLimits([insta(30)], [insta(10)])).toBe(false);
    expect(loosensTimeLimits([insta(30)], [insta(30, 'app')])).toBe(false);
  });

  it('tirar, aumentar e trocar pra só vídeo curto afrouxam', () => {
    expect(loosensTimeLimits([insta(10)], [])).toBe(true);
    expect(loosensTimeLimits([insta(10)], [insta(15)])).toBe(true);
    expect(loosensTimeLimits([insta(10, 'app')], [insta(10, 'short_video')])).toBe(true);
  });

  it('withTimeLimit põe, troca e tira', () => {
    const a = withTimeLimit([], insta(10), 10 * MIN);
    expect(a).toHaveLength(1);
    const b = withTimeLimit(a, insta(10), 20 * MIN);
    expect(b[0].dailyMs).toBe(20 * MIN);
    expect(withTimeLimit(b, insta(10), null)).toEqual([]);
    // Valor inválido não muda nada.
    expect(withTimeLimit(b, insta(10), 0)).toEqual(b);
  });
});

describe('compileTimeLimits', () => {
  it('limite de app vira um app só; Instagram com Reels leva o conteúdo', () => {
    expect(compileTimeLimits([insta(10)], apps)).toEqual([
      {
        id: 'app:com.instagram.android',
        label: 'Instagram',
        dailyMs: 10 * MIN,
        apps: [{ packageName: INSTA, content: 'instagram_reels' }],
      },
    ]);
    expect(compileTimeLimits([insta(10, 'app')], apps)[0].apps).toEqual([{ packageName: INSTA }]);
  });

  it('limite de categoria soma os apps instalados, sem isentos', () => {
    const [limit] = compileTimeLimits([games(60)], apps);
    expect(limit.id).toBe('cat:game');
    expect(limit.label).toBe('Jogos');
    expect(limit.apps.map((a) => a.packageName)).toEqual([GAME, 'com.exemplo.jogo2']);
  });

  it('categoria sem app instalado some', () => {
    expect(compileTimeLimits([games(60)], [])).toEqual([]);
  });
});

describe('contrato e timeline', () => {
  const base: Contract = {
    id: 'c1',
    rules: [],
    timeLimits: [insta(30)],
    effectiveAt: now,
    lockedUntil: now + CONTRACT_LOCK_MS,
    createdAt: now,
  };

  it('contrato novo só com limite é válido e vale na hora', () => {
    const r = planContractChange([], { rules: [], timeLimits: [insta(10)] }, 'n', now);
    expect(r.ok && r.value.timeLimits).toHaveLength(1);
    expect(r.ok && r.value.effectiveAt).toBe(now);
  });

  it('diminuir o limite vale na hora e renova a trava', () => {
    const r = planContractChange([base], { rules: [], timeLimits: [insta(10)] }, 'n', now + DAY);
    expect(r.ok && r.value.effectiveAt).toBe(now + DAY);
    expect(r.ok && r.value.lockedUntil).toBe(now + DAY + CONTRACT_LOCK_MS);
  });

  it('aumentar o limite espera a trava de 21 dias', () => {
    const r = planContractChange([base], { rules: [], timeLimits: [insta(60)] }, 'n', now + DAY);
    expect(r.ok && r.value.effectiveAt).toBe(now + CONTRACT_LOCK_MS);
  });

  it('tirar o limite espera pelo menos 24h quando a trava já passou', () => {
    const later = now + CONTRACT_LOCK_MS + DAY;
    const r = planContractChange([base], { rules: [], timeLimits: [] }, 'n', later);
    expect(r.ok && r.value.effectiveAt).toBe(later + CONTRACT_LOOSEN_WAIT_MS);
  });

  it('mudar só as regras mantém os limites do contrato ativo', () => {
    const r = planContractChange(
      [base],
      {
        rules: [{ packageName: GAME, label: 'Jogo', scope: 'app', when: 'debt' }],
      },
      'n',
      now + DAY,
    );
    expect(r.ok && r.value.timeLimits).toEqual([insta(30)]);
  });

  it('pedido igual ao contrato é recusado', () => {
    const r = planContractChange([base], { rules: [], timeLimits: [insta(30)] }, 'n', now + DAY);
    expect(r.ok).toBe(false);
  });

  it('o snapshot leva os limites com ou sem dívida e some sem limite', () => {
    const t = compileTimeline([], [base], now, 1, [], [], apps);
    expect(t.entries).toHaveLength(1);
    expect(t.entries[0].timeLimits?.[0].id).toBe('app:com.instagram.android');
    expect(t.entries[0].blockedPackages).toEqual([]);
    const sem = compileTimeline([], [{ ...base, timeLimits: undefined }], now, 1, [], [], apps);
    expect(sem.entries[0]).not.toHaveProperty('timeLimits');
  });

  it('contrato afrouxado agendado vira uma entrada nova na hora certa', () => {
    const loosen: Contract = {
      ...base,
      id: 'c2',
      timeLimits: [],
      effectiveAt: now + 2 * DAY,
      lockedUntil: now + 2 * DAY + CONTRACT_LOCK_MS,
      createdAt: now + DAY,
    };
    const t = compileTimeline([], [base, loosen], now + DAY, 1, [], [], apps);
    expect(t.entries.map((e) => e.timeLimits?.length ?? 0)).toEqual([1, 0]);
  });
});

describe('formatLimit', () => {
  it('formata minutos e horas', () => {
    expect(formatLimit(10 * MIN)).toBe('10 min');
    expect(formatLimit(60 * MIN)).toBe('1h');
    expect(formatLimit(90 * MIN)).toBe('1h30');
  });
});
