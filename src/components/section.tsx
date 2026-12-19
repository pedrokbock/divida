import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DisplayFont, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type SectionProps = {
  title: string;
  /** Número ao lado do título (ex.: quantas tarefas). */
  count?: number;
  /** Cor do título: `danger` pra Atrasadas. */
  tone?: 'default' | 'danger';
  hint?: string;
  children: ReactNode;
};

/** Bloco com título, usado pra agrupar listas e formulários. */
export function Section({ title, count, tone = 'default', hint, children }: SectionProps) {
  const theme = useTheme();
  const color = tone === 'danger' ? theme.danger : theme.textSecondary;

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.title, { color }]}>
        {title.toUpperCase()}
        {count !== undefined ? ` (${count})` : ''}
      </Text>
      {hint ? <Text style={[styles.hint, { color: theme.textSecondary }]}>{hint}</Text> : null}
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  title: {
    fontSize: 12,
    fontFamily: DisplayFont.semibold,
    letterSpacing: 1,
  },
  hint: { fontSize: 13, lineHeight: 18 },
  body: { gap: Spacing.two },
});
