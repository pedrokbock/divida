import {
  CONTRACT_LOCK_MS,
  CONTRACT_LOOSEN_WAIT_MS,
  compileTimeline,
  defaultRules,
  legacyRules,
  loosensRules,
  normalizeRules,
  planContractChange,
  ruleTargets,
  sameRules,
  type AppRule,
  type Contract,
  type Task,
  TASK_DEFAULTS,
} from './index';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = Date.UTC(2026, 11, 18, 15, 0);

const TIKTOK = 'com.zhiliaoapp.musically';
const INSTA = 'com.instagram.android';
const YT = 'com.google.android.youtube';
const WHATS = 'com.whatsapp';

const rule = (packageName: string, scope: AppRule['scope'], when: AppRule['when']): AppRule => ({
  packageName,
  label: packageName,
  scope,
  when,
});

describe('normalizeRules', () => {
  it('ordena por pacote e aceita app qualquer inteiro', () => {
    const r = normalizeRules([rule(WHATS, 'app', 'debt'), rule(INSTA, 'short_video', 'always')]);
    expect(r.ok && r.value.map((x) => x.packageName)).toEqual([INSTA, WHATS]);
  });

  it('só Instagram e YouTube aceitam "só vídeo curto"', () => {
    expect(normalizeRules([rule(YT, 'short_video', 'debt')]).ok).toBe(true);
    expect(normalizeRules([rule(TIKTOK, 'short_video', 'debt')]).ok).toBe(false);
  });

  it('recusa o próprio Dívida e os ajustes do Android', () => {
    expect(normalizeRules([rule('dev.pedro.divida', 'app', 'always')]).ok).toBe(false);
    expect(normalizeRules([rule('com.android.settings', 'app', 'debt')]).ok).toBe(false);
  });
});

describe('loosensRules', () => {
  const base = [rule(INSTA, 'short_video', 'debt'), rule(TIKTOK, 'app', 'debt')];

  it('pôr app, trocar pra app inteiro ou pra sempre só endurece', () => {
    expect(loosensRules(base, [...base, rule(WHATS, 'app', 'debt')])).toBe(false);
    expect(loosensRules(base, [rule(INSTA, 'app', 'debt'), base[1]])).toBe(false);
    expect(loosensRules(base, [base[0], rule(TIKTOK, 'app', 'always')])).toBe(false);
  });

  it('tirar app, voltar pra só vídeo curto ou pra com dívida afrouxa', () => {
    expect(loosensRules(base, [base[0]])).toBe(true);
    const strong = [rule(INSTA, 'app', 'always')];
    expect(loosensRules(strong, [rule(INSTA, 'short_video', 'always')])).toBe(true);
    expect(loosensRules(strong, [rule(INSTA, 'app', 'debt')])).toBe(true);
  });

  it('endurecer um app e afrouxar outro conta como afrouxar', () => {
    expect(loosensRules(base, [rule(INSTA, 'app', 'always')])).toBe(true);
  });

  it('o nome do app não conta', () => {
    expect(
      sameRules(
        base,
        base.map((r) => ({ ...r, label: 'outro nome' })),
      ),
    ).toBe(true);
  });
});

describe('ruleTargets', () => {
  const rules = [
    rule(INSTA, 'short_video', 'always'),
    rule(YT, 'short_video', 'debt'),
    rule(TIKTOK, 'app', 'debt'),
    rule(WHATS, 'app', 'always'),
  ];

  it('sem dívida, só as regras "sempre" bloqueiam', () => {
    expect(ruleTargets(rules, false)).toEqual({
      watchedPackages: [TIKTOK],
      blockedPackages: [WHATS],
      blockedContent: ['instagram_reels'],
    });
  });

  it('com dívida, todas bloqueiam', () => {
    expect(ruleTargets(rules, true)).toEqual({
      watchedPackages: [TIKTOK],
      blockedPackages: [WHATS, TIKTOK],
      blockedContent: ['instagram_reels', 'youtube_shorts'],
    });
  });

  it('Instagram inteiro vai pra lista de pacotes, não pra de conteúdo', () => {
    expect(ruleTargets([rule(INSTA, 'app', 'always')], false)).toEqual({
      watchedPackages: [],
      blockedPackages: [INSTA],
      blockedContent: [],
    });
  });
});

describe('legacyRules e defaultRules', () => {
  it('o contrato antigo vira tudo "com dívida"', () => {
    const rules = legacyRules(['tiktok'], ['youtube_shorts']);
    expect(rules).toEqual([
      { packageName: YT, label: 'YouTube', scope: 'short_video', when: 'debt' },
      { packageName: TIKTOK, label: 'TikTok', scope: 'app', when: 'debt' },
    ]);
  });

  it('a variante loja começa sem Reels e Shorts', () => {
    expect(defaultRules(false).every((r) => r.scope === 'app')).toBe(true);
    expect(defaultRules(true)).toHaveLength(4);
  });
});

describe('ponta a ponta: o teste do Pedro de 17/12', () => {
  // Contrato assinado, tarefa de fim do dia ainda no prazo. Com "sempre", o
  // Reels já fica bloqueado; com "com dívida", só depois do vencimento.
  const task: Task & { dueAt: number } = {
    ...TASK_DEFAULTS,
    id: 't1',
    title: 'Codar',
    kind: 'end_of_day',
    dueAt: now + 8 * HOUR,
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: now - HOUR,
  };

  const signed = (rules: AppRule[]): Contract => {
    const r = planContractChange([], { rules }, 'c1', now - 2 * HOUR);
    if (!r.ok) throw new Error(r.error);
    return r.value;
  };

  it('"sempre" bloqueia sem dívida', () => {
    const c = signed([rule(INSTA, 'short_video', 'always')]);
    const [entry] = compileTimeline([task], [c], now, 1).entries;
    expect(entry.blockedContent).toEqual(['instagram_reels']);
  });

  it('"com dívida" só bloqueia depois do prazo', () => {
    const c = signed([rule(INSTA, 'short_video', 'debt')]);
    const entries = compileTimeline([task], [c], now, 1).entries;
    expect(entries[0].blockedContent).toEqual([]);
    expect(entries[1]).toMatchObject({ at: task.dueAt + 1, blockedContent: ['instagram_reels'] });
  });

  it('trocar "sempre" por "com dívida" é afrouxar: espera a trava', () => {
    const c = signed([rule(INSTA, 'short_video', 'always')]);
    const r = planContractChange([c], { rules: [rule(INSTA, 'short_video', 'debt')] }, 'c2', now);
    expect(r.ok && r.value.effectiveAt).toBe(
      Math.max(c.lockedUntil, now + CONTRACT_LOOSEN_WAIT_MS),
    );
    expect(c.lockedUntil).toBe(now - 2 * HOUR + CONTRACT_LOCK_MS);
    expect(DAY).toBe(CONTRACT_LOOSEN_WAIT_MS);
  });
});
