// Duas camadas (ADR 0015): controle sempre, dívida por cima, contrato segurando as duas.
import {
  CONTRACT_LOCK_MS,
  CONTRACT_LOOSEN_WAIT_MS,
  TASK_DEFAULTS,
  allRules,
  compileTimeline,
  controlRules,
  debtRules,
  expandCategoryRules,
  layerTargets,
  planContractChange,
  type AppRule,
  type CategoryApp,
  type CategoryRule,
  type Contract,
  type Task,
  type UsageRule,
} from './index';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = Date.UTC(2026, 11, 20, 15, 0);

const TIKTOK = 'com.zhiliaoapp.musically';
const INSTA = 'com.instagram.android';
const GAME = 'com.exemplo.jogo';
const GAME2 = 'com.exemplo.jogo2';
const BANK = 'com.nu.production';
const WHATS = 'com.whatsapp';

const apps: CategoryApp[] = [
  { packageName: GAME, category: 'game' },
  { packageName: GAME2, category: 'game' },
  { packageName: INSTA, category: 'social' },
  { packageName: TIKTOK, category: 'video' },
  { packageName: BANK, category: 'game' }, // categoria errada, mas é banco: isento
  { packageName: WHATS, category: 'social' },
];

const rule = (packageName: string, scope: AppRule['scope'], when: AppRule['when']): AppRule => ({
  packageName,
  label: packageName,
  scope,
  when,
});

function contract(rules: AppRule[], categoryRules: CategoryRule[] = []): Contract {
  return {
    id: 'c1',
    rules,
    ...(categoryRules.length > 0 ? { categoryRules } : {}),
    effectiveAt: now - DAY,
    lockedUntil: now - 1,
    createdAt: now - DAY,
  };
}

function task(dueAt: number, status: Task['status'] = 'open'): Task {
  return {
    ...TASK_DEFAULTS,
    id: 't1',
    title: 'Pagar a conta',
    kind: 'timed',
    dueAt,
    status,
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: now - 5 * HOUR,
  };
}

const control = (...rules: UsageRule[]) => ({ usageRules: rules });
const usage = (packageName: string, scope: UsageRule['scope']): UsageRule => ({
  packageName,
  label: packageName,
  scope,
});

describe('camadas: controle e dívida', () => {
  const c = contract(
    [rule(INSTA, 'short_video', 'debt'), rule(TIKTOK, 'app', 'debt')],
    [{ category: 'game', when: 'always' }],
  );
  const input = { control: control(), contract: c, apps };

  it('o controle é o que é "sempre", a dívida é o que é "com dívida"', () => {
    expect(controlRules(input).map((r) => r.packageName)).toEqual([GAME, GAME2]);
    expect(debtRules(input).map((r) => r.packageName)).toEqual([INSTA, TIKTOK]);
    expect(allRules(input)).toHaveLength(4);
  });

  it('sem dívida só o controle bloqueia', () => {
    const t = layerTargets(input, false);
    expect(t.blockedPackages).toEqual([GAME, GAME2]);
    expect(t.blockedContent).toEqual([]);
  });

  it('com dívida os vídeos curtos zeram, por cima do controle', () => {
    const t = layerTargets(input, true);
    expect(t.blockedPackages).toEqual([GAME, GAME2, TIKTOK].sort());
    expect(t.blockedContent).toEqual(['instagram_reels']);
  });

  it('o controle vale sem contrato (regras do Controle de uso)', () => {
    const t = layerTargets(
      { control: control(usage(INSTA, 'short_video')), contract: null, apps },
      false,
    );
    expect(t.blockedContent).toEqual(['instagram_reels']);
  });

  it('dívida sem contrato e sem controle não bloqueia nada', () => {
    const t = layerTargets({ control: control(), contract: null, apps }, true);
    expect(t).toEqual({ watchedPackages: [], blockedPackages: [], blockedContent: [] });
  });

  it('o mesmo app nas duas camadas fica com o mais rígido', () => {
    const both = {
      control: control(usage(INSTA, 'short_video')),
      contract: contract([rule(INSTA, 'app', 'debt')]),
      apps,
    };
    // Controle (só vídeo curto, sempre) + dívida (app inteiro): vira app inteiro, sempre.
    expect(layerTargets(both, false).blockedPackages).toEqual([INSTA]);
    expect(layerTargets(both, true).blockedPackages).toEqual([INSTA]);
  });
});

describe('timeline: dívida liga e desliga por cima do controle', () => {
  const contracts = [
    contract([rule(INSTA, 'short_video', 'debt')], [{ category: 'game', when: 'always' }]),
  ];

  it('dívida zera o Reels mesmo com o controle ligado; concluir volta só o controle', () => {
    const due = now + 2 * HOUR;
    const open = compileTimeline([task(due)], contracts, now, 1, [], [], apps);
    // Agora: sem dívida, só os jogos (controle).
    expect(open.entries[0].blockedPackages).toEqual([GAME, GAME2]);
    expect(open.entries[0].blockedContent).toEqual([]);
    // Depois do prazo: dívida liga, Reels zera, jogos continuam.
    const after = open.entries[open.entries.length - 1];
    expect(after.at).toBe(due + 1);
    expect(after.blockedContent).toEqual(['instagram_reels']);
    expect(after.blockedPackages).toEqual([GAME, GAME2]);
    // Concluída: nada de dívida, volta a valer só o controle.
    const done = compileTimeline([task(due, 'done')], contracts, due + HOUR, 2, [], [], apps);
    expect(done.entries).toHaveLength(1);
    expect(done.entries[0].blockedContent).toEqual([]);
    expect(done.entries[0].blockedPackages).toEqual([GAME, GAME2]);
  });

  it('arquivar com justificativa também volta só o controle', () => {
    const archived = compileTimeline(
      [task(now - HOUR, 'archived')],
      contracts,
      now,
      3,
      [],
      [],
      apps,
    );
    expect(archived.entries[0].blockedContent).toEqual([]);
    expect(archived.entries[0].blockedPackages).toEqual([GAME, GAME2]);
  });

  it('o formato do snapshot não muda (schema 1, só pacotes)', () => {
    const t = compileTimeline([task(now - HOUR)], contracts, now, 4, [], [], apps);
    expect(t.schemaVersion).toBe(1);
    expect(Object.keys(t.entries[0]).sort()).toEqual(
      ['at', 'blockedContent', 'blockedPackages', 'overdue', 'watchedPackages'].sort(),
    );
  });

  it('contrato sem categoryRules (formato antigo) segue igual', () => {
    const t = compileTimeline(
      [task(now - HOUR)],
      [contract([rule(TIKTOK, 'app', 'debt')])],
      now,
      5,
      [],
      [],
      apps,
    );
    expect(t.entries[0].blockedPackages).toEqual([TIKTOK]);
  });
});

describe('contrato segura as duas camadas', () => {
  const base = contract(
    [rule(INSTA, 'short_video', 'debt')],
    [{ category: 'game', when: 'always' }],
  );
  const lockedBase: Contract = { ...base, lockedUntil: now + 10 * DAY };
  const rules = base.rules;

  function plan(
    change: { rules: AppRule[]; categoryRules?: CategoryRule[] },
    contracts = [lockedBase],
  ) {
    return planContractChange(contracts, change, 'novo', now);
  }

  it('endurecer a categoria (com dívida para sempre, ou nova categoria) vale na hora', () => {
    const added = plan({
      rules,
      categoryRules: [
        { category: 'game', when: 'always' },
        { category: 'video', when: 'debt' },
      ],
    });
    expect(added.ok && added.value.effectiveAt).toBe(now);
    const tougher = plan(
      {
        rules,
        categoryRules: [
          { category: 'game', when: 'always' },
          { category: 'social', when: 'always' },
        ],
      },
      [{ ...lockedBase, categoryRules: [{ category: 'game', when: 'debt' }] }],
    );
    expect(tougher.ok && tougher.value.effectiveAt).toBe(now);
    expect(tougher.ok && tougher.value.lockedUntil).toBe(now + CONTRACT_LOCK_MS);
  });

  it('afrouxar a categoria espera a trava e as 24h', () => {
    const loosened = plan({ rules, categoryRules: [] });
    expect(loosened.ok).toBe(true);
    if (!loosened.ok) return;
    expect(loosened.value.effectiveAt).toBe(lockedBase.lockedUntil);
    expect(loosened.value.effectiveAt).toBeGreaterThan(now + CONTRACT_LOOSEN_WAIT_MS);
    // Até lá, a categoria continua valendo.
    const downgraded = plan({ rules, categoryRules: [{ category: 'game', when: 'debt' }] });
    expect(downgraded.ok && downgraded.value.effectiveAt).toBe(lockedBase.lockedUntil);
  });

  it('sem trava, afrouxar espera 24h', () => {
    const free = { ...base, lockedUntil: now - 1 };
    const r = plan({ rules, categoryRules: [] }, [free]);
    expect(r.ok && r.value.effectiveAt).toBe(now + CONTRACT_LOOSEN_WAIT_MS);
  });

  it('omitir categoryRules mantém as do contrato ativo', () => {
    const r = plan({ rules: [...rules, rule(TIKTOK, 'app', 'debt')] });
    expect(r.ok && r.value.categoryRules).toEqual([{ category: 'game', when: 'always' }]);
  });

  it('mudar só a categoria não é "igual ao ativo"; repetir é', () => {
    expect(plan({ rules, categoryRules: [{ category: 'game', when: 'always' }] }).ok).toBe(false);
  });

  it('categoria repetida ou inválida é recusada', () => {
    const dup = plan({
      rules,
      categoryRules: [
        { category: 'game', when: 'always' },
        { category: 'game', when: 'debt' },
      ],
    });
    expect(dup.ok).toBe(false);
  });

  it('não existe "pausar tudo": zerar regras e categorias também afrouxa e espera', () => {
    const r = plan({ rules: [], categoryRules: [] });
    expect(r.ok && r.value.effectiveAt).toBeGreaterThan(now + CONTRACT_LOOSEN_WAIT_MS - 1);
    expect(r.ok && r.value.effectiveAt).toBe(lockedBase.lockedUntil);
  });
});

describe('expansão de categoria: isentos ganham', () => {
  it('banco, WhatsApp e protegidos nunca entram, mesmo na categoria errada', () => {
    const out = expandCategoryRules(
      [
        { category: 'game', when: 'always' },
        { category: 'social', when: 'always' },
      ],
      [
        ...apps,
        { packageName: 'dev.pedro.divida', category: 'game' },
        { packageName: 'com.mapa', category: 'game', exempt: true },
      ],
    );
    const pkgs = out.map((r) => r.packageName);
    expect(pkgs).not.toContain(BANK);
    expect(pkgs).not.toContain(WHATS);
    expect(pkgs).not.toContain('dev.pedro.divida');
    expect(pkgs).not.toContain('com.mapa');
    expect(pkgs).toEqual(expect.arrayContaining([GAME, GAME2, INSTA]));
  });
});
