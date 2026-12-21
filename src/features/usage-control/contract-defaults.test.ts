import { signingRules } from './contract-defaults';

describe('signingRules', () => {
  it('mantém só os apps instalados', () => {
    const rules = signingRules(true, ['com.zhiliaoapp.musically', 'com.instagram.android']);
    expect(rules.map((r) => r.packageName).sort()).toEqual([
      'com.instagram.android',
      'com.zhiliaoapp.musically',
    ]);
    expect(rules.every((r) => r.when === 'debt')).toBe(true);
  });

  it('leitura vazia ou nenhum instalado mantém a lista padrão', () => {
    expect(signingRules(true, []).length).toBeGreaterThan(0);
    expect(signingRules(true, ['com.outro']).length).toBeGreaterThan(0);
  });

  it('na loja não tem Reels nem Shorts', () => {
    const rules = signingRules(false, []);
    expect(rules.every((r) => r.scope === 'app')).toBe(true);
  });
});
