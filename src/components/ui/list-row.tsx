import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { AppText } from './text';
import { Icon } from './icon';
import { withAlpha } from './ui-logic';

export type ListRowProps = {
  title: string;
  subtitle?: string;
  /** Conteúdo à esquerda (ícone, círculo de conclusão). */
  leading?: ReactNode;
  /** Conteúdo à direita (valor, chip, switch). */
  trailing?: ReactNode;
  /** Mostra a seta `>` quando a linha leva a outra tela. */
  chevron?: boolean;
  onPress?: () => void;
  /** Divisória embaixo, recuada pra alinhar com o texto. */
  divider?: boolean;
  /** Título na cor de perigo (ação destrutiva). */
  destructive?: boolean;
  accessibilityHint?: string;
};

/** Largura reservada ao `leading` pra alinhar texto e divisória (52 = 16 + 36). */
const LEADING_INDENT = 52;

/**
 * Linha de lista com altura mínima 64 (toque bem acima de 48dp). Sem cartão por linha:
 * agrupe várias dentro de um `Card` com `divider`.
 */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  chevron = false,
  onPress,
  divider = false,
  destructive = false,
  accessibilityHint,
}: ListRowProps) {
  const theme = useTheme();
  const content = (
    <>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.texts}>
        <AppText variant="bodyMedium" color={destructive ? 'danger' : 'text'} numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color="textMuted" numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      {chevron ? <Icon name="chevron-right" size={20} color={theme.textFaint} /> : null}
    </>
  );

  return (
    <View>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
          accessibilityHint={accessibilityHint}
          onPress={onPress}
          android_ripple={{ color: withAlpha(theme.text, 0.08) }}
          style={styles.row}
        >
          {content}
        </Pressable>
      ) : (
        <View accessible style={styles.row}>
          {content}
        </View>
      )}
      {divider ? (
        <View
          style={[
            styles.divider,
            { backgroundColor: theme.border, marginLeft: leading ? LEADING_INDENT : Space.s4 },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    paddingHorizontal: Space.s4,
    paddingVertical: Space.s3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.s3,
  },
  leading: { alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, gap: 2 },
  trailing: { alignItems: 'flex-end', justifyContent: 'center' },
  divider: { height: StyleSheet.hairlineWidth },
});
