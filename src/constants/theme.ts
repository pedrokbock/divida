/**
 * Cores, fontes e espaçamentos do app.
 * As chaves antigas (text, background, backgroundElement, backgroundSelected,
 * textSecondary) continuam: outras telas usam.
 */

import '@/global.css';

import { Platform } from 'react-native';

import {
  Duration,
  FontFamily,
  LegacySpacing,
  priorityPalettes,
  palettes,
  projectPalettes,
  Radius,
  Space,
  TypeScale,
  type ProjectColorKey,
  type TypeVariant,
} from './tokens.generated';

/**
 * Design system Grafite 2. Os valores vêm de `tokens.json` (via `npm run tokens`,
 * arquivo `tokens.generated.ts`): não escreva cor nem medida solta aqui.
 *
 * O app continua FIXO no escuro: `Colors.light` e `Colors.dark` apontam pra mesma
 * paleta escura. A paleta clara já está pronta em `Themes.light`; pra ligar o tema
 * claro, troque `Colors.light` por `Themes.light` e `userInterfaceStyle` no app.json.
 */
export const Themes = palettes;

export const Colors = {
  light: palettes.dark,
  dark: palettes.dark,
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** Paleta única de prioridade. P1 coral, P2 âmbar, P3 azul, P4 cinza neutro. */
export const PriorityColors = priorityPalettes.dark;
export const ProjectColors = projectPalettes.dark;

export { Duration, FontFamily, Radius, Space, TypeScale };
export type { ProjectColorKey, TypeVariant };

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

/** Espaçamento antigo (one, two...). Código novo usa `Space` (s1, s2...). */
export const Spacing = LegacySpacing;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
