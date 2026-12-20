import { guardBanner, launchPromptKinds, nextMissing } from './permission-prompt';

const READY = { available: true, serviceRunning: true, missing: [] };

describe('guardBanner', () => {
  it('some quando está tudo certo', () => {
    expect(guardBanner(READY)).toBeNull();
  });

  it('manda pro assistente quando falta permissão, no singular e no plural', () => {
    const one = guardBanner({ ...READY, missing: ['overlay'] });
    expect(one?.target).toBe('/permissoes');
    expect(one?.text).toBe('Falta 1 permissão. Sem ela, o bloqueio não funciona.');
    const two = guardBanner({ ...READY, missing: ['overlay', 'accessibility'] });
    expect(two?.text).toBe('Faltam 2 permissões. Sem elas, o bloqueio não funciona.');
  });

  it('manda pra saúde quando só o serviço está parado', () => {
    const banner = guardBanner({ ...READY, serviceRunning: false });
    expect(banner?.target).toBe('/saude');
    expect(banner?.actionLabel).toBe('Ligar');
  });

  it('permissão faltando vem antes do serviço parado', () => {
    expect(guardBanner({ ...READY, serviceRunning: false, missing: ['overlay'] })?.target).toBe(
      '/permissoes',
    );
  });

  it('avisa quando o módulo nativo não existe', () => {
    expect(guardBanner({ available: false, serviceRunning: false, missing: [] })?.target).toBe(
      '/saude',
    );
  });
});

describe('launchPromptKinds', () => {
  const missing = {
    ...READY,
    missing: ['usageAccess' as const, 'overlay' as const, 'accessibility' as const],
  };

  it('pede só o essencial dos recursos ligados, uma vez por abertura', () => {
    expect(launchPromptKinds(missing, ['blockApps'], false)).toEqual(['usageAccess', 'overlay']);
    expect(launchPromptKinds(missing, ['blockApps', 'blockShortVideo'], false)).toEqual([
      'usageAccess',
      'overlay',
      'accessibility',
    ]);
    expect(launchPromptKinds(missing, ['blockApps'], true)).toEqual([]);
  });

  it('não pede nada se nenhum recurso está ligado', () => {
    expect(launchPromptKinds(missing, [], false)).toEqual([]);
  });

  it('não pede o que já foi concedido', () => {
    expect(launchPromptKinds(READY, ['blockApps'], false)).toEqual([]);
  });

  it('não pede sem o módulo nativo (web, testes, build antigo)', () => {
    expect(
      launchPromptKinds(
        { available: false, serviceRunning: false, missing: ['overlay'] },
        ['blockApps'],
        false,
      ),
    ).toEqual([]);
  });
});

describe('nextMissing', () => {
  const order = ['usageAccess', 'overlay', 'batteryOptimization', 'notifications'] as const;

  it('pega a primeira que falta, na ordem do assistente', () => {
    expect(nextMissing([...order], ['notifications', 'overlay'], [])).toBe('overlay');
  });

  it('pula as que a pessoa deixou pra depois', () => {
    expect(nextMissing([...order], ['notifications', 'overlay'], ['overlay'])).toBe(
      'notifications',
    );
  });

  it('devolve null quando não sobra nenhuma', () => {
    expect(nextMissing([...order], ['overlay'], ['overlay'])).toBeNull();
    expect(nextMissing([...order], [], [])).toBeNull();
  });
});
