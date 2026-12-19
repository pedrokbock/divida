import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import type { GuardBanner as Banner } from '@/features/guard/permission-prompt';
import { useTheme } from '@/hooks/use-theme';

/**
 * Faixa fixa no topo das abas enquanto o bloqueio não está pronto (permissão
 * faltando, serviço parado ou módulo ausente). Some sozinha quando resolve.
 */
export function GuardBanner({ banner }: { banner: Banner }) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${banner.text} ${banner.actionLabel}`}
      onPress={() => router.push(banner.target)}
      style={({ pressed }) => [
        styles.bar,
        { backgroundColor: theme.warningSoft, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={[styles.icon, { color: theme.warning }]}>!</Text>
      <Text style={[styles.text, { color: theme.text }]}>{banner.text}</Text>
      <View style={[styles.action, { backgroundColor: theme.warning }]}>
        <Text style={[styles.actionText, { color: theme.warningSoft }]}>{banner.actionLabel}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
    minHeight: 48,
  },
  icon: { fontSize: 16, fontWeight: 800, width: 14, textAlign: 'center' },
  text: { flex: 1, fontSize: 14, lineHeight: 19 },
  action: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8 },
  actionText: { fontSize: 13, fontWeight: 700 },
});
