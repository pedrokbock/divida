// Bloqueio por categoria (ADR 0015): categoria efetiva, correção manual, isentos e expansão.
import {
  ANDROID_CATEGORY,
  categoryFromAndroid,
  effectiveCategory,
  expandCategoryRules,
  isCategoryExempt,
  loosensCategoryRules,
  normalizeCategoryRules,
  type CategoryApp,
} from './index';

describe('categoryFromAndroid', () => {
  it('mapeia jogo, vídeo, social e produtividade; o resto o Android não ajuda', () => {
    expect(categoryFromAndroid(ANDROID_CATEGORY.game)).toBe('game');
    expect(categoryFromAndroid(ANDROID_CATEGORY.video)).toBe('video');
    expect(categoryFromAndroid(ANDROID_CATEGORY.social)).toBe('social');
    expect(categoryFromAndroid(ANDROID_CATEGORY.productivity)).toBe('productivity');
    expect(categoryFromAndroid(ANDROID_CATEGORY.news)).toBeNull();
    expect(categoryFromAndroid(ANDROID_CATEGORY.maps)).toBeNull();
    expect(categoryFromAndroid(-1)).toBeNull();
    expect(categoryFromAndroid(undefined)).toBeNull();
  });
});

describe('effectiveCategory', () => {
  it('a correção manual vence a do Android', () => {
    expect(effectiveCategory('com.x', ANDROID_CATEGORY.game, 'productivity')).toBe('productivity');
  });
  it('sem manual vale a do Android', () => {
    expect(effectiveCategory('com.x', ANDROID_CATEGORY.social, null)).toBe('social');
  });
  it('sem nada, pacote conhecido ajuda e o resto é "outros"', () => {
    expect(effectiveCategory('com.instagram.android', -1, null)).toBe('social');
    expect(effectiveCategory('com.desconhecido', null, null)).toBe('other');
  });
  it('manual inválido é ignorado', () => {
    expect(effectiveCategory('com.x', ANDROID_CATEGORY.game, 'bobagem' as never)).toBe('game');
  });
});

describe('isentos', () => {
  it('banco, mensagem, WhatsApp, telefone, próprio app e mapas', () => {
    for (const p of [
      'com.nu.production',
      'com.google.android.apps.messaging',
      'com.whatsapp',
      'com.google.android.dialer',
      'dev.pedro.divida',
      'com.android.settings',
    ]) {
      expect(isCategoryExempt(p)).toBe(true);
    }
    expect(isCategoryExempt('com.qualquer.mapa', ANDROID_CATEGORY.maps)).toBe(true);
    expect(isCategoryExempt('com.exemplo.jogo', ANDROID_CATEGORY.game)).toBe(false);
  });

  it('isento ganha mesmo com correção manual pra categoria travada', () => {
    const apps: CategoryApp[] = [
      {
        packageName: 'com.nu.production',
        category: effectiveCategory('com.nu.production', 0, 'game'),
      },
      { packageName: 'com.exemplo.jogo', category: 'game' },
    ];
    const out = expandCategoryRules([{ category: 'game', when: 'always' }], apps);
    expect(out.map((r) => r.packageName)).toEqual(['com.exemplo.jogo']);
  });
});

describe('expandCategoryRules', () => {
  const apps: CategoryApp[] = [
    { packageName: 'com.exemplo.jogo', category: 'game' },
    { packageName: 'com.instagram.android', category: 'social' },
    { packageName: 'com.google.android.youtube', category: 'video' },
    { packageName: 'com.kwai.video', category: 'video' },
  ];

  it('app inteiro, menos Instagram e YouTube, que só perdem o vídeo curto', () => {
    const out = expandCategoryRules(
      [
        { category: 'social', when: 'always' },
        { category: 'video', when: 'debt' },
        { category: 'game', when: 'debt' },
      ],
      apps,
    );
    const byPkg = Object.fromEntries(out.map((r) => [r.packageName, r]));
    expect(byPkg['com.instagram.android']).toMatchObject({ scope: 'short_video', when: 'always' });
    expect(byPkg['com.google.android.youtube']).toMatchObject({
      scope: 'short_video',
      when: 'debt',
    });
    expect(byPkg['com.kwai.video']).toMatchObject({ scope: 'app', when: 'debt' });
    expect(byPkg['com.exemplo.jogo']).toMatchObject({ scope: 'app', when: 'debt' });
  });

  it('categoria sem regra não entra', () => {
    expect(expandCategoryRules([{ category: 'productivity', when: 'always' }], apps)).toEqual([]);
  });

  it('saída em ordem de pacote e usa o nome quando há', () => {
    const out = expandCategoryRules(
      [{ category: 'game', when: 'always' }],
      [
        { packageName: 'b', label: 'B', category: 'game' },
        { packageName: 'a', category: 'game' },
      ],
    );
    expect(out.map((r) => [r.packageName, r.label])).toEqual([
      ['a', 'a'],
      ['b', 'B'],
    ]);
  });
});

describe('normalizeCategoryRules e rigidez', () => {
  it('ordena, recusa repetida e inválida', () => {
    const ok = normalizeCategoryRules([
      { category: 'social', when: 'debt' },
      { category: 'game', when: 'always' },
    ]);
    expect(ok.ok && ok.value.map((r) => r.category)).toEqual(['game', 'social']);
    expect(
      normalizeCategoryRules([
        { category: 'game', when: 'debt' },
        { category: 'game', when: 'always' },
      ]).ok,
    ).toBe(false);
    expect(normalizeCategoryRules([{ category: 'x' as never, when: 'debt' }]).ok).toBe(false);
  });

  it('afrouxar é tirar categoria ou trocar "sempre" por "com dívida"', () => {
    const cur = [{ category: 'game' as const, when: 'always' as const }];
    expect(loosensCategoryRules(cur, [])).toBe(true);
    expect(loosensCategoryRules(cur, [{ category: 'game', when: 'debt' }])).toBe(true);
    expect(loosensCategoryRules([{ category: 'game', when: 'debt' }], cur)).toBe(false);
    expect(loosensCategoryRules(cur, [...cur, { category: 'social', when: 'debt' }])).toBe(false);
  });
});
