import {
  APP_TARGET_PACKAGES,
  compileTimeline,
  CONTRACT_LOCK_MS,
  focusEventsAt,
  focusStatus,
  isFocusEvent,
  isFocusTitle,
  isOverdue,
  activeContract,
  type Contract,
  type FocusEvent,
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

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const now = Date.UTC(2026, 11, 17, 13, 0); // 10:00 em Brasília

const TIKTOK = APP_TARGET_PACKAGES.tiktok;
const KWAI = APP_TARGET_PACKAGES.kwai;

function event(id: string, start: number, end: number, overrides: Partial<FocusEvent> = {}) {
  return { id, title: `[foco] ${id}`, start, end, ...overrides } satisfies FocusEvent;
}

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

const fref = (e: FocusEvent) => ({ id: e.id, title: e.title, start: e.start, end: e.end });
const tref = (t: Task & { dueAt: number }) => ({ id: t.id, title: t.title, dueAt: t.dueAt });

// Livre com contrato ativo: os apps continuam vigiados (atrito). Sem contrato, passe [].
const free = (
  at: number,
  focus: FocusEvent[] = [],
  watchedPackages: string[] = [KWAI, TIKTOK],
): TimelineEntry => ({
  at,
  watchedPackages,
  blockedPackages: [],
  blockedContent: [],
  overdue: [],
  ...(focus.length > 0 ? { focus: focus.map(fref) } : {}),
});

const blocked = (
  at: number,
  focus: FocusEvent[],
  overdue: TimelineEntry['overdue'] = [],
): TimelineEntry => ({
  at,
  watchedPackages: [KWAI, TIKTOK],
  blockedPackages: [KWAI, TIKTOK],
  blockedContent: ['instagram_reels', 'youtube_shorts'],
  overdue,
  ...(focus.length > 0 ? { focus: focus.map(fref) } : {}),
});

describe('isFocusTitle: marca [foco]', () => {
  it.each([
    '[foco] estudar',
    '[Foco] estudar',
    '[FOCO] estudar',
    '[fOcO]',
    '[foco]estudar',
    'estudar [foco]',
    'Estudar cálculo [Foco] na biblioteca',
    '[ foco ] estudar',
    '[foco ] estudar',
    '[\tfoco] estudar',
    'ler [foco][foco]',
  ])('reconhece %j', (title) => {
    expect(isFocusTitle(title)).toBe(true);
  });

  it.each([
    '',
    'foco',
    'foco estudar',
    '(foco) estudar',
    '{foco} estudar',
    '[focado] estudar',
    '[fo co] estudar',
    '[foco estudar',
    'foco] estudar',
    '[desfoco]',
    '[focos]',
    '#foco',
  ])('ignora %j', (title) => {
    expect(isFocusTitle(title)).toBe(false);
  });
});

describe('isFocusEvent', () => {
  it('título com marca e horário válido', () => {
    expect(isFocusEvent(event('a', now, now + HOUR))).toBe(true);
  });

  it('sem marca no título não é foco', () => {
    expect(isFocusEvent(event('a', now, now + HOUR, { title: 'Reunião' }))).toBe(false);
  });

  it('fim antes do início ou duração zero não vale', () => {
    expect(isFocusEvent(event('a', now, now))).toBe(false);
    expect(isFocusEvent(event('a', now + HOUR, now))).toBe(false);
  });

  it('instante inválido não vale', () => {
    expect(isFocusEvent(event('a', Number.NaN, now))).toBe(false);
    expect(isFocusEvent(event('a', now, Number.POSITIVE_INFINITY))).toBe(false);
  });

  it('evento de dia inteiro não vale, mesmo com a marca', () => {
    expect(isFocusEvent(event('a', now, now + DAY, { allDay: true }))).toBe(false);
    expect(isFocusEvent(event('a', now, now + DAY, { allDay: false }))).toBe(true);
  });
});

describe('focusEventsAt', () => {
  const a = event('a', now, now + HOUR);

  it('início inclusivo, fim exclusivo', () => {
    expect(focusEventsAt([a], now - 1)).toEqual([]);
    expect(focusEventsAt([a], now)).toEqual([fref(a)]);
    expect(focusEventsAt([a], now + HOUR - 1)).toEqual([fref(a)]);
    expect(focusEventsAt([a], now + HOUR)).toEqual([]);
  });

  it('ordena por início e, no empate, por id', () => {
    const b = event('b', now - HOUR, now + HOUR);
    const c = event('c', now, now + 2 * HOUR);
    expect(focusEventsAt([c, a, b], now)).toEqual([fref(b), fref(a), fref(c)]);
  });

  it('id repetido conta uma vez só', () => {
    expect(focusEventsAt([a, { ...a }], now)).toEqual([fref(a)]);
  });

  it('não leva o campo allDay pro snapshot', () => {
    const withFlag = event('a', now, now + HOUR, { allDay: false });
    expect(focusEventsAt([withFlag], now)[0]).toEqual(fref(a));
  });
});

describe('focusStatus', () => {
  const contracts = [contract()];

  it('sem evento valendo: nada ativo', () => {
    expect(focusStatus([event('a', now + HOUR, now + 2 * HOUR)], contracts, now)).toEqual({
      active: [],
      blocking: false,
      until: null,
    });
  });

  it('evento valendo com contrato: bloqueia até o fim', () => {
    const a = event('a', now - HOUR, now + HOUR);
    expect(focusStatus([a], contracts, now)).toEqual({
      active: [fref(a)],
      blocking: true,
      until: a.end,
    });
  });

  it('sem contrato ativo: lista o evento, mas não bloqueia', () => {
    const a = event('a', now - HOUR, now + HOUR);
    expect(focusStatus([a], [], now)).toEqual({ active: [fref(a)], blocking: false, until: a.end });
  });

  it('contrato sem alvo não bloqueia', () => {
    const a = event('a', now - HOUR, now + HOUR);
    const empty = contract(chg([], []));
    expect(focusStatus([a], [empty], now).blocking).toBe(false);
  });

  it('junta eventos sobrepostos e encostados no "até"', () => {
    const a = event('a', now - HOUR, now + HOUR);
    const b = event('b', now + 30 * MIN, now + 2 * HOUR); // sobreposto
    const c = event('c', now + 2 * HOUR, now + 3 * HOUR); // encostado em b
    const d = event('d', now + 3 * HOUR + MIN, now + 4 * HOUR); // depois de um buraco
    expect(focusStatus([d, c, b, a], contracts, now).until).toBe(now + 3 * HOUR);
  });

  it('evento sem marca não estende o bloco', () => {
    const a = event('a', now - HOUR, now + HOUR);
    const meeting = event('m', now + HOUR, now + 2 * HOUR, { title: 'Reunião' });
    expect(focusStatus([a, meeting], contracts, now).until).toBe(now + HOUR);
  });
});

describe('compileTimeline: eventos de foco', () => {
  const contracts = [contract()];

  it('sem eventos, igual a antes (parâmetro opcional e sem campo focus)', () => {
    const late = task('a', now - HOUR);
    const without = compileTimeline([late], contracts, now, 1);
    const withEmpty = compileTimeline([late], contracts, now, 1, []);
    expect(withEmpty).toEqual(without);
    expect(JSON.stringify(withEmpty)).not.toContain('focus');
    expect(withEmpty.schemaVersion).toBe(1);
  });

  it('evento futuro: livre, bloqueado no início, livre no fim', () => {
    const a = event('a', now + 2 * HOUR, now + 3 * HOUR);
    expect(compileTimeline([], contracts, now, 1, [a]).entries).toEqual([
      free(now),
      blocked(a.start, [a]),
      free(a.end),
    ]);
  });

  it('evento que começou no passado e termina no futuro já bloqueia agora', () => {
    const a = event('a', now - HOUR, now + HOUR);
    expect(compileTimeline([], contracts, now, 1, [a]).entries).toEqual([
      blocked(now, [a]),
      free(a.end),
    ]);
  });

  it('evento que começa exatamente agora bloqueia agora', () => {
    const a = event('a', now, now + HOUR);
    expect(compileTimeline([], contracts, now, 1, [a]).entries).toEqual([
      blocked(now, [a]),
      free(a.end),
    ]);
  });

  it('evento que terminou exatamente agora (ou antes) não aparece', () => {
    const a = event('a', now - HOUR, now);
    const b = event('b', now - 3 * HOUR, now - 2 * HOUR);
    expect(compileTimeline([], contracts, now, 1, [a, b]).entries).toEqual([free(now)]);
  });

  it('evento sem a marca não bloqueia nem gera entrada', () => {
    const meeting = event('m', now + HOUR, now + 2 * HOUR, { title: 'Reunião de equipe' });
    expect(compileTimeline([], contracts, now, 1, [meeting]).entries).toEqual([free(now)]);
  });

  it('evento de dia inteiro não bloqueia', () => {
    const allDay = event('d', now - HOUR, now + DAY, { allDay: true });
    expect(compileTimeline([], contracts, now, 1, [allDay]).entries).toEqual([free(now)]);
  });

  it('evento inválido (fim antes do início) é ignorado', () => {
    const bad = event('x', now + 2 * HOUR, now + HOUR);
    expect(compileTimeline([], contracts, now, 1, [bad]).entries).toEqual([free(now)]);
  });

  it('sobrepostos: bloqueio contínuo, sem buraco, com a lista certa em cada trecho', () => {
    const a = event('a', now + HOUR, now + 3 * HOUR);
    const b = event('b', now + 2 * HOUR, now + 4 * HOUR);
    expect(compileTimeline([], contracts, now, 1, [b, a]).entries).toEqual([
      free(now),
      blocked(a.start, [a]),
      blocked(b.start, [a, b]),
      blocked(a.end, [b]),
      free(b.end),
    ]);
  });

  it('encostados: troca de evento sem entrada livre no meio', () => {
    const a = event('a', now + HOUR, now + 2 * HOUR);
    const b = event('b', now + 2 * HOUR, now + 3 * HOUR);
    expect(compileTimeline([], contracts, now, 1, [a, b]).entries).toEqual([
      free(now),
      blocked(a.start, [a]),
      blocked(b.start, [b]),
      free(b.end),
    ]);
  });

  it('evento dentro de outro', () => {
    const outer = event('a', now + HOUR, now + 5 * HOUR);
    const inner = event('b', now + 2 * HOUR, now + 3 * HOUR);
    expect(compileTimeline([], contracts, now, 1, [inner, outer]).entries).toEqual([
      free(now),
      blocked(outer.start, [outer]),
      blocked(inner.start, [outer, inner]),
      blocked(inner.end, [outer]),
      free(outer.end),
    ]);
  });

  it('mesmo horário: uma entrada só, por id', () => {
    const b = event('b', now + HOUR, now + 2 * HOUR);
    const a = event('a', now + HOUR, now + 2 * HOUR);
    expect(compileTimeline([], contracts, now, 1, [b, a]).entries).toEqual([
      free(now),
      blocked(a.start, [a, b]),
      free(a.end),
    ]);
  });

  it('evento repetido (mesmo id) não duplica nada', () => {
    const a = event('a', now + HOUR, now + 2 * HOUR);
    expect(compileTimeline([], contracts, now, 1, [a, { ...a }]).entries).toEqual([
      free(now),
      blocked(a.start, [a]),
      free(a.end),
    ]);
  });

  it('sem contrato ativo: não bloqueia, mas lista o foco', () => {
    const a = event('a', now + HOUR, now + 2 * HOUR);
    expect(compileTimeline([], [], now, 1, [a]).entries).toEqual([
      free(now, [], []),
      free(a.start, [a], []),
      free(a.end, [], []),
    ]);
  });

  it('contrato sem alvo: não bloqueia', () => {
    const a = event('a', now - HOUR, now + HOUR);
    const empty = contract(chg([], []));
    expect(compileTimeline([], [empty], now, 1, [a]).entries).toEqual([
      free(now, [a], []),
      free(a.end, [], []),
    ]);
  });

  it('bloqueia só os alvos do contrato', () => {
    const a = event('a', now - HOUR, now + HOUR);
    const c = contract(chg(['tiktok'], ['instagram_reels']));
    expect(compileTimeline([], [c], now, 1, [a]).entries).toEqual([
      {
        at: now,
        watchedPackages: [TIKTOK],
        blockedPackages: [TIKTOK],
        blockedContent: ['instagram_reels'],
        overdue: [],
        focus: [fref(a)],
      },
      free(a.end, [], [TIKTOK]),
    ]);
  });

  it('contrato que começa no meio do evento: bloqueia a partir dele', () => {
    const a = event('a', now + HOUR, now + 4 * HOUR);
    const later = contract({ effectiveAt: now + 2 * HOUR, createdAt: now - HOUR });
    expect(compileTimeline([], [later], now, 1, [a]).entries).toEqual([
      free(now, [], []),
      free(a.start, [a], []),
      blocked(later.effectiveAt, [a]),
      free(a.end),
    ]);
  });

  it('foco e dívida juntos: o fim do foco não destranca se ainda há atrasada', () => {
    const late = task('t', now - HOUR);
    const a = event('a', now + HOUR, now + 2 * HOUR);
    expect(compileTimeline([late], contracts, now, 1, [a]).entries).toEqual([
      blocked(now, [], [tref(late)]),
      blocked(a.start, [a], [tref(late)]),
      blocked(a.end, [], [tref(late)]),
    ]);
  });

  it('tarefa que vence durante o foco: continua bloqueado depois do foco', () => {
    const a = event('a', now + HOUR, now + 3 * HOUR);
    const t = task('t', now + 2 * HOUR);
    expect(compileTimeline([t], contracts, now, 1, [a]).entries).toEqual([
      free(now),
      blocked(a.start, [a]),
      blocked(t.dueAt + 1, [a], [tref(t)]),
      blocked(a.end, [], [tref(t)]),
    ]);
  });

  it('eventos fora de ordem e em dias diferentes: entradas por at crescente', () => {
    const events = [5, 1, 3].map((d) => event(`e${d}`, now + d * DAY, now + d * DAY + HOUR));
    const ats = compileTimeline([], contracts, now, 1, events).entries.map((e) => e.at);
    expect(ats).toEqual([...ats].sort((x, y) => x - y));
    expect(ats).toHaveLength(7);
  });
});

// ---------- Propriedade: a timeline bate com a regra calculada direto ----------

/** Gerador pseudoaleatório determinístico (LCG), pra o teste ser repetível. */
function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function entryFor(entries: readonly TimelineEntry[], at: number): TimelineEntry | undefined {
  let found: TimelineEntry | undefined;
  for (const entry of entries) if (entry.at <= at) found = entry;
  return found;
}

describe('compileTimeline: propriedades com eventos e tarefas aleatórios', () => {
  const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

  it.each(SEEDS)('semente %i', (seed) => {
    const random = rng(seed);
    const span = 3 * DAY;
    const pick = () => now - DAY + Math.floor(random() * span);
    const quarter = (x: number) => x - (x % (15 * MIN)); // alinha pra forçar empates

    const events: FocusEvent[] = Array.from({ length: Math.floor(random() * 8) }, (_, i) => {
      const start = quarter(pick());
      const end = start + quarter(Math.floor(random() * 4 * HOUR)) - (random() < 0.1 ? HOUR : 0);
      const title = random() < 0.75 ? `[Foco] bloco ${i}` : `Reunião ${i}`;
      return { id: `e${i % 6}`, title, start, end, allDay: random() < 0.05 };
    });
    const tasks: Task[] = Array.from({ length: Math.floor(random() * 4) }, (_, i) =>
      task(`t${i}`, quarter(pick())),
    );
    const contracts: Contract[] =
      random() < 0.15
        ? []
        : random() < 0.3
          ? [contract({ effectiveAt: quarter(pick()), createdAt: now - HOUR })]
          : [contract()];

    const { entries } = compileTimeline(tasks, contracts, now, 1, events);

    // Começa em now, em ordem estritamente crescente.
    expect(entries[0].at).toBe(now);
    for (let i = 1; i < entries.length; i++) {
      expect(entries[i].at).toBeGreaterThan(entries[i - 1].at);
    }

    // Sem duas entradas seguidas iguais.
    for (let i = 1; i < entries.length; i++) {
      const { at: _a, ...prev } = entries[i - 1];
      const { at: _b, ...cur } = entries[i];
      expect(cur).not.toEqual(prev);
    }

    // Em qualquer instante, a entrada que vale bate com a regra direta.
    const probes = [now, ...entries.map((e) => e.at), ...entries.map((e) => e.at - 1)];
    for (const e of events) probes.push(e.start, e.start - 1, e.end, e.end - 1);
    for (const t of tasks) probes.push(t.dueAt as number, (t.dueAt as number) + 1);
    for (let i = 0; i < 40; i++) probes.push(now + Math.floor(random() * 3 * DAY));

    for (const at of probes.filter((p) => p >= now)) {
      const entry = entryFor(entries, at)!;
      const focus = focusEventsAt(events, at);
      const overdue = tasks.filter((t) => isOverdue(t, at));
      const active = activeContract(contracts, at);
      const shouldBlock =
        active !== null && active.rules.length > 0 && (focus.length > 0 || overdue.length > 0);

      expect(entry.blockedPackages.length + entry.blockedContent.length > 0).toBe(shouldBlock);
      expect((entry.focus ?? []).map((f) => f.id)).toEqual(focus.map((f) => f.id));
      expect(entry.overdue.map((t) => t.id).sort()).toEqual(overdue.map((t) => t.id).sort());
      if (entry.focus !== undefined) expect(entry.focus.length).toBeGreaterThan(0);
    }
  });
});
