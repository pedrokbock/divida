// Cartão de estado no topo da aba Bloqueio: "Bloqueio ativo, X de Y regras", a dívida
// de agora e o que está travado neste momento.
import { StyleSheet, View } from 'react-native';

import { AppText, Card, Chip, Icon } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { BlockState } from './block-state';

export function StateCard({ state, hasDebt }: { state: BlockState; hasDebt: boolean }) {
  const theme = useTheme();
  const locked = state.lockedNow;
  return (
    <Card
      variant={state.active ? 'tonal' : 'default'}
      tone={state.active ? 'primary' : undefined}
      accessibilityLabel={`${state.title}. ${state.subtitle}. ${state.debtLine}`}
      style={styles.card}
    >
      <View style={styles.head}>
        <View
          style={[
            styles.badge,
            { backgroundColor: state.active ? theme.primary : theme.surfaceActive },
          ]}
        >
          <Icon
            name={state.active ? 'shield-check' : 'shield'}
            size={26}
            color={state.active ? theme.onPrimary : theme.textMuted}
          />
        </View>
        <View style={styles.flex}>
          <AppText variant="titleM">{state.title}</AppText>
          <AppText variant="body" color="textMuted">
            {state.subtitle}
          </AppText>
        </View>
      </View>

      <AppText variant="bodyMedium" color={hasDebt ? 'danger' : 'textMuted'}>
        {state.debtLine}
      </AppText>

      <View style={styles.locked}>
        <AppText variant="label" color="textMuted">
          Trancado agora
        </AppText>
        {locked.length === 0 ? (
          <AppText variant="caption" color="textMuted">
            Nada trancado neste momento.
          </AppText>
        ) : (
          <View style={styles.chips}>
            {locked.slice(0, 8).map((label) => (
              <Chip key={label} label={label} icon="lock" tint={theme.danger} />
            ))}
            {locked.length > 8 ? <Chip label={`+${locked.length - 8}`} /> : null}
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Space.s3 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.s3 },
  flex: { flex: 1 },
  badge: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locked: { gap: Space.s1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.s2 },
});
