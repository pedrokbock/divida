import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { completeTask, type TaskView } from '@/features/tasks';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { capitalize, formatDistance, formatLocksIn, formatWhen } from './format';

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

/** Linha curta embaixo do título, no formato da lista (direção Grafite). */
export function rowSubtitle(task: TaskView, now: number): string {
  switch (task.phase) {
    case 'overdue':
      return `Venceu ${formatWhen(task.dueAt, now)} · conclua ou arquive`;
    case 'draft':
      return `Vence ${formatWhen(task.dueAt, now)} · ${formatLocksIn(task.draftEndsAt, now)}`;
    case 'locked':
      return `Vence ${formatWhen(task.dueAt, now)} · travada`;
    default:
      return capitalize(dueLine(task, now));
  }
}

type TaskRowProps = {
  task: TaskView;
  now: number;
  onPress: () => void;
};

/**
 * Item de lista de tarefa: caixa de concluir, título e uma linha de prazo e fase.
 * Concluir pela caixa pede confirmação (não tem volta).
 */
export function TaskRow({ task, now, onPress }: TaskRowProps) {
  const theme = useTheme();
  const overdue = task.phase === 'overdue';
  const done = task.phase === 'done';
  const open = task.status === 'open';
  const subtitle = rowSubtitle(task, now);

  function confirmComplete() {
    Alert.alert('Concluir a tarefa?', task.title, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Concluir',
        onPress: () => {
          void completeTask(task.id).then((r) => {
            if (!r.ok) Alert.alert('Não deu pra concluir', r.error);
          });
        },
      },
    ]);
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${task.title}. ${subtitle}.`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: done ? 'transparent' : theme.backgroundElement,
          borderColor: overdue ? theme.danger : 'transparent',
          opacity: done ? 0.55 : pressed ? 0.75 : 1,
        },
      ]}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`Concluir ${task.title}`}
        accessibilityState={{ checked: done, disabled: !open }}
        disabled={!open}
        onPress={confirmComplete}
        hitSlop={12}
        style={[
          styles.check,
          done
            ? { backgroundColor: theme.primary, borderColor: theme.primary }
            : { borderColor: overdue ? theme.danger : theme.backgroundSelected },
        ]}
      >
        {done ? <Text style={[styles.checkMark, { color: theme.onPrimary }]}>✓</Text> : null}
      </Pressable>
      <View style={styles.body}>
        <Text
          style={[styles.title, { color: theme.text }, done && styles.doneTitle]}
          numberOfLines={3}
        >
          {task.title}
        </Text>
        <Text style={[styles.subtitle, { color: overdue ? theme.danger : theme.textSecondary }]}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: 14,
    paddingHorizontal: Spacing.three,
    borderRadius: 16,
    borderWidth: 1,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { fontSize: 15, fontWeight: 800, lineHeight: 18 },
  body: { flex: 1, gap: 3 },
  title: { fontSize: 16, fontWeight: 600, lineHeight: 21 },
  doneTitle: { textDecorationLine: 'line-through' },
  subtitle: { fontSize: 13, lineHeight: 18 },
});
