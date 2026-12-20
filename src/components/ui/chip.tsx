import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { AppText } from './text';
import { Icon } from './icon';
import type { IconName } from './icon-map';
import { touchSlop, withAlpha } from './ui-logic';

export type ChipProps = {
  label: string;
  icon?: IconName;
  /** Cor do texto/ícone (hex). Com `tint`, o fundo é essa cor a 16%. Sem ela, neutro. */
  tint?: string;
};

/** Chip de leitura (selo): altura 24, texto micro. Não é tocável. */
export function Chip({ label, icon, tint }: ChipProps) {
  const theme = useTheme();
  const fg = tint ?? theme.textMuted;
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[styles.chip, { backgroundColor: tint ? withAlpha(tint, 0.16) : theme.surfaceActive }]}
    >
      {icon ? <Icon name={icon} size={12} color={fg} /> : null}
      <AppText variant="micro" style={{ color: fg }} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

export type FilterChipProps = {
  label: string;
  onPress: () => void;
  /** Ligado: fundo `primarySoft`, borda e texto na cor primária. */
  selected?: boolean;
  icon?: IconName;
  disabled?: boolean;
};

/** Chip de ação/filtro (Prazo, Prioridade...): altura 36, toque de 48dp via hitSlop. */
export function FilterChip({ label, onPress, selected = false, icon, disabled }: FilterChipProps) {
  const theme = useTheme();
  const slop = touchSlop(36);
  const fg = selected ? theme.primaryInk : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={{ top: slop, bottom: slop, left: 4, right: 4 }}
      android_ripple={{ color: withAlpha(theme.text, 0.1) }}
      style={[
        styles.filter,
        {
          backgroundColor: selected ? theme.primarySoft : 'transparent',
          borderColor: selected ? theme.primary : theme.borderStrong,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <AppText variant="label" style={{ color: fg }} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 24,
    paddingHorizontal: Space.s2,
    borderRadius: Radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Space.s1,
  },
  filter: {
    height: 36,
    paddingHorizontal: Space.s3,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Space.s2,
    overflow: 'hidden',
  },
});
