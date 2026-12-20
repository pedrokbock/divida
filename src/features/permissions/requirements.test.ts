import {
  essentialFor,
  featuresFromScopes,
  missingFor,
  newlyGranted,
  parseFeatureParam,
  parseKindsParam,
  requestContext,
  toRequest,
} from './requirements';

describe('essentialFor', () => {
  it('acessibilidade só entra com o bloqueio de Reels', () => {
    expect(essentialFor(['blockApps'])).not.toContain('accessibility');
    expect(essentialFor(['blockApps', 'blockShortVideo'])).toContain('accessibility');
  });

  it('a aba Uso só pede acesso ao uso', () => {
    expect(essentialFor(['usageStats'])).toEqual(['usageAccess']);
  });

  it('junta sem repetir, na ordem do assistente', () => {
    expect(essentialFor(['blockShortVideo', 'reminders', 'blockApps'])).toEqual([
      'usageAccess',
      'overlay',
      'notifications',
      'accessibility',
    ]);
  });

  it('sem recurso ligado, não pede nada', () => {
    expect(essentialFor([])).toEqual([]);
  });
});

describe('missingFor', () => {
  it('só as essenciais que faltam; bateria nunca entra', () => {
    expect(missingFor(['blockApps'], ['batteryOptimization', 'overlay', 'accessibility'])).toEqual([
      'overlay',
    ]);
  });
});

describe('featuresFromScopes', () => {
  it('sem regras não liga nada', () => {
    expect(featuresFromScopes([])).toEqual([]);
  });
  it('app inteiro liga só o bloqueio de apps; short_video liga o de Reels também', () => {
    expect(featuresFromScopes(['app'])).toEqual(['blockApps']);
    expect(featuresFromScopes(['app', 'short_video'])).toEqual(['blockApps', 'blockShortVideo']);
  });
});

describe('newlyGranted', () => {
  it('devolve o que saiu da lista de faltando', () => {
    expect(newlyGranted(['usageAccess', 'overlay'], ['overlay'])).toEqual(['usageAccess']);
    expect(newlyGranted(['overlay'], ['overlay'])).toEqual([]);
  });
});

describe('toRequest', () => {
  const all = ['usageAccess', 'overlay', 'accessibility'] as const;
  it('tira o concedido e o que o build não tem', () => {
    expect(toRequest(['accessibility', 'overlay'], ['overlay', 'accessibility'], [...all])).toEqual(
      ['overlay', 'accessibility'],
    );
    expect(toRequest(['accessibility'], ['accessibility'], ['usageAccess', 'overlay'])).toEqual([]);
    expect(toRequest(['overlay'], [], [...all])).toEqual([]);
  });
});

describe('parâmetros da rota', () => {
  it('parseKindsParam ignora lixo e ordena', () => {
    expect(parseKindsParam('overlay,foo,usageAccess')).toEqual(['usageAccess', 'overlay']);
    expect(parseKindsParam(undefined)).toEqual([]);
    expect(parseKindsParam(['overlay', 'accessibility'])).toEqual(['overlay', 'accessibility']);
  });
  it('parseFeatureParam só aceita recurso conhecido', () => {
    expect(parseFeatureParam('blockShortVideo')).toBe('blockShortVideo');
    expect(parseFeatureParam('toString')).toBeNull();
    expect(parseFeatureParam(undefined)).toBeNull();
  });
  it('requestContext explica o recurso', () => {
    expect(requestContext('usageStats')).toContain('aba Uso');
    expect(requestContext(null)).toBeNull();
  });
});
