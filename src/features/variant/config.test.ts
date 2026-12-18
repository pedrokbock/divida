import { DEFAULT_VARIANT, parseVariant, VARIANT_FEATURES } from './config';

describe('parseVariant', () => {
  it('aceita as duas variantes', () => {
    expect(parseVariant('pessoal')).toBe('pessoal');
    expect(parseVariant('loja')).toBe('loja');
  });

  it('ausente ou desconhecido vira pessoal', () => {
    expect(DEFAULT_VARIANT).toBe('pessoal');
    expect(parseVariant(undefined)).toBe('pessoal');
    expect(parseVariant('LOJA')).toBe('pessoal');
    expect(parseVariant(42)).toBe('pessoal');
  });
});

describe('VARIANT_FEATURES', () => {
  it('loja: sem Accessibility, sem Reels e Shorts, apagar na hora', () => {
    expect(VARIANT_FEATURES.loja).toEqual({
      accessibility: false,
      contentTargets: false,
      dataWipeDelayMs: 0,
    });
  });

  it('pessoal: com Accessibility e espera de 24h pra apagar', () => {
    expect(VARIANT_FEATURES.pessoal.accessibility).toBe(true);
    expect(VARIANT_FEATURES.pessoal.contentTargets).toBe(true);
    expect(VARIANT_FEATURES.pessoal.dataWipeDelayMs).toBe(24 * 60 * 60 * 1000);
  });

  it('alvo de conteúdo nunca sem Accessibility', () => {
    for (const f of Object.values(VARIANT_FEATURES)) {
      if (f.contentTargets) expect(f.accessibility).toBe(true);
    }
  });
});
