import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { TaskView } from '@/features/tasks';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { capitalize, formatDistance, formatLocksIn, formatWhen } from './format';
import { PhaseBadge } from './phase-badge';

/** Linha de vencimento por extenso, de acordo com a fase. */
export function dueLine(task: TaskView, now: number): string {
  switch (task.phase) {
    case 'overdue':
      return `Venceu ${formatWhen(task.dueAt, now)}, há ${formatDistance(task.dueAt, now)}`;
    case 'done':
      return task.doneAt !== null
        ? `Concluída ${formatWhen(task.doneAt, now)}`
        : `Vencia ${formatWhen(task.dueAt, now)}`;
    case 'archived':
      return `Venceu ${formatWhen(task.dueAt, now)}`;
    default:
      return `Vence ${formatWhen(task.dueAt, now)}`;
  }
}

/** Texto extra da fase: contagem do rascunho ou explicação curta. */
export function phaseLine(task: TaskView, now: number): string | null {
  switch (task.phase) {
    case 'draft':
      return `${formatLocksIn(task.draftEndsAt, now)}; até lá dá pra editar ou apagar`;
    case 'locked':
      return 'Promessa travada: só concluir';
    case 'overdue':
      return 'Bloqueando os vídeos curtos';
    default:
      return null;
  }
}

type TaskRowProps = {
  task: TaskView;
  now: number;
  onPress: () => void;
};

/** Item de lista de tarefa: título, vencimento por extenso e fase. */
export function TaskRow({ task, now, onPress }: TaskRowProps) {
  const theme = useTheme();
  const overdue = task.phase === 'overdue';
  const extra = phaseLine(task, now);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${task.title}. ${dueLine(task, now)}.${extra ? ` ${extra}.` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: theme.backgroundElement,
          borderColor: overdue ? theme.danger : theme.border,
          borderWidth: overdue ? 2 : StyleSheet.hairlineWidth,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={3}>
          {task.title}
        </Text>
        <PhaseBadge phase={task.phase} />
      </View>
      <Text style={[styles.due, { color: overdue ? theme.danger : theme.text }]}>
        {capitalize(dueLine(task, now))}
      </Text>
      {extra ? <Text style={[styles.extra, { color: theme.textSecondary }]}>{extra}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    padding: Spacing.three,
    borderRadius: 12,
    gap: Spacing.one,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  title: {
    flex: 1,
    fontSize: 17,
    fontWeight: 600,
    lineHeight: 22,
  },
  due: { fontSize: 14, fontWeight: 500 },
  extra: { fontSize: 13 },
});
