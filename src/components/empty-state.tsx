import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type EmptyStateProps = {
  title: string;
  message?: string;
  /** Botão ou link de ação (ex.: "Criar tarefa"). */
  children?: ReactNode;
};

/** Estado vazio de lista: diz o que falta e o que fazer. */
export function EmptyState({ title, message, children }: EmptyStateProps) {
  const theme = useTheme();

  return (
    <View style={[styles.box, { backgroundColor: theme.backgroundElement }]}>
      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      {message ? (
        <Text style={[styles.message, { color: theme.textSecondary }]}>{message}</Text>
      ) : null}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    padding: Spacing.four,
    borderRadius: 16,
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: { fontSize: 18, fontWeight: 700, textAlign: 'center' },
  message: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  actions: { alignSelf: 'stretch', marginTop: Spacing.two },
});
