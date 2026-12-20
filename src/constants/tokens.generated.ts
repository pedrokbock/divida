// GERADO por scripts/gen-tokens.mjs a partir de tokens.json. NÃO editar à mão.

/** Paletas por papel (mais os nomes antigos: background, backgroundElement...). */
export const palettes = {
  dark: {
    bg: '#111315',
    surface: '#1B1E21',
    surfaceRaised: '#24282C',
    surfaceSunken: '#0C0D0F',
    surfaceActive: '#2D3237',
    border: '#2A2F34',
    borderStrong: '#454B52',
    text: '#F3F4EF',
    textMuted: '#A5AAB0',
    textFaint: '#6F757C',
    primary: '#D4F35B',
    onPrimary: '#12150A',
    primarySoft: '#252E12',
    primaryInk: '#D4F35B',
    danger: '#FF8A4C',
    onDanger: '#1F0E04',
    dangerSoft: '#2D1D12',
    success: '#8FD14F',
    successSoft: '#1D2A14',
    warning: '#E8B93C',
    warningSoft: '#2D2610',
    info: '#6CB4F2',
    scrim: 'rgba(0,0,0,0.6)',
    background: '#111315',
    backgroundElement: '#1B1E21',
    backgroundSelected: '#2D3237',
    textSecondary: '#A5AAB0',
  },
  light: {
    bg: '#F6F6F2',
    surface: '#FFFFFF',
    surfaceRaised: '#FFFFFF',
    surfaceSunken: '#ECECE6',
    surfaceActive: '#E3E4DC',
    border: '#DEDFD6',
    borderStrong: '#B9BBAE',
    text: '#16181A',
    textMuted: '#585C61',
    textFaint: '#8B8F94',
    primary: '#4A6B00',
    onPrimary: '#FFFFFF',
    primarySoft: '#E6F2BD',
    primaryInk: '#3E5B00',
    danger: '#B04510',
    onDanger: '#FFFFFF',
    dangerSoft: '#FDE9DC',
    success: '#2F7A1F',
    successSoft: '#E4F3D6',
    warning: '#8A6200',
    warningSoft: '#FBF0CC',
    info: '#1F5F9F',
    scrim: 'rgba(20,22,24,0.45)',
    background: '#F6F6F2',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E3E4DC',
    textSecondary: '#585C61',
  },
} as const;

export type PaletteName = keyof typeof palettes;
export type ThemeColor = keyof (typeof palettes)['dark'];
export type Palette = { readonly [K in ThemeColor]: string };

/** Paleta ÚNICA de prioridade (P1 a P4), por tema. */
export const priorityPalettes = {
  dark: {
    '1': '#FF5C63',
    '2': '#FFA83D',
    '3': '#5AA9F0',
    '4': '#8B9198',
  },
  light: {
    '1': '#D1383F',
    '2': '#B86A00',
    '3': '#1F6FBF',
    '4': '#7A7E83',
  },
} as const;

/** 12 cores de projeto/etiqueta, por chave e por tema. */
export const projectPalettes = {
  dark: {
    berry: '#F26BA1',
    red: '#FF6B5E',
    orange: '#FF9B4A',
    yellow: '#E8C547',
    lime: '#A8D94F',
    green: '#52C773',
    teal: '#3FC8B8',
    sky: '#4DB8F5',
    blue: '#6F93FF',
    violet: '#A98BFF',
    magenta: '#D77CF0',
    gray: '#9AA0A6',
  },
  light: {
    berry: '#C2255C',
    red: '#C92A2A',
    orange: '#C2570C',
    yellow: '#8F6A00',
    lime: '#4F7D00',
    green: '#1F7A3E',
    teal: '#0F766E',
    sky: '#0B6FA8',
    blue: '#2F55D4',
    violet: '#6741D9',
    magenta: '#9C36B5',
    gray: '#5F6368',
  },
} as const;
export type ProjectColorKey = keyof (typeof projectPalettes)['dark'];

/** Espaçamento novo (passo de 4). */
export const Space = {
  s1: 4,
  s2: 8,
  s3: 12,
  s4: 16,
  s5: 20,
  s6: 24,
  s8: 32,
  s10: 40,
  s16: 64,
} as const;

/** Espaçamento antigo (Spacing.one, two...), mantido pras telas existentes. */
export const LegacySpacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  full: 999,
} as const;

export const Duration = {
  fast: 120,
  base: 220,
  slow: 320,
  emphasized: 420,
} as const;

/** Nome da fonte por papel. No Android o peso vem do nome. */
export const FontFamily = {
  $comment: 'No Android o peso vem do NOME da fonte, nunca de fontWeight.',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemibold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
  display: 'SpaceGrotesk_700Bold',
  displaySemibold: 'SpaceGrotesk_600SemiBold',
} as const;

/** Escala tipográfica já com a família resolvida. */
export const TypeScale = {
  display: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -0.5,
  },
  titleL: {
    fontFamily: 'Inter_700Bold',
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.4,
  },
  titleM: {
    fontFamily: 'Inter_700Bold',
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.2,
  },
  titleS: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: 0,
  },
  body: {
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: 0,
  },
  bodyMedium: {
    fontFamily: 'Inter_500Medium',
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: 0,
  },
  bodyStrong: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: 0,
  },
  label: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0,
  },
  caption: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0,
  },
  micro: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.2,
  },
} as const;
export type TypeVariant = keyof typeof TypeScale;
