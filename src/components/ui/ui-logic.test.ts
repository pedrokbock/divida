import { palettes, priorityPalettes } from '@/constants/tokens.generated';

import {
  blend,
  buttonSlop,
  checkLabel,
  checkVisual,
  clampSheetOffset,
  contrastRatio,
  MIN_TOUCH,
  nextFabVisible,
  shouldCloseSheet,
  touchSlop,
  withAlpha,
} from './ui-logic';

describe('toque', () => {
  it('dá folga pra chegar a 48dp', () => {
    expect(touchSlop(28)).toBe(10);
    expect(touchSlop(36)).toBe(6);
    expect(touchSlop(56)).toBe(0);
    expect(28 + 2 * touchSlop(28)).toBeGreaterThanOrEqual(MIN_TOUCH);
  });
  it('botões menores que 48 ganham folga', () => {
    expect(buttonSlop('lg')).toBe(0);
    expect(44 + 2 * buttonSlop('md')).toBeGreaterThanOrEqual(MIN_TOUCH);
    expect(36 + 2 * buttonSlop('sm')).toBeGreaterThanOrEqual(MIN_TOUCH);
  });
});

describe('cores', () => {
  it('withAlpha acrescenta o canal alfa', () => {
    expect(withAlpha('#FF5C63', 0.14)).toBe('#FF5C6324');
    expect(withAlpha('#FF5C63', 2)).toBe('#FF5C63FF');
  });
  it('blend mistura com o fundo', () => {
    expect(blend('#FFFFFF', '#000000', 0.5)).toBe('#808080');
  });
  it('contraste conhecido: preto sobre branco = 21', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
  });
});

describe('contraste da paleta (WCAG)', () => {
  for (const mode of ['dark', 'light'] as const) {
    const p = palettes[mode];
    it(`${mode}: texto e secundário passam AA nos fundos`, () => {
      for (const bg of [p.bg, p.surface, p.surfaceRaised, p.surfaceActive]) {
        expect(contrastRatio(p.text, bg)).toBeGreaterThanOrEqual(7);
        expect(contrastRatio(p.textMuted, bg)).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`${mode}: desativado passa 3:1 no fundo e no cartão`, () => {
      expect(contrastRatio(p.textFaint, p.bg)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(p.textFaint, p.surface)).toBeGreaterThanOrEqual(3);
    });
    it(`${mode}: botões e estados passam 4.5:1`, () => {
      expect(contrastRatio(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.onDanger, p.danger)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.primaryInk, p.primarySoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.danger, p.dangerSoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.success, p.successSoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.warning, p.warningSoft)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${mode}: cartão se distingue do fundo (degrau + borda)`, () => {
      expect(contrastRatio(p.surface, p.bg)).toBeGreaterThanOrEqual(1.05);
      expect(contrastRatio(p.border, p.bg)).toBeGreaterThanOrEqual(1.1);
    });
    it(`${mode}: P1 a P3 legíveis sobre o cartão (3:1, ícone/borda)`, () => {
      for (const n of [1, 2, 3] as const) {
        expect(contrastRatio(priorityPalettes[mode][n], p.surface)).toBeGreaterThanOrEqual(3);
      }
    });
  }
});

describe('folha inferior', () => {
  it('fecha com arrasto > 35% da altura', () => {
    expect(shouldCloseSheet(200, 0, 500)).toBe(true);
    expect(shouldCloseSheet(100, 0, 500)).toBe(false);
  });
  it('fecha com velocidade alta mesmo com pouco arrasto', () => {
    expect(shouldCloseSheet(20, 900, 500)).toBe(true);
    expect(shouldCloseSheet(20, 700, 500)).toBe(false);
  });
  it('sem altura medida, só a velocidade fecha', () => {
    expect(shouldCloseSheet(999, 0, 0)).toBe(false);
  });
  it('não deixa subir acima do topo', () => {
    expect(clampSheetOffset(-30)).toBe(0);
    expect(clampSheetOffset(30)).toBe(30);
  });
});

describe('círculo de conclusão', () => {
  const colors = {
    priority: { 1: '#FF5C63', 2: '#FFA83D', 3: '#5AA9F0', 4: '#8B9198' } as const,
    borderStrong: '#454B52',
    success: '#8FD14F',
  };
  it('P1 aberto: borda na cor e fundo a 14%', () => {
    expect(checkVisual(1, false, colors)).toEqual({ ring: '#FF5C63', fill: '#FF5C6324' });
  });
  it('P4 aberto: borda neutra e sem fundo', () => {
    expect(checkVisual(4, false, colors)).toEqual({ ring: '#454B52', fill: null });
  });
  it('concluído: tudo de sucesso, em qualquer prioridade', () => {
    expect(checkVisual(2, true, colors)).toEqual({ ring: '#8FD14F', fill: '#8FD14F' });
  });
  it('rótulos de acessibilidade', () => {
    expect(checkLabel('Pagar luz', false, false)).toBe('Concluir Pagar luz');
    expect(checkLabel('Pagar luz', true, false)).toContain('concluída');
    expect(checkLabel('Pagar luz', false, true)).toContain('não pode');
  });
});

describe('FAB ao rolar', () => {
  it('some descendo, volta subindo, ignora tremida', () => {
    expect(nextFabVisible(100, 160, true)).toBe(false);
    expect(nextFabVisible(160, 120, false)).toBe(true);
    expect(nextFabVisible(100, 103, true)).toBe(true);
    expect(nextFabVisible(100, 103, false)).toBe(false);
  });
  it('no topo sempre aparece', () => {
    expect(nextFabVisible(50, 0, false)).toBe(true);
  });
});
