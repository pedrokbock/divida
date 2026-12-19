import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { capitalize, formatWhen } from '@/components/format';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { useDoneTasks, useShameList, type TaskView } from '@/features/tasks';
import { DisplayFont, Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

/** Quantas concluídas recentes mostrar embaixo, pra equilibrar. */
const RECENT_DONE_LIMIT = 10;

export default function ShameScreen() {
  const theme = useTheme();
  const now = useNow(60_000);
  const archived = useShameList();
  const done = useDoneTasks().slice(0, RECENT_DONE_LIMIT);

  const open = (task: TaskView) =>
    router.push({ pathname: '/tarefa/[id]', params: { id: task.id } });

  return (
    <Screen tab>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          Acertos de contas
        </Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Promessas que venceram e foram arquivadas, com a justificativa que você escreveu.
        </Text>
      </View>

      <Section title="Arquivadas" count={archived.length} tone="danger">
        {archived.length === 0 ? (
          <EmptyState
            title="Nada por aqui"
            message="Nenhuma promessa arquivada. Que continue assim."
          />
        ) : (
          archived.map((task) => (
            <ShameCard key={task.id} task={task} now={now} onPress={() => open(task)} />
          ))
        )}
      </Section>

      {done.length > 0 ? (
        <Section
          title="Concluídas recentes"
          count={done.length}
          hint="Pra lembrar que a maioria das promessas é cumprida."
        >
          {done.map((task) => (
            <DoneRow key={task.id} task={task} now={now} onPress={() => open(task)} />
          ))}
        </Section>
      ) : null}
    </Screen>
  );
}

function ShameCard({ task, now, onPress }: { task: TaskView; now: number; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.backgroundElement,
          borderLeftColor: theme.danger,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Text style={[styles.cardLabel, { color: theme.textSecondary }]}>O que prometi</Text>
      <Text style={[styles.cardTitle, { color: theme.text }]}>{task.title}</Text>

      <View style={styles.dates}>
        <Text style={[styles.dateLine, { color: theme.text }]}>
          <Text style={styles.bold}>Venceu: </Text>
          {formatWhen(task.dueAt, now)}
        </Text>
        <Text style={[styles.dateLine, { color: theme.text }]}>
          <Text style={styles.bold}>Arquivei: </Text>
          {task.archivedAt !== null ? formatWhen(task.archivedAt, now) : 'data não registrada'}
        </Text>
      </View>

      <Text style={[styles.cardLabel, { color: theme.textSecondary }]}>Justificativa</Text>
      <Text style={[styles.reason, { color: theme.text }]}>
        {task.archiveReason ? `"${task.archiveReason}"` : '(sem justificativa registrada)'}
      </Text>
    </Pressable>
  );
}

function DoneRow({ task, now, onPress }: { task: TaskView; now: number; onPress: () => void }) {
  const theme = useTheme();
  const late = task.doneAt !== null && task.doneAt > task.dueAt;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.doneRow,
        { borderColor: theme.border, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <Text style={[styles.doneTitle, { color: theme.text }]} numberOfLines={2}>
        {task.title}
      </Text>
      <Text style={[styles.doneMeta, { color: late ? theme.warning : theme.success }]}>
        {task.doneAt !== null
          ? `${capitalize(formatWhen(task.doneAt, now))}${late ? ', com atraso' : ', no prazo'}`
          : 'Concluída'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.one },
  title: { fontSize: 30, fontFamily: DisplayFont.bold, lineHeight: 36, letterSpacing: -0.5 },
  subtitle: { fontSize: 14, lineHeight: 20 },
  card: {
    padding: Spacing.three,
    borderRadius: 12,
    borderLeftWidth: 4,
    gap: Spacing.one,
  },
  cardLabel: { fontSize: 12, fontWeight: 700, letterSpacing: 0.5, textTransform: 'uppercase' },
  cardTitle: { fontSize: 17, fontWeight: 700, marginBottom: Spacing.one },
  dates: { gap: 2, marginBottom: Spacing.one },
  dateLine: { fontSize: 14 },
  bold: { fontWeight: 700 },
  reason: { fontSize: 15, lineHeight: 22, fontStyle: 'italic' },
  doneRow: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  doneTitle: { fontSize: 15, fontWeight: 600 },
  doneMeta: { fontSize: 13, fontWeight: 600 },
});
