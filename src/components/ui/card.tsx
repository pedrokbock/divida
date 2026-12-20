import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { withAlpha } from './ui-logic';

export type CardTone = 'danger' | 'success' | 'warning' | 'primary';

export type CardProps = {
  children: ReactNode;
  /** `default` neutro; `tonal` usa o `tone`; `hero` é o destaque do topo (mais respiro). */
  variant?: 'default' | 'tonal' | 'hero';
  /** Cor do cartão tonal/hero. Sem `tone`, fica neutro. */
  tone?: CardTone;
  /** Torna o cartão tocável (vira botão pro leitor de tela). */
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Cartão único do app: superfície, raio 16, borda 1px. Substitui os cartões soltos
 * (avisos, banners, dívida). No escuro o degrau de cor + borda faz o papel da sombra.
 */
export function Card({
  children,
  variant = 'default',
  tone,
  onPress,
  accessibilityLabel,
  style,
}: CardProps) {
  const theme = useTheme();
  const toneColor = tone ? theme[tone] : null;
  const toneSoft = tone && tone !== 'primary' ? theme[`${tone}Soft` as const] : theme.primarySoft;

  const colors =
    variant === 'default' || !toneColor
      ? { bg: theme.surface, border: theme.border }
      : { bg: toneSoft, border: withAlpha(toneColor, 0.4) };

  const box: StyleProp<ViewStyle> = [
    styles.card,
    variant === 'hero' && styles.hero,
    { backgroundColor: colors.bg, borderColor: colors.border },
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        android_ripple={{ color: withAlpha(theme.text, 0.08) }}
        style={box}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View accessibilityLabel={accessibilityLabel} style={box}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Space.s4,
    borderRadius: Radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  hero: { padding: Space.s6, borderRadius: Radius.lg },
});
