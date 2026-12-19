import {
  ABSENCE_THRESHOLD_MS,
  absenceTask,
  archiveOverdue,
  assessOffInterval,
  canDelete,
  CONTRACT_LOCK_MS,
  contractCoverageMs,
  planAbsenceDebts,
  reconstructOffIntervals,
  taskPhase,
  type Contract,
  type GuardSignal,
  type OffInterval,
  legacyRules,
  type AppTarget,
  type ContentTarget,
  type ContractChange as LegacyChange,
} from './index';

type LegacyTargets = { apps?: AppTarget[]; content?: ContentTarget[] };
/** Pedido de mudança no formato antigo, convertido em regras "com dívida". */
const chg = (apps: AppTarget[], content: ContentTarget[]): LegacyChange => ({
  rules: legacyRules(apps, content),
});

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const t0 = Date.UTC(2026, 11, 17, 13, 0);

function contract(overrides: Partial<Contract> & LegacyTargets = {}): Contract {
  const {
    apps = ['tiktok'] as AppTarget[],
    content = ['instagram_reels'] as ContentTarget[],
    ...rest
  } = overrides;
  return {
    id: 'c1',
    rules: legacyRules(apps, content),
    effectiveAt: t0 - 24 * HOUR,
    lockedUntil: t0 + CONTRACT_LOCK_MS,
    createdAt: t0 - 24 * HOUR,
    ...rest,
  };
}

const off = (cause: string, at: number, since = at): GuardSignal => ({
  type: 'guard_off',
  at,
  meta: { cause, since },
});

const on = (cause: string, at: number, meta: Record<string, unknown> = {}): GuardSignal => ({
  type: 'guard_on',
  at,
  meta: { cause, ...meta },
});

function interval(overrides: Partial<OffInterval> = {}): OffInterval {
  return {
    key: `service_dead:${t0}`,
    cause: 'service_dead',
    since: t0,
    from: t0,
    end: t0 + 3 * HOUR,
    durationMs: 3 * HOUR,
    screenOnMs: null,
    open: false,
    clockChanged: false,
    ...overrides,
  };
}

describe('reconstructOffIntervals', () => {
  it('junta guard_off e guard_on da mesma causa e usa a duração monotônica', () => {
    const result = reconstructOffIntervals(
      [
        off('permission_usageAccess', t0),
        on('permission_usageAccess', t0 + 3 * HOUR, {
          since: t0,
          offMs: 2 * HOUR,
          screenOnMs: HOUR,
        }),
      ],
      t0 + 5 * HOUR,
    );
    expect(result).toEqual([
      {
        key: `permission_usageAccess:${t0}`,
        cause: 'permission_usageAccess',
        since: t0,
        from: t0,
        end: t0 + 3 * HOUR,
        durationMs: 2 * HOUR,
        screenOnMs: HOUR,
        open: false,
        clockChanged: false,
      },
    ]);
  });

  it('guard_on sem guard_off usa o since do próprio meta; reinício usa from', () => {
    const [i] = reconstructOffIntervals(
      [on('service_dead', t0 + 4 * HOUR, { since: t0, from: t0 + HOUR, offMs: 3 * HOUR })],
      t0 + 5 * HOUR,
    );
    expect(i.key).toBe(`service_dead:${t0}`);
    expect(i.from).toBe(t0 + HOUR);
    expect(i.durationMs).toBe(3 * HOUR);
  });

  it('sem offMs, mede pelo relógio de parede; guard_on sem início é ignorado', () => {
    const result = reconstructOffIntervals(
      [off('service_stopped', t0), on('service_stopped', t0 + HOUR), on('service_dead', t0 + HOUR)],
      t0 + 2 * HOUR,
    );
    expect(result).toHaveLength(1);
    expect(result[0].durationMs).toBe(HOUR);
  });

  it('causa ainda aberta termina em now', () => {
    const [i] = reconstructOffIntervals([off('service_dead', t0 + HOUR, t0)], t0 + 4 * HOUR);
    expect(i).toMatchObject({ open: true, since: t0, end: t0 + 4 * HOUR, durationMs: 4 * HOUR });
  });

  it('guard_off repetido não muda o início; eventos fora de ordem são ordenados', () => {
    const [i] = reconstructOffIntervals(
      [
        on('permission_overlay', t0 + 3 * HOUR, { offMs: 3 * HOUR }),
        off('permission_overlay', t0 + HOUR),
        off('permission_overlay', t0),
      ],
      t0 + 5 * HOUR,
    );
    expect(i.since).toBe(t0);
  });

  it('marca mudança de hora dentro do intervalo, mas não mudança de fuso', () => {
    const signals = [
      off('service_dead', t0),
      on('service_dead', t0 + 3 * HOUR, { offMs: 3 * HOUR }),
    ];
    const tz: GuardSignal = { type: 'time_changed', at: t0 + HOUR, meta: { kind: 'timezone' } };
    const time: GuardSignal = { type: 'time_changed', at: t0 + HOUR, meta: { kind: 'time' } };
    expect(reconstructOffIntervals([...signals, tz], t0 + 4 * HOUR)[0].clockChanged).toBe(false);
    expect(reconstructOffIntervals([...signals, time], t0 + 4 * HOUR)[0].clockChanged).toBe(true);
  });
});

describe('contractCoverageMs', () => {
  it('conta só o trecho com contrato ativo no escopo', () => {
    const contracts = [
      contract(chg([], ['instagram_reels'])),
      contract({ id: 'c2', apps: ['tiktok'], effectiveAt: t0 + HOUR, createdAt: t0 + HOUR }),
    ];
    expect(contractCoverageMs(contracts, t0, t0 + 3 * HOUR, 'apps')).toBe(2 * HOUR);
    expect(contractCoverageMs(contracts, t0, t0 + 3 * HOUR, 'content')).toBe(3 * HOUR);
    expect(contractCoverageMs([], t0, t0 + 3 * HOUR, 'apps')).toBe(0);
  });
});

describe('assessOffInterval', () => {
  const contracts = [contract()];

  it(`cobra acima de ${ABSENCE_THRESHOLD_MS / HOUR} h com contrato ativo`, () => {
    expect(assessOffInterval(interval(), contracts)).toEqual({
      status: 'charge',
      chargeableMs: 3 * HOUR,
    });
    expect(assessOffInterval(interval({ durationMs: 2 * HOUR }), contracts).status).toBe('below');
  });

  it('sem contrato no escopo da causa não cobra', () => {
    expect(assessOffInterval(interval(), []).status).toBe('no_contract');
    // Só Reels no contrato: serviço morto (escopo apps) não conta...
    const onlyReels = [contract({ apps: [] })];
    expect(assessOffInterval(interval(), onlyReels).status).toBe('no_contract');
    // ...mas Acessibilidade desligada conta.
    expect(
      assessOffInterval(interval({ cause: 'permission_accessibility' }), onlyReels).status,
    ).toBe('charge');
  });

  it('celular parado (tela apagada) não vira dívida', () => {
    expect(assessOffInterval(interval({ screenOnMs: 20 * MIN }), contracts)).toEqual({
      status: 'below',
      chargeableMs: 20 * MIN,
    });
  });

  it('hora alterada: ignora o tempo de tela e confia na duração monotônica', () => {
    // Escape: atrasar o relógio não reduz a duração (vem do elapsedRealtime)...
    const shrunkWall = interval({ end: t0 + 10 * MIN, clockChanged: true, screenOnMs: 5 * MIN });
    expect(assessOffInterval(shrunkWall, contracts).status).toBe('charge');
    // ...e adiantar o relógio não infla: sem tempo de tela, vale a monotônica (1 h).
    const inflated = interval({ end: t0 + 9 * HOUR, durationMs: HOUR, clockChanged: true });
    expect(assessOffInterval(inflated, contracts).status).toBe('below');
  });

  it('intervalo aberto com hora alterada espera fechar', () => {
    expect(assessOffInterval(interval({ open: true, clockChanged: true }), contracts).status).toBe(
      'wait',
    );
  });

  it('causa desconhecida não cobra (falha aberta)', () => {
    expect(assessOffInterval(interval({ cause: 'nova_causa' }), contracts).status).toBe(
      'unknown_cause',
    );
  });

  it('contrato só em parte do intervalo cobra proporcionalmente', () => {
    const late = [contract({ effectiveAt: t0 + 2 * HOUR, createdAt: t0 + 2 * HOUR })];
    expect(assessOffInterval(interval({ durationMs: 3 * HOUR }), late)).toEqual({
      status: 'below',
      chargeableMs: HOUR,
    });
  });
});

describe('planAbsenceDebts', () => {
  const contracts = [contract()];

  it('é idempotente: mesma chave ou período sobreposto nunca gera duas dívidas', () => {
    const i = interval();
    const first = planAbsenceDebts([i], contracts, []);
    expect(first).toHaveLength(1);
    const records = first.map((c) => ({ key: c.key, from: c.from, end: c.end }));
    expect(planAbsenceDebts([i], contracts, records)).toEqual([]);
    // O mesmo período fechado depois (aberto antes, cobrado com end = now).
    const closedLater = interval({ end: t0 + 6 * HOUR, durationMs: 6 * HOUR });
    expect(planAbsenceDebts([closedLater], contracts, records)).toEqual([]);
  });

  it('duas causas ao mesmo tempo viram uma dívida só', () => {
    const a = interval();
    const b = interval({
      key: `permission_usageAccess:${t0 + HOUR}`,
      cause: 'permission_usageAccess',
      since: t0 + HOUR,
      from: t0 + HOUR,
      end: t0 + 5 * HOUR,
      durationMs: 4 * HOUR,
    });
    expect(planAbsenceDebts([a, b], contracts, []).map((c) => c.key)).toEqual([a.key]);
  });

  it('intervalos separados geram uma dívida cada', () => {
    const a = interval();
    const b = interval({
      key: `service_dead:${t0 + 5 * HOUR}`,
      since: t0 + 5 * HOUR,
      from: t0 + 5 * HOUR,
      end: t0 + 8 * HOUR,
    });
    expect(planAbsenceDebts([a, b], contracts, [])).toHaveLength(2);
  });
});

describe('absenceTask', () => {
  const charge = {
    key: 'k',
    cause: 'service_dead',
    from: t0,
    end: t0 + 3 * HOUR,
    chargeableMs: 3 * HOUR,
    open: false,
  };
  const now = t0 + 4 * HOUR;

  it('nasce vencida: bloqueia, não se apaga, sai arquivando com justificativa', () => {
    const task = absenceTask(charge, 'id1', 'Explicar ausência', now);
    expect(task.dueAt).toBe(t0 + 3 * HOUR);
    expect(taskPhase(task, now)).toBe('overdue');
    expect(canDelete(task, now).ok).toBe(false);
    expect(archiveOverdue(task, 'curta', now).ok).toBe(false);
    expect(archiveOverdue(task, 'x'.repeat(50), now).ok).toBe(true);
  });

  it('intervalo aberto vence 1 ms antes de agora', () => {
    const task = absenceTask({ ...charge, end: now, open: true }, 'id2', 't', now);
    expect(task.dueAt).toBe(now - 1);
    expect(taskPhase(task, now)).toBe('overdue');
  });
});
