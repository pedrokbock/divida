import {
  APP_TARGET_PACKAGES,
  compileTimeline,
  CONTRACT_LOCK_MS,
  completeTask,
  FRICTION_DELAY_MS,
  FRICTION_GRACE_MS,
  planContractChange,
  TIMELINE_SCHEMA_VERSION,
  type Contract,
  type Result,
  type Task,
  type TimelineEntry,
  legacyRules,
  type AppTarget,
  type ContentTarget,
  type ContractChange as LegacyChange,
  TASK_DEFAULTS,
} from './index';

type LegacyTargets = { apps?: AppTarget[]; content?: ContentTarget[] };
/** Pedido de mudança no formato antigo, convertido em regras "com dívida". */
const chg = (apps: AppTarget[], content: ContentTarget[]): LegacyChange => ({
  rules: legacyRules(apps, content),
});

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = Date.UTC(2026, 11, 17, 13, 0); // 10:00 em Brasília

const TIKTOK = APP_TARGET_PACKAGES.tiktok;
const KWAI = APP_TARGET_PACKAGES.kwai;

function task(id: string, dueAt: number, overrides: Partial<Task> = {}): Task & { dueAt: number } {
  return {
    ...TASK_DEFAULTS,
    plannedAt: dueAt,
    id,
    title: `Tarefa ${id}`,
    kind: 'timed',
    dueAt,
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: now - 2 * HOUR,
    ...overrides,
  } as Task & { dueAt: number };
}

function contract(overrides: Partial<Contract> & LegacyTargets = {}): Contract {
  const {
    apps = ['tiktok', 'kwai'] as AppTarget[],
    content = ['instagram_reels', 'youtube_shorts'] as ContentTarget[],
    ...rest
  } = overrides;
  return {
    id: 'c1',
    rules: legacyRules(apps, content),
    effectiveAt: now - DAY,
    lockedUntil: now - DAY + CONTRACT_LOCK_MS,
    createdAt: now - DAY,
    ...rest,
  };
}

function value<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`esperava ok, veio erro: ${result.error}`);
  return result.value;
}

/** Entrada sem bloqueio. `watched`: apps do contrato ativo (padrão: o contrato cheio). */
const free = (
  at: number,
  overdue: TimelineEntry['overdue'] = [],
  watched: string[] = [KWAI, TIKTOK],
): TimelineEntry => ({
  at,
  watchedPackages: watched,
  blockedPackages: [],
  blockedContent: [],
  overdue,
});

const blockedAll = (at: number, overdue: TimelineEntry['overdue']): TimelineEntry => ({
  at,
  watchedPackages: [KWAI, TIKTOK],
  blockedPackages: [KWAI, TIKTOK],
  blockedContent: ['instagram_reels', 'youtube_shorts'],
  overdue,
});

const ref = (t: Task & { dueAt: number }) => ({ id: t.id, title: t.title, dueAt: t.dueAt });

describe('compileTimeline: cabeçalho', () => {
  it('leva schemaVersion, version, generatedAtWall e os parâmetros do atrito', () => {
    const timeline = compileTimeline([], [], now, 42);
    expect(timeline).toEqual({
      schemaVersion: TIMELINE_SCHEMA_VERSION,
      version: 42,
      generatedAtWall: now,
      friction: { delayMs: FRICTION_DELAY_MS, graceMs: FRICTION_GRACE_MS },
      entries: [free(now, [], [])],
    });
  });

  it('sempre tem a entrada de agora, mesmo sem tarefa nem contrato', () => {
    expect(compileTimeline([], [contract()], now, 1).entries).toEqual([free(now)]);
  });
});

describe('compileTimeline: apps vigiados (camada de atrito)', () => {
  it('sem dívida, os apps do contrato ficam vigiados mas não bloqueados', () => {
    const [entry] = compileTimeline([], [contract({ apps: ['kwai'] })], now, 1).entries;
    expect(entry.watchedPackages).toEqual([KWAI]);
    expect(entry.blockedPackages).toEqual([]);
  });

  it('com dívida, vigiados e bloqueados são os mesmos apps', () => {
    const [entry] = compileTimeline([task('a', now - HOUR)], [contract()], now, 1).entries;
    expect(entry.watchedPackages).toEqual([KWAI, TIKTOK]);
    expect(entry.blockedPackages).toEqual([KWAI, TIKTOK]);
  });

  it('sem contrato ativo, nada é vigiado', () => {
    expect(compileTimeline([], [], now, 1).entries[0].watchedPackages).toEqual([]);
  });

  it('Reels e Shorts não entram nos vigiados (atrito só em app inteiro)', () => {
    const [entry] = compileTimeline([], [contract({ apps: [] })], now, 1).entries;
    expect(entry.watchedPackages).toEqual([]);
  });
});

describe('compileTimeline: tarefas', () => {
  const contracts = [contract()];

  it('tarefa vencida bloqueia tudo do contrato já na entrada de agora', () => {
    const late = task('a', now - HOUR);
    expect(compileTimeline([late], contracts, now, 1).entries).toEqual([
      blockedAll(now, [ref(late)]),
    ]);
  });

  it('tarefa futura gera a entrada 1 ms depois do prazo', () => {
    const future = task('a', now + 3 * HOUR);
    expect(compileTimeline([future], contracts, now, 1).entries).toEqual([
      free(now),
      blockedAll(future.dueAt + 1, [ref(future)]),
    ]);
  });

  it('tarefa que vence exatamente agora ainda não bloqueia; bloqueia em now + 1 ms', () => {
    const t = task('a', now);
    expect(compileTimeline([t], contracts, now, 1).entries).toEqual([
      free(now),
      blockedAll(now + 1, [ref(t)]),
    ]);
  });

  it('concluída e arquivada não geram entradas', () => {
    const done = value(completeTask(task('a', now + HOUR), now));
    const archived = task('b', now - HOUR, { status: 'archived', archivedAt: now });
    expect(compileTimeline([done, archived], contracts, now, 1).entries).toEqual([free(now)]);
  });

  it('concluir a única atrasada destranca', () => {
    const late = task('a', now - HOUR);
    const before = compileTimeline([late], contracts, now, 1);
    const after = compileTimeline([value(completeTask(late, now))], contracts, now, 2);
    expect(before.entries[0].blockedPackages).toEqual([KWAI, TIKTOK]);
    expect(after.entries).toEqual([free(now)]);
  });

  it('vários vencimentos ao mesmo tempo viram uma entrada só, ordenada por id no empate', () => {
    const due = now + 2 * HOUR;
    const b = task('b', due);
    const a = task('a', due);
    expect(compileTimeline([b, a], contracts, now, 1).entries).toEqual([
      free(now),
      blockedAll(due + 1, [ref(a), ref(b)]),
    ]);
  });

  it('vencimentos em sequência acumulam a lista de atrasadas, ordenada por vencimento', () => {
    const first = task('z', now + HOUR);
    const second = task('a', now + 2 * HOUR);
    const already = task('m', now - HOUR);
    expect(compileTimeline([second, already, first], contracts, now, 1).entries).toEqual([
      blockedAll(now, [ref(already)]),
      blockedAll(first.dueAt + 1, [ref(already), ref(first)]),
      blockedAll(second.dueAt + 1, [ref(already), ref(first), ref(second)]),
    ]);
  });

  it('entradas ordenadas por at crescente', () => {
    const tasks = [5, 1, 3, 2, 4].map((h) => task(`t${h}`, now + h * HOUR));
    const ats = compileTimeline(tasks, contracts, now, 1).entries.map((e) => e.at);
    expect(ats).toEqual([...ats].sort((x, y) => x - y));
    expect(ats).toHaveLength(6);
  });
});

describe('compileTimeline: contratos', () => {
  it('sem contrato ativo nada é bloqueado, mas as atrasadas continuam listadas', () => {
    const late = task('a', now - HOUR);
    expect(compileTimeline([late], [], now, 1).entries).toEqual([free(now, [ref(late)], [])]);
  });

  it('bloqueia só os alvos do contrato, na ordem canônica', () => {
    const late = task('a', now - HOUR);
    const c = contract(chg(['kwai'], ['youtube_shorts']));
    expect(compileTimeline([late], [c], now, 1).entries).toEqual([
      {
        at: now,
        watchedPackages: [KWAI],
        blockedPackages: [KWAI],
        blockedContent: ['youtube_shorts'],
        overdue: [ref(late)],
      },
    ]);
  });

  it('contrato com nada bloqueado não bloqueia', () => {
    const late = task('a', now - HOUR);
    const empty = contract(chg([], []));
    expect(compileTimeline([late], [empty], now, 1).entries).toEqual([free(now, [ref(late)], [])]);
  });

  it('afrouxamento agendado entra como mudança futura', () => {
    const late = task('a', now - HOUR);
    const base = contract();
    const loosen = value(planContractChange([base], chg(['tiktok'], []), 'c2', now));
    expect(loosen.effectiveAt).toBe(base.lockedUntil);
    expect(compileTimeline([late], [base, loosen], now, 1).entries).toEqual([
      blockedAll(now, [ref(late)]),
      {
        at: loosen.effectiveAt,
        watchedPackages: [TIKTOK],
        blockedPackages: [TIKTOK],
        blockedContent: [],
        overdue: [ref(late)],
      },
    ]);
  });

  it('primeiro contrato que só começa no futuro: livre até lá', () => {
    const late = task('a', now - HOUR);
    const future = contract({ effectiveAt: now + DAY, createdAt: now - HOUR });
    expect(compileTimeline([late], [future], now, 1).entries).toEqual([
      free(now, [ref(late)], []),
      blockedAll(now + DAY, [ref(late)]),
    ]);
  });

  it('contrato futuro sem tarefa atrasada muda só os vigiados', () => {
    const base = contract();
    const loosen = value(planContractChange([base], chg([], []), 'c2', now));
    expect(compileTimeline([], [base, loosen], now, 1).entries).toEqual([
      free(now),
      free(loosen.effectiveAt, [], []),
    ]);
  });

  it('contrato futuro com os mesmos apps e sem dívida não gera entrada (estado igual se junta)', () => {
    const base = contract();
    const sameApps = value(planContractChange([base], chg(['tiktok', 'kwai'], []), 'c2', now));
    expect(sameApps.effectiveAt).toBeGreaterThan(now);
    expect(compileTimeline([], [base, sameApps], now, 1).entries).toEqual([free(now)]);
  });

  it('afrouxamento cancelado não aparece na timeline', () => {
    const late = task('a', now - HOUR);
    const base = contract(chg(['tiktok'], []));
    const askAt = base.lockedUntil + DAY;
    const loosen = value(planContractChange([base], chg([], []), 'c2', askAt));
    const cancel = value(
      planContractChange([base, loosen], chg(['tiktok'], []), 'c3', askAt + HOUR),
    );
    const at = askAt + 2 * HOUR;
    expect(compileTimeline([late], [base, loosen, cancel], at, 1).entries).toEqual([
      {
        at,
        watchedPackages: [TIKTOK],
        blockedPackages: [TIKTOK],
        blockedContent: [],
        overdue: [ref(late)],
      },
    ]);
  });

  it('contrato e vencimento no mesmo instante viram uma entrada', () => {
    const base = contract(chg(['tiktok'], []));
    const at = now + 5 * HOUR;
    const harden = contract({
      id: 'c2',
      effectiveAt: at,
      createdAt: now - HOUR,
      lockedUntil: at + CONTRACT_LOCK_MS,
    });
    const t = task('a', at - 1);
    expect(compileTimeline([t], [base, harden], now, 1).entries).toEqual([
      free(now, [], [TIKTOK]),
      blockedAll(at, [ref(t)]),
    ]);
  });

  it('contratos já valendo antes de agora não geram entradas passadas', () => {
    const old = contract({ id: 'velho', effectiveAt: now - 40 * DAY, createdAt: now - 40 * DAY });
    const current = contract();
    const entries = compileTimeline([], [old, current], now, 1).entries;
    expect(entries.every((e) => e.at >= now)).toBe(true);
  });
});
