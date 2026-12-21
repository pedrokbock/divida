// Linha da lista de apps: ícone, nome, barra proporcional, tempo e porcentagem.
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Icon } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { formatDuration } from '@/features/report/format';
import { useTheme } from '@/hooks/use-theme';

import { AppIcon } from './app-icon';

export function AppUsageRow({
  label,
  iconUri,
  ms,
  percent,
  onPress,
}: {
  label: string;
  iconUri: string | null;
  ms: number;
  percent: number;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${formatDuration(ms)}, ${percent} por cento`}
      accessibilityHint="Abre o detalhe do app"
      onPress={onPress}
      android_ripple={{ color: theme.surfaceActive }}
      style={styles.row}
    >
      <AppIcon uri={iconUri} label={label} />
      <View style={styles.mid}>
        <View style={styles.head}>
          <AppText variant="bodyMedium" numberOfLines={1} style={styles.name}>
            {label}
          </AppText>
          <AppText variant="bodyMedium">{formatDuration(ms)}</AppText>
        </View>
        <View style={styles.head}>
          <View style={[styles.track, { backgroundColor: theme.surfaceActive }]}>
            <View
              style={[
                styles.fill,
                {
                  backgroundColor: theme.primary,
                  width: `${Math.min(100, Math.max(percent, 2))}%`,
                },
              ]}
            />
          </View>
          <AppText variant="caption" color="textMuted" style={styles.percent}>
            {percent}%
          </AppText>
        </View>
      </View>
      <Icon name="chevron-right" size={20} color={theme.textFaint} />
    </Pressable>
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
  mid: { flex: 1, gap: Space.s2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.s2 },
  name: { flex: 1 },
  track: { flex: 1, height: 6, borderRadius: Radius.full, overflow: 'hidden' },
  fill: { height: 6, borderRadius: Radius.full },
  percent: { width: 40, textAlign: 'right' },
});
