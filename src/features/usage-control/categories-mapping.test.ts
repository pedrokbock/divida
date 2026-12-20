import { buildEntries, planSync, rowsToCategoryApps, type CategoryRow } from './categories-mapping';
import { withCategoryRule } from './categories';

jest.mock('@/data/app-categories-repo', () => ({}));
jest.mock('@/data/db', () => ({ db: {} }));
jest.mock('@/features/contract', () => ({}));
jest.mock('@/features/guard/native', () => ({ guardNative: {} }));
jest.mock('@/features/tasks', () => ({ refreshGuardSnapshot: jest.fn() }));
jest.mock('drizzle-orm/expo-sqlite', () => ({ useLiveQuery: jest.fn() }));

const row = (pkg: string, android: number | null, manual: string | null = null): CategoryRow => ({
  package: pkg,
  androidCategory: android,
  manualCategory: manual,
});

describe('buildEntries', () => {
  it('usa a categoria do Android e a correção manual vence', () => {
    const entries = buildEntries(
      [
        { package: 'com.jogo', label: 'Jogo', category: 0 },
        { package: 'com.app', label: 'Ajuda', category: 0 },
        { package: 'com.vazio', label: 'Vazio', category: -1 },
      ],
      [row('com.app', 0, 'productivity')],
    );
    const by = Object.fromEntries(entries.map((e) => [e.packageName, e]));
    expect(by['com.jogo'].category).toBe('game');
    expect(by['com.app']).toMatchObject({
      category: 'productivity',
      manualCategory: 'productivity',
    });
    expect(by['com.vazio']).toMatchObject({ category: 'other', androidCategory: null });
  });

  it('marca os isentos e ordena por nome', () => {
    const entries = buildEntries(
      [
        { package: 'com.nu.production', label: 'Nubank', category: 0 },
        { package: 'com.a', label: 'Avião', category: 0 },
        { package: 'com.mapa', label: 'Mapa', category: 6 },
      ],
      [],
    );
    expect(entries.map((e) => e.label)).toEqual(['Avião', 'Mapa', 'Nubank']);
    expect(entries.filter((e) => e.exempt).map((e) => e.packageName)).toEqual([
      'com.mapa',
      'com.nu.production',
    ]);
  });

  it('manual inválido no banco é ignorado', () => {
    const [e] = buildEntries(
      [{ package: 'com.x', label: 'X', category: 4 }],
      [row('com.x', 4, 'zzz')],
    );
    expect(e.category).toBe('social');
    expect(e.manualCategory).toBeNull();
  });
});

describe('rowsToCategoryApps', () => {
  it('categoria efetiva e isento por linha', () => {
    const apps = rowsToCategoryApps([row('com.a', 0), row('com.b', 0, 'social'), row('com.c', 6)]);
    expect(apps.map((a) => [a.packageName, a.category, a.exempt])).toEqual([
      ['com.a', 'game', false],
      ['com.b', 'social', false],
      ['com.c', 'other', true],
    ]);
  });
});

describe('planSync', () => {
  it('grava só o que mudou e apaga sumidos sem correção manual', () => {
    const plan = planSync(
      [
        { package: 'com.igual', category: 0 },
        { package: 'com.mudou', category: 2 },
        { package: 'com.novo', category: -1 },
      ],
      [
        row('com.igual', 0),
        row('com.mudou', 0),
        row('com.sumiu', 0),
        row('com.sumiu.manual', 0, 'game'),
      ],
    );
    expect(plan.upserts).toEqual([
      { packageName: 'com.mudou', androidCategory: 2 },
      { packageName: 'com.novo', androidCategory: null },
    ]);
    expect(plan.deletes).toEqual(['com.sumiu']);
  });
});

describe('withCategoryRule', () => {
  it('põe, troca e tira a regra de uma categoria', () => {
    const one = withCategoryRule([], 'game', 'always');
    expect(one).toEqual([{ category: 'game', when: 'always' }]);
    const two = withCategoryRule(one, 'game', 'debt');
    expect(two).toEqual([{ category: 'game', when: 'debt' }]);
    expect(withCategoryRule(two, 'game', null)).toEqual([]);
  });
});
