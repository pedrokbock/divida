import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { capitalize, formatWhen } from '@/components/format';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { useDoneTasks, useShameList, type TaskView } from '@/features/tasks';
import { AppText, Card, EmptyState, ListRow } from '@/components/ui';
import { Space, TypeScale } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';

/** Quantas concluídas recentes mostrar embaixo, pra equilibrar. */
const RECENT_DONE_LIMIT = 10;

export default function ShameScreen() {
  const now = useNow(60_000);
  const archived = useShameList();
  const done = useDoneTasks().slice(0, RECENT_DONE_LIMIT);

  const open = (task: TaskView) =>
    router.push({ pathname: '/tarefa/[id]', params: { id: task.id } });

  return (
    <Screen>
      <AppText variant="body" color="textMuted">
        Promessas que venceram e foram arquivadas, com a justificativa que você escreveu.
      </AppText>

      <Section title="Arquivadas" count={archived.length} tone="danger">
        {archived.length === 0 ? (
          <EmptyState
            kind="today"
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
          <Card style={styles.list}>
            {done.map((task, i) => (
              <DoneRow
                key={task.id}
                task={task}
                now={now}
                divider={i < done.length - 1}
                onPress={() => open(task)}
              />
            ))}
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}

function ShameCard({ task, now, onPress }: { task: TaskView; now: number; onPress: () => void }) {
  const venceu = task.dueAt === null ? 'sem prazo' : formatWhen(task.dueAt, now);
  const arquivou =
    task.archivedAt !== null ? formatWhen(task.archivedAt, now) : 'data não registrada';
  const reason = task.archiveReason ? `"${task.archiveReason}"` : '(sem justificativa registrada)';
  return (
    <Card
      variant="tonal"
      tone="danger"
      onPress={onPress}
      accessibilityLabel={`${task.title}. Venceu: ${venceu}. Arquivei: ${arquivou}. Justificativa: ${reason}`}
      style={styles.card}
    >
      <AppText variant="label" color="textMuted">
        O que prometi
      </AppText>
      <AppText variant="bodyStrong">{task.title}</AppText>

      <View style={styles.dates}>
        <AppText variant="caption">
          <AppText variant="caption" style={styles.bold}>
            Venceu:{' '}
          </AppText>
          {venceu}
        </AppText>
        <AppText variant="caption">
          <AppText variant="caption" style={styles.bold}>
            Arquivei:{' '}
          </AppText>
          {arquivou}
        </AppText>
      </View>

      <AppText variant="label" color="textMuted">
        Justificativa
      </AppText>
      <AppText variant="body">{reason}</AppText>
    </Card>
  );
}

function DoneRow({
  task,
  now,
  divider,
  onPress,
}: {
  task: TaskView;
  now: number;
  divider: boolean;
  onPress: () => void;
}) {
  const late = task.doneAt !== null && task.dueAt !== null && task.doneAt > task.dueAt;
  const meta =
    task.doneAt !== null
      ? `${capitalize(formatWhen(task.doneAt, now))}${late ? ', com atraso' : ', no prazo'}`
      : 'Concluída';
  return <ListRow title={task.title} subtitle={meta} chevron divider={divider} onPress={onPress} />;
}

const styles = StyleSheet.create({
  card: { gap: Space.s1 },
  list: { padding: 0 },
  dates: { gap: 2, marginBottom: Space.s1 },
  // Destaque do rótulo dentro da frase: a variante já traz a fonte do peso certo.
  bold: { fontFamily: TypeScale.bodyStrong.fontFamily },
});
