/**
 * Cores, fontes e espaçamentos do app, nos modos claro e escuro.
 * As chaves antigas (text, background, backgroundElement, backgroundSelected,
 * textSecondary) continuam: outras telas usam.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
    border: '#D9D9E0',
    /** Ação principal (botões, links). */
    primary: '#2F5BD3',
    onPrimary: '#ffffff',
    /** Dívida, atraso, ação destrutiva. */
    danger: '#C62828',
    dangerSoft: '#FDECEC',
    /** Atenção (rascunho, permissão faltando). */
    warning: '#8A5A00',
    warningSoft: '#FFF4D6',
    /** Concluído, tudo certo. */
    success: '#1E7D3A',
    successSoft: '#E5F5EA',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
    border: '#3A3D42',
    primary: '#7C9CFF',
    onPrimary: '#0B1530',
    danger: '#FF7070',
    dangerSoft: '#3A1414',
    warning: '#F2C14E',
    warningSoft: '#3A2E0F',
    success: '#5CCB7F',
    successSoft: '#123222',
  },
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
