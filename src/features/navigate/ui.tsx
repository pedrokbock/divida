// Peças visuais da aba Navegar e das telas de projeto, etiqueta e prioridade.
import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { TaskRow } from '@/components/task-row';
import { AppText, EmptyState, Icon, type IconName } from '@/components/ui';
import { withAlpha } from '@/components/ui/ui-logic';
import { Radius, Space } from '@/constants/theme';
import { COLOR_PALETTE } from '@/core/rules-engine';
import { reorderTasks, type TaskView } from '@/features/tasks';
import { ReorderableList } from '@/features/organize/reorderable-list';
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

/** Marca de um projeto ou etiqueta: "#" (projeto) ou "@" (etiqueta) na cor dele. */
export function HashMark({ color, glyph = '#' }: { color: string; glyph?: '#' | '@' }) {
  return (
    <AppText variant="titleS" style={[styles.hash, { color }]} accessibilityElementsHidden>
      {glyph}
    </AppText>
  );
}

type NavRowProps = {
  label: string;
  hint?: string;
  /** Texto à direita (contador). */
  trailing?: string;
  /** Cor do "#" (ou "@") antes do nome. */
  color?: string;
  glyph?: '#' | '@';
  /** Ícone antes do nome (quando não há cor). */
  icon?: IconName;
  href?: Href;
  onPress?: () => void;
  divider?: boolean;
};

/** Linha tocável de lista da aba Navegar (sem cartão por linha: use dentro de um grupo). */
export function NavRow({
  label,
  hint,
  trailing,
  color,
  glyph = '#',
  icon,
  href,
  onPress,
  divider = false,
}: NavRowProps) {
  const theme = useTheme();
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hint ? `${label}. ${hint}` : label}
        onPress={() => (onPress ? onPress() : href ? router.push(href) : undefined)}
        android_ripple={{ color: withAlpha(theme.text, 0.08) }}
        style={styles.row}
      >
        <View style={styles.lead}>
          {color ? (
            <HashMark color={color} glyph={glyph} />
          ) : icon ? (
            <Icon name={icon} size={22} color={theme.textMuted} />
          ) : null}
        </View>
        <View style={styles.rowText}>
          <AppText variant="bodyMedium" numberOfLines={1}>
            {label}
          </AppText>
          {hint ? (
            <AppText variant="caption" color="textMuted" numberOfLines={2}>
              {hint}
            </AppText>
          ) : null}
        </View>
        {trailing ? (
          <AppText variant="label" color="textMuted">
            {trailing}
          </AppText>
        ) : null}
        <Icon name="chevron-right" size={18} color={theme.textFaint} />
      </Pressable>
      {divider ? <View style={[styles.divider, { backgroundColor: theme.border }]} /> : null}
    </View>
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

/**
 * Lista de TaskRow reordenável (alça à direita), ou o estado vazio. A ordem fica em
 * `sortOrder`; enquanto ninguém arrasta, vale prioridade e prazo.
 */
export function TaskList({
  tasks,
  now,
  emptyTitle,
  emptyMessage,
  reorderable = true,
}: {
  tasks: TaskView[];
  now: number;
  emptyTitle: string;
  emptyMessage?: string;
  reorderable?: boolean;
}): ReactNode {
  if (tasks.length === 0)
    return <EmptyState kind="search" title={emptyTitle} message={emptyMessage} />;
  const open = (t: TaskView) => router.push({ pathname: '/tarefa/[id]', params: { id: t.id } });
  if (!reorderable) {
    return tasks.map((t) => <TaskRow key={t.id} task={t} now={now} onPress={() => open(t)} />);
  }
  return (
    <ReorderableList
      items={tasks}
      keyOf={(t) => t.id}
      handleLabel={(t) => `Reordenar ${t.title}`}
      onReorder={(ids) => void reorderTasks(ids)}
      renderItem={(t) => <TaskRow task={t} now={now} onPress={() => open(t)} />}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.s3,
    paddingHorizontal: Space.s4,
    paddingVertical: Space.s3,
    minHeight: 56,
  },
  lead: { width: 24, alignItems: 'center' },
  hash: { fontSize: 20, lineHeight: 24 },
  rowText: { flex: 1, gap: 2 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: Space.s4 + 24 + Space.s3 },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.s2 },
  swatch: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
