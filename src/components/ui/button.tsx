import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { AppText } from './text';
import { Icon } from './icon';
import type { IconName } from './icon-map';
import { BUTTON_HEIGHT, buttonSlop, withAlpha, type ButtonSize } from './ui-logic';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** lg 52 (rodapé de folha/formulário), md 44, sm 36. Padrão `lg`. */
  size?: ButtonSize;
  /** Ícone antes do rótulo. */
  icon?: IconName;
  disabled?: boolean;
  /** Mostra o indicador SEM mudar o tamanho do botão e bloqueia novos toques. */
  loading?: boolean;
  /** Ocupa a largura toda. Padrão false. */
  fullWidth?: boolean;
  accessibilityHint?: string;
};

/**
 * Botão em pílula. A área de toque chega a 48dp nos tamanhos menores (hitSlop), o
 * ripple e a escala 0,98 dão resposta ao toque. Mesma API do Button antigo
 * (`label`, `onPress`, `variant`) mais `size`, `icon` e `fullWidth`.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  disabled = false,
  loading = false,
  fullWidth = false,
  accessibilityHint,
}: ButtonProps) {
  const theme = useTheme();
  const inactive = disabled || loading;
  const slop = buttonSlop(size);

  const palette = {
    primary: { bg: theme.primary, fg: theme.onPrimary, border: theme.primary },
    secondary: { bg: 'transparent', fg: theme.text, border: theme.borderStrong },
    danger: { bg: theme.danger, fg: theme.onDanger, border: theme.danger },
    ghost: { bg: 'transparent', fg: theme.primaryInk, border: 'transparent' },
  }[variant];
  const ripple = withAlpha(
    variant === 'primary' || variant === 'danger' ? '#000000' : theme.text,
    0.12,
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      hitSlop={{ top: slop, bottom: slop, left: slop, right: slop }}
      android_ripple={{ color: ripple, foreground: true }}
      style={({ pressed }) => [
        styles.base,
        {
          height: BUTTON_HEIGHT[size],
          backgroundColor: palette.bg,
          borderColor: palette.border,
          opacity: disabled ? 0.45 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        fullWidth ? styles.full : styles.auto,
      ]}
    >
      <View style={[styles.content, loading && styles.hidden]}>
        {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 20} color={palette.fg} /> : null}
        <AppText
          variant={size === 'sm' ? 'label' : 'bodyStrong'}
          style={{ color: palette.fg, textAlign: 'center' }}
          numberOfLines={1}
        >
          {label}
        </AppText>
      </View>
      {loading ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <View style={styles.spinner}>
            <ActivityIndicator color={palette.fg} />
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minWidth: 64,
    paddingHorizontal: Space.s5,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  full: { alignSelf: 'stretch' },
  auto: { alignSelf: 'flex-start' },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Space.s2 },
  hidden: { opacity: 0 },
  spinner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
