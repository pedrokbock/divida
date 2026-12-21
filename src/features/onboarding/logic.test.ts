import { filledSegments, nextStepIndex, onboardingSteps, shouldShowOnboarding } from './logic';

describe('shouldShowOnboarding', () => {
  it('abre na primeira vez (sem marca)', () => {
    expect(shouldShowOnboarding(null)).toBe(true);
  });
  it('não abre depois de concluído ou pulado', () => {
    expect(shouldShowOnboarding('1')).toBe(false);
  });
  it('valor estranho conta como não concluído', () => {
    expect(shouldShowOnboarding('')).toBe(true);
  });
});

describe('onboardingSteps', () => {
  const ids = (n: boolean, m: Parameters<typeof onboardingSteps>[1]) =>
    onboardingSteps(n, m).map((s) => s.id);

  it('sem módulo nativo só explica', () => {
    expect(ids(false, ['usageAccess'])).toEqual(['debt', 'contract']);
  });
  it('com tudo a pedir, tem 4 passos na ordem', () => {
    expect(ids(true, ['usageAccess', 'overlay', 'notifications', 'accessibility'])).toEqual([
      'debt',
      'contract',
      'blocking',
      'reminders',
    ]);
  });
  it('pula o pedido de quem já concedeu', () => {
    expect(ids(true, ['notifications'])).toEqual(['debt', 'contract', 'reminders']);
    expect(ids(true, [])).toEqual(['debt', 'contract']);
  });
  it('bateria sozinha não gera passo (é só recomendada)', () => {
    expect(ids(true, ['batteryOptimization'])).toEqual(['debt', 'contract']);
  });
});

describe('barra e navegação', () => {
  it('preenche até o passo atual', () => {
    expect(filledSegments(0, 4)).toBe(1);
    expect(filledSegments(3, 4)).toBe(4);
    expect(filledSegments(9, 4)).toBe(4);
    expect(filledSegments(0, 0)).toBe(0);
  });
  it('avança e termina no último', () => {
    expect(nextStepIndex(0, 4)).toBe(1);
    expect(nextStepIndex(3, 4)).toBeNull();
  });
});
