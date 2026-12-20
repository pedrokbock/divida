import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { TypeScale, type ThemeColor, type TypeVariant } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type AppTextProps = RNTextProps & {
  /** Estilo da escala tipográfica (tokens.json). Padrão `body`. */
  variant?: TypeVariant;
  /** Papel de cor do tema. Padrão `text`. */
  color?: ThemeColor;
};

/**
 * Texto do app. Resolve fonte, tamanho e entrelinha pela escala, respeita a fonte do
 * sistema (limita a 1,3x pra não quebrar linhas e chips). Nunca use `fontWeight` num
 * Text: no Android o peso vem do nome da fonte, já escolhido pela variante.
 */
export function AppText({
  variant = 'body',
  color = 'text',
  style,
  maxFontSizeMultiplier = 1.3,
  ...rest
}: AppTextProps) {
  const theme = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[TypeScale[variant], { color: theme[color] }, style]}
      {...rest}
    />
  );
}
