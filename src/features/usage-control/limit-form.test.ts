import type { TimeLimitRule } from '@/core/rules-engine';

import {
  allAppsSelected,
  appTarget,
  buildLimit,
  describeHm,
  featureForLimit,
  emptySelection,
  hmToMs,
  isValidDaily,
  msToHm,
  pickableApps,
  selectionOf,
  toggleAllApps,
  toggleTarget,
} from './limit-form';

const apps = [
  { package: 'com.instagram.android', label: 'Instagram' },
  { package: 'com.zhiliaoapp.musically', label: 'TikTok' },
  { package: 'com.whatsapp', label: 'WhatsApp' },
  { package: 'dev.pedro.divida', label: 'Dívida' },
  { package: 'com.exemplo.jogo', label: 'Álbum de figurinhas' },
];

describe('seleção de alvos', () => {
  it('toca pra marcar e toca de novo pra desmarcar, juntando apps e categorias', () => {
    let s = emptySelection();
    s = toggleTarget(s, appTarget(apps[0], true));
    s = toggleTarget(s, { category: 'game' });
    expect([...s.keys()]).toEqual(['app:com.instagram.android', 'cat:game']);
    s = toggleTarget(s, { category: 'game' });
    expect([...s.keys()]).toEqual(['app:com.instagram.android']);
  });

  it('Instagram entra como só Reels e TikTok como app inteiro; no build da loja, tudo inteiro', () => {
    expect(appTarget(apps[0], true)).toMatchObject({ scope: 'short_video' });
    expect(appTarget(apps[1], true)).toMatchObject({ scope: 'app' });
    expect(appTarget(apps[0], false)).toMatchObject({ scope: 'app' });
  });

  it('a lista esconde os protegidos, filtra pela busca sem acento de maiúscula e ordena', () => {
    expect(pickableApps(apps, '').map((a) => a.label)).toEqual([
      'Álbum de figurinhas',
      'Instagram',
      'TikTok',
      'WhatsApp',
    ]);
    expect(pickableApps(apps, ' insta ').map((a) => a.label)).toEqual(['Instagram']);
  });

  it('Selecionar tudo marca os apps da lista sem os isentos; de novo, desmarca', () => {
    const shown = pickableApps(apps, '');
    const all = toggleAllApps(emptySelection(), shown, true);
    expect([...all.keys()].sort()).toEqual([
      'app:com.exemplo.jogo',
      'app:com.instagram.android',
      'app:com.zhiliaoapp.musically',
    ]);
    expect(allAppsSelected(all, shown)).toBe(true);
    expect(toggleAllApps(all, shown, true).size).toBe(0);
  });

  it('Selecionar tudo sobre uma busca só mexe no que aparece e mantém o resto', () => {
    const base = toggleTarget(emptySelection(), { category: 'video' });
    const shown = pickableApps(apps, 'tik');
    const next = toggleAllApps(base, shown, true);
    expect([...next.keys()]).toEqual(['cat:video', 'app:com.zhiliaoapp.musically']);
  });

  it('um app isento ainda pode ser marcado na mão', () => {
    const s = toggleTarget(emptySelection(), appTarget(apps[2], true));
    expect(s.has('app:com.whatsapp')).toBe(true);
  });
});

describe('tempo em horas e minutos', () => {
  it('converte nos dois sentidos', () => {
    expect(msToHm(90 * 60_000)).toEqual({ hours: 1, minutes: 30 });
    expect(hmToMs({ hours: 0, minutes: 5 })).toBe(300_000);
    expect(msToHm(hmToMs({ hours: 23, minutes: 59 }))).toEqual({ hours: 23, minutes: 59 });
  });

  it('aceita de 1 minuto a 23h59 e recusa zero', () => {
    expect(isValidDaily({ hours: 0, minutes: 0 })).toBe(false);
    expect(isValidDaily({ hours: 0, minutes: 1 })).toBe(true);
    expect(isValidDaily({ hours: 23, minutes: 59 })).toBe(true);
    expect(isValidDaily({ hours: 24, minutes: 0 })).toBe(false);
  });

  it('texto grande', () => {
    expect(describeHm({ hours: 0, minutes: 25 })).toBe('25 min');
    expect(describeHm({ hours: 2, minutes: 0 })).toBe('2 h');
    expect(describeHm({ hours: 1, minutes: 5 })).toBe('1 h 5 min');
  });
});

describe('buildLimit', () => {
  const sel = toggleTarget(emptySelection(), appTarget(apps[0], true));

  it('monta limite novo com id gerado e nome opcional', () => {
    const r = buildLimit({
      editing: null,
      selection: sel,
      hm: { hours: 0, minutes: 30 },
      name: '  Redes  ',
      uniqueId: 'k9',
    });
    expect(r).toEqual({
      ok: true,
      value: {
        id: 'lim:k9',
        name: 'Redes',
        targets: [
          { packageName: 'com.instagram.android', label: 'Instagram', scope: 'short_video' },
        ],
        dailyMs: 30 * 60_000,
      },
    });
  });

  it('trocar o efeito de um app (app inteiro) vale no limite montado', () => {
    const r = buildLimit({
      editing: null,
      selection: sel,
      hm: { hours: 1, minutes: 0 },
      name: '',
      uniqueId: 'k9',
      scopes: { 'app:com.instagram.android': 'app' },
    });
    expect(r.ok && r.value.targets[0]).toMatchObject({ scope: 'app' });
    expect(r.ok && r.value).not.toHaveProperty('name');
  });

  it('editar mantém o id e o nome', () => {
    const original: TimeLimitRule = {
      id: 'cat:game',
      name: 'Jogos',
      targets: [{ category: 'game' }],
      dailyMs: 60 * 60_000,
    };
    const r = buildLimit({
      editing: original,
      selection: selectionOf(original),
      hm: { hours: 0, minutes: 45 },
      name: '',
      uniqueId: 'novo',
    });
    expect(r.ok && r.value).toEqual({ ...original, dailyMs: 45 * 60_000 });
  });

  it('recusa sem alvo e sem tempo', () => {
    expect(
      buildLimit({
        editing: null,
        selection: emptySelection(),
        hm: { hours: 1, minutes: 0 },
        name: '',
        uniqueId: 'a',
      }).ok,
    ).toBe(false);
    expect(
      buildLimit({
        editing: null,
        selection: sel,
        hm: { hours: 0, minutes: 0 },
        name: '',
        uniqueId: 'a',
      }).ok,
    ).toBe(false);
  });
});

describe('featureForLimit', () => {
  it('só vídeo curto pede o recurso de Reels e Shorts; o resto, o de apps', () => {
    const reels: TimeLimitRule = {
      id: 'a',
      targets: [{ packageName: 'com.instagram.android', label: 'Instagram', scope: 'short_video' }],
      dailyMs: 60_000,
    };
    expect(featureForLimit(reels)).toBe('blockShortVideo');
    expect(featureForLimit({ ...reels, targets: [{ category: 'game' }] })).toBe('blockApps');
    expect(
      featureForLimit({
        ...reels,
        targets: [{ packageName: 'com.instagram.android', label: 'Instagram', scope: 'app' }],
      }),
    ).toBe('blockApps');
  });
});
