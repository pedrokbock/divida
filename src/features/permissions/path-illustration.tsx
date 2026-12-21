import { StyleSheet, View } from 'react-native';

import { AppText, Icon } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Ilustração própria do caminho dos menus: uma pilha de "telas" do Android, da
 * primeira à última, cada uma um nível dentro da anterior. A última mostra o
 * item do Dívida com a chave. Só View e Text, sem imagem.
 */
export function PathIllustration({ trail, granted }: { trail: string[]; granted: boolean }) {
  const theme = useTheme();
  const last = trail.length - 1;

  return (
    <View
      accessible
      accessibilityLabel={`Caminho nos menus: ${trail.join(', depois ')}.`}
      style={[styles.frame, { backgroundColor: theme.bg, borderColor: theme.border }]}
    >
      {trail.map((label, i) => {
        const isLast = i === last;
        return (
          <View key={`${i}-${label}`} style={{ paddingLeft: Math.min(i, 4) * Space.s2 }}>
            <View
              style={[
                styles.row,
                {
                  backgroundColor: isLast ? theme.surfaceActive : theme.surface,
                  borderColor: isLast ? theme.primary : 'transparent',
                },
              ]}
            >
              <AppText variant="micro" color="textMuted" style={styles.index}>
                {i + 1}
              </AppText>
              <AppText
                variant={isLast ? 'bodyStrong' : 'bodyMedium'}
                numberOfLines={2}
                style={styles.label}
              >
                {label}
              </AppText>
              {isLast ? (
                <View
                  style={[
                    styles.track,
                    { backgroundColor: granted ? theme.primary : theme.border },
                  ]}
                >
                  <View
                    style={[
                      styles.knob,
                      {
                        backgroundColor: granted ? theme.onPrimary : theme.textMuted,
                        alignSelf: granted ? 'flex-end' : 'flex-start',
                      },
                    ]}
                  />
                </View>
              ) : (
                <Icon name="chevron-right" size={20} color={theme.textMuted} />
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Space.s2,
    gap: Space.s1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.s2,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
    paddingVertical: Space.s2,
    paddingHorizontal: Space.s2,
    minHeight: 48,
  },
  index: { width: 14, textAlign: 'center' },
  label: { flex: 1 },
  track: { width: 38, height: 22, borderRadius: Radius.full, padding: 3, justifyContent: 'center' },
  knob: { width: 16, height: 16, borderRadius: Radius.full },
});
