import type { CategoryApp, TimeLimitRule } from '@/core/rules-engine';

import { blockState, limitStatuses, type BlockStateInput } from './block-state';

const MIN = 60_000;
const apps: CategoryApp[] = [
  { packageName: 'a.jogo', label: 'Jogo', category: 'game' },
  { packageName: 'b.jogo', label: 'Jogo 2', category: 'game' },
  { packageName: 'com.whatsapp', label: 'WhatsApp', category: 'game' },
];
const games: TimeLimitRule = { id: 'cat:game', targets: [{ category: 'game' }], dailyMs: 60 * MIN };

describe('limitStatuses', () => {
  it('soma só os apps do limite (sem isentos) e calcula restante e barra', () => {
    const usage = new Map([
      ['a.jogo', 20 * MIN],
      ['b.jogo', 10 * MIN],
      ['com.whatsapp', 50 * MIN],
    ]);
    const [s] = limitStatuses({ limits: [games], usage, apps, scheduled: null });
    expect(s.usedMs).toBe(30 * MIN);
    expect(s.leftMs).toBe(30 * MIN);
    expect(s.fraction).toBe(0.5);
    expect(s.exceeded).toBe(false);
    expect(s.packages).toEqual(['a.jogo', 'b.jogo']);
  });

  it('estourou quando o uso chega no limite', () => {
    const usage = new Map([['a.jogo', 60 * MIN]]);
    const [s] = limitStatuses({ limits: [games], usage, apps, scheduled: null });
    expect(s.exceeded).toBe(true);
    expect(s.leftMs).toBe(0);
    expect(s.fraction).toBe(1);
  });

  it('sem leitura de uso não inventa zero: usedMs fica nulo e não estoura', () => {
    const [s] = limitStatuses({ limits: [games], usage: null, apps, scheduled: null });
    expect(s.usedMs).toBeNull();
    expect(s.leftMs).toBeNull();
    expect(s.exceeded).toBe(false);
  });

  it('afrouxamento agendado que tira o limite aparece com a hora', () => {
    const [a, b] = limitStatuses({
      limits: [games, { ...games, id: 'lim:2' }],
      usage: new Map(),
      apps,
      scheduled: { effectiveAt: 999, timeLimits: [{ ...games, id: 'lim:2' }] },
    });
    expect(a.turnsOffAt).toBe(999);
    expect(b.turnsOffAt).toBeNull();
  });
});

describe('blockState', () => {
  const base: BlockStateInput = {
    usageRules: [],
    contractRules: [],
    categoryRules: [],
    limits: [],
    features: { on: 0, total: 4 },
    overdueCount: 0,
    categoryTotal: 5,
  };

  it('sem nada ligado: nenhum bloqueio ativo', () => {
    const s = blockState(base);
    expect(s.active).toBe(false);
    expect(s.title).toBe('Nenhum bloqueio ativo');
    expect(s.debtLine).toBe('Sem dívida: nenhuma tarefa atrasada.');
  });

  it('conta regras ligadas de recursos, categorias e limites', () => {
    const limits = limitStatuses({ limits: [games], usage: new Map(), apps, scheduled: null });
    const s = blockState({
      ...base,
      usageRules: [
        { packageName: 'com.instagram.android', label: 'Instagram', scope: 'short_video' },
      ],
      features: { on: 1, total: 4 },
      categoryRules: [{ category: 'game', when: 'always' }],
      limits,
    });
    expect(s.active).toBe(true);
    expect(s.subtitle).toBe('3 de 10 regras ativas');
    expect(s.lockedNow).toEqual(['Instagram (sempre)', 'Jogos (sempre)']);
  });

  it('a dívida só tranca quando há tarefa atrasada', () => {
    const rule = {
      packageName: 'com.zhiliaoapp.musically',
      label: 'TikTok',
      scope: 'app' as const,
      when: 'debt' as const,
    };
    expect(blockState({ ...base, contractRules: [rule] }).lockedNow).toEqual([]);
    const s = blockState({ ...base, contractRules: [rule], overdueCount: 2 });
    expect(s.lockedNow).toEqual(['TikTok (dívida)']);
    expect(s.debtLine).toBe('Dívida: 2 tarefas atrasadas.');
  });

  it('limite estourado entra no que está travado', () => {
    const limits = limitStatuses({
      limits: [games],
      usage: new Map([['a.jogo', 61 * MIN]]),
      apps,
      scheduled: null,
    });
    expect(blockState({ ...base, limits }).lockedNow).toEqual(['Jogos (limite de hoje)']);
  });
});
