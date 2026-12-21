import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Space } from '@/constants/theme';

import { AppText } from './ui/text';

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
  return (
    <View style={styles.section}>
      <AppText
        accessibilityRole="header"
        variant="label"
        color={tone === 'danger' ? 'danger' : 'textMuted'}
      >
        {title}
        {count !== undefined ? ` (${count})` : ''}
      </AppText>
      {hint ? (
        <AppText variant="caption" color="textMuted">
          {hint}
        </AppText>
      ) : null}
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Space.s2 },
  body: { gap: Space.s2 },
});
