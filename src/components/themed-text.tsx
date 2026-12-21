import { Text, type TextProps } from 'react-native';

import { TypeScale, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

/** Variante da escala nova para cada `type` antigo (sem fontWeight: o peso vem da fonte). */
const VARIANT = {
  default: TypeScale.body,
  title: TypeScale.titleL,
  small: TypeScale.caption,
  smallBold: TypeScale.label,
  subtitle: TypeScale.titleM,
  link: TypeScale.label,
  linkPrimary: TypeScale.label,
  code: TypeScale.caption,
} as const;

/** Texto antigo, agora sobre a escala tipográfica nova. Prefira `AppText` em código novo. */
export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const color = theme[themeColor ?? (type === 'linkPrimary' ? 'primaryInk' : 'text')];
  return <Text maxFontSizeMultiplier={1.3} style={[{ color }, VARIANT[type], style]} {...rest} />;
}
