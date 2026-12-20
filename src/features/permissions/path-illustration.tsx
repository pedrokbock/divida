import { StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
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
      style={[styles.frame, { backgroundColor: theme.background, borderColor: theme.border }]}
    >
      {trail.map((label, i) => {
        const isLast = i === last;
        return (
          <View key={`${i}-${label}`} style={{ paddingLeft: Math.min(i, 4) * 10 }}>
            <View
              style={[
                styles.row,
                {
                  backgroundColor: isLast ? theme.backgroundSelected : theme.backgroundElement,
                  borderColor: isLast ? theme.primary : 'transparent',
                },
              ]}
            >
              <Text style={[styles.index, { color: theme.textSecondary }]}>{i + 1}</Text>
              <Text
                numberOfLines={2}
                style={[styles.label, { color: theme.text, fontWeight: isLast ? 700 : 500 }]}
              >
                {label}
              </Text>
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
                        backgroundColor: granted ? theme.onPrimary : theme.textSecondary,
                        alignSelf: granted ? 'flex-end' : 'flex-start',
                      },
                    ]}
                  />
                </View>
              ) : (
                <Text style={[styles.chevron, { color: theme.textSecondary }]}>{'›'}</Text>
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
    borderRadius: 16,
    borderWidth: 1,
    padding: Spacing.two,
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 10,
    paddingHorizontal: Spacing.two,
    minHeight: 44,
  },
  index: { fontSize: 12, fontWeight: 700, width: 14, textAlign: 'center' },
  label: { flex: 1, fontSize: 14 },
  chevron: { fontSize: 20, lineHeight: 22 },
  track: { width: 38, height: 22, borderRadius: 11, padding: 3, justifyContent: 'center' },
  knob: { width: 16, height: 16, borderRadius: 8 },
});
