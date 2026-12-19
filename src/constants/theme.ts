/**
 * Cores, fontes e espaçamentos do app.
 * As chaves antigas (text, background, backgroundElement, backgroundSelected,
 * textSecondary) continuam: outras telas usam.
 */

import '@/global.css';

import { Platform } from 'react-native';

/**
 * Direção visual A, Grafite (decidida em 19/12/2026): escura, verde-lima pra
 * ação e laranja só pra dívida. O app é sempre escuro: claro e escuro usam a
 * mesma paleta (as telas continuam pedindo pelo esquema, sem mudar nada nelas).
 */
const grafite = {
  text: '#F2F2EE',
  background: '#0E0F11',
  /** Cartões e campos. */
  backgroundElement: '#1A1C1F',
  backgroundSelected: '#2E3136',
  textSecondary: '#8C9096',
  border: '#2A2D31',
  /** Ação principal (botões, links): verde-lima. */
  primary: '#D4F35B',
  onPrimary: '#0E0F11',
  /** Dívida, atraso, ação destrutiva: laranja. */
  danger: '#FF8A4C',
  onDanger: '#1A0E06',
  dangerSoft: '#2A1E14',
  /** Atenção (rascunho, permissão faltando). */
  warning: '#F2C14E',
  warningSoft: '#2B2410',
  /** Concluído, tudo certo. */
  success: '#B9DB4A',
  successSoft: '#1C2412',
} as const;

export const Colors = {
  light: grafite,
  dark: grafite,
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

/**
 * Fonte dos títulos (Space Grotesk, carregada no _layout raiz). O texto corrido
 * fica na fonte do sistema (Roboto no Android), que combina com ela.
 */
export const DisplayFont = {
  semibold: 'SpaceGrotesk_600SemiBold',
  bold: 'SpaceGrotesk_700Bold',
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
