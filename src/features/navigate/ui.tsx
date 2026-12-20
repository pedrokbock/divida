// Peças visuais da aba Navegar e das telas de projeto, etiqueta e prioridade.
import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLOR_PALETTE } from '@/core/rules-engine';
import { EmptyState } from '@/components/empty-state';
import { TaskRow } from '@/components/task-row';
import { Spacing } from '@/constants/theme';
import type { TaskView } from '@/features/tasks';
import { useTheme } from '@/hooks/use-theme';

/** Bolinha colorida (projeto, etiqueta, prioridade). */
export function ColorDot({ color, size = 12 }: { color: string; size?: number }) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}

type NavRowProps = {
  label: string;
  hint?: string;
  /** Texto à direita (contador). */
  trailing?: string;
  color?: string;
  href?: Href;
  onPress?: () => void;
};

/** Linha tocável de lista da aba Navegar. */
export function NavRow({ label, hint, trailing, color, href, onPress }: NavRowProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      onPress={() => (onPress ? onPress() : href ? router.push(href) : undefined)}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      {color ? <ColorDot color={color} /> : null}
      <View style={styles.rowText}>
        <Text style={[styles.label, { color: theme.text }]} numberOfLines={1}>
          {label}
        </Text>
        {hint ? <Text style={[styles.hint, { color: theme.textSecondary }]}>{hint}</Text> : null}
      </View>
      {trailing ? <Text style={{ color: theme.textSecondary }}>{trailing}</Text> : null}
      <Text style={{ color: theme.textSecondary }}>›</Text>
    </Pressable>
  );
}

/** Escolha de cor da paleta do Todoist. */
export function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  const theme = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Cor" style={styles.palette}>
      {COLOR_PALETTE.map((color) => {
        const selected = color === value;
        return (
          <Pressable
            key={color}
            accessibilityRole="radio"
            accessibilityLabel={`Cor ${color}`}
            accessibilityState={{ selected }}
            onPress={() => onChange(color)}
            hitSlop={4}
            style={[styles.swatch, { borderColor: selected ? theme.text : 'transparent' }]}
          >
            <ColorDot color={color} size={26} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Lista de TaskRow, ou o estado vazio. */
export function TaskList({
  tasks,
  now,
  emptyTitle,
  emptyMessage,
}: {
  tasks: TaskView[];
  now: number;
  emptyTitle: string;
  emptyMessage?: string;
}): ReactNode {
  if (tasks.length === 0) return <EmptyState title={emptyTitle} message={emptyMessage} />;
  return tasks.map((t) => (
    <TaskRow
      key={t.id}
      task={t}
      now={now}
      onPress={() => router.push({ pathname: '/tarefa/[id]', params: { id: t.id } })}
    />
  ));
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 12,
    minHeight: 56,
  },
  rowText: { flex: 1, gap: 2 },
  label: { fontSize: 16 },
  hint: { fontSize: 13 },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  swatch: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
