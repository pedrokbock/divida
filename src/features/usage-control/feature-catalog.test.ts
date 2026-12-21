import type { UsageRule } from '@/core/rules-engine';

import {
  NETWORK_CARDS,
  cardSummary,
  countOptions,
  isCoveredByWholeApp,
  isOptionOn,
  usageNote,
  visibleCards,
  visibleOptions,
  withOption,
} from './feature-catalog';

const [instagram, youtube, tiktok, kwai] = NETWORK_CARDS;
const reels = instagram.options[0];

const igReels: UsageRule = {
  packageName: instagram.packageName,
  label: 'Instagram',
  scope: 'short_video',
};
const igWhole: UsageRule = { ...igReels, scope: 'app' };

describe('catálogo de recursos por rede', () => {
  it('a v1 mostra Reels, Shorts, TikTok e Kwai; as outras opções existem mas não aparecem', () => {
    expect(NETWORK_CARDS.map((c) => c.id)).toEqual(['instagram', 'youtube', 'tiktok', 'kwai']);
    expect(visibleOptions(instagram, true).map((o) => o.id)).toEqual(['reels']);
    expect(instagram.options.some((o) => o.status === 'planned')).toBe(true);
    expect(visibleOptions(tiktok, true).map((o) => o.id)).toEqual(['app']);
  });

  it('na loja (sem Accessibility) só ficam TikTok e Kwai', () => {
    expect(visibleCards(false).map((c) => c.id)).toEqual(['tiktok', 'kwai']);
  });

  it('opção ligada pela regra do app; app inteiro cobre o Reels', () => {
    expect(isOptionOn(instagram, reels, [])).toBe(false);
    expect(isOptionOn(instagram, reels, [igReels])).toBe(true);
    expect(isOptionOn(instagram, reels, [igWhole])).toBe(true);
    expect(isCoveredByWholeApp(instagram, reels, [igWhole])).toBe(true);
    expect(isCoveredByWholeApp(instagram, reels, [igReels])).toBe(false);
  });

  it('x de y ativos', () => {
    expect(countOptions([], true)).toEqual({ on: 0, total: 4 });
    expect(countOptions([igReels], true)).toEqual({ on: 1, total: 4 });
    const tik: UsageRule = { packageName: tiktok.packageName, label: 'TikTok', scope: 'app' };
    expect(countOptions([igReels, tik], true)).toEqual({ on: 2, total: 4 });
    expect(countOptions([], false)).toEqual({ on: 0, total: 2 });
  });

  it('ligar põe a regra, desligar tira, e ligar não enfraquece app inteiro', () => {
    expect(withOption([], instagram, reels, true)).toEqual([igReels]);
    expect(withOption([igReels], instagram, reels, false)).toEqual([]);
    expect(withOption([igWhole], instagram, reels, true)).toEqual([igWhole]);
    expect(withOption([igReels], youtube, youtube.options[0], true)).toHaveLength(2);
  });

  it('resumo do cartão', () => {
    expect(cardSummary(instagram, [], true)).toBe('Nada bloqueado');
    expect(cardSummary(instagram, [igReels], true)).toBe('Reels bloqueado');
    expect(cardSummary(instagram, [igWhole], true)).toBe('App inteiro bloqueado');
    expect(cardSummary(kwai, [], true)).toBe('Nada bloqueado');
  });
  it('o tempo gasto hoje: do app inteiro quando dá, e a mensagem honesta nos vídeos curtos', () => {
    const usage = new Map([
      [instagram.packageName, 12 * 60_000],
      [tiktok.packageName, 5 * 60_000],
    ]);
    expect(usageNote(tiktok, tiktok.options[0], usage)).toBe('Hoje no TikTok: 5 min.');
    const reelsNote = usageNote(instagram, reels, usage);
    expect(reelsNote).toContain('Hoje no Instagram todo: 12 min.');
    expect(reelsNote).toContain('não separa o tempo só dos vídeos curtos');
    expect(usageNote(instagram, reels, null)).toBe(
      'O Android mede o app inteiro e não separa o tempo só dos vídeos curtos.',
    );
    expect(usageNote(kwai, kwai.options[0], null)).toBe('Sem leitura do uso de hoje.');
  });
});
