import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { capitalize } from '@/components/format';
import { Screen } from '@/components/screen';
import { groupOpenTasks } from '@/components/task-groups';
import { useTaskRowMeta } from '@/components/task-hooks';
import { TaskRow } from '@/components/task-row';
import { AppText, Button, EmptyState } from '@/components/ui';
import { Space } from '@/constants/theme';
import { AgendaSection } from '@/features/calendar';
import { useOpenTasks, type TaskView } from '@/features/tasks';
import { plannedTimeLabel, todayEmpty, todayHeadline } from '@/features/tasks/today';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

export default function TodayScreen() {
  const now = useNow();
  const tasks = useOpenTasks();
  const meta = useTaskRowMeta();
  const { overdue, today, upcoming, undated } = groupOpenTasks(tasks, now);
  const visible = overdue.length + today.length;
  const elsewhere = upcoming.length + undated.length;
  const empty = todayEmpty(elsewhere);
  const planned = plannedTimeLabel([...overdue, ...today]);

  const open = (task: TaskView) =>
    router.push({ pathname: '/tarefa/[id]', params: { id: task.id } });

  const renderRows = (list: TaskView[]) =>
    list.map((t) => (
      <TaskRow key={t.id} task={t} now={now} meta={meta(t)} onPress={() => open(t)} />
    ));

  return (
    <Screen tab>
      <View style={styles.header}>
        <AppText accessibilityRole="header" variant="titleL">
          Hoje
        </AppText>
        <AppText variant="body" color={overdue.length > 0 ? 'danger' : 'textMuted'}>
          {todayHeadline(overdue.length, today.length)}
          {' · '}
          {capitalize(format(now, "EEE, d 'de' MMM", { locale: ptBR }))}
        </AppText>
        {planned ? (
          <AppText variant="caption" color="textMuted">
            {planned}
          </AppText>
        ) : null}
      </View>

      {visible === 0 ? (
        <EmptyState kind="today" title={empty.title} message={empty.message}>
          <Button
            label="Planejar o dia"
            variant="secondary"
            onPress={() => router.push('/manha')}
          />
        </EmptyState>
      ) : null}

      {overdue.length > 0 ? (
        <View>
          <GroupHeader title="Atrasadas" count={overdue.length} danger />
          <AppText variant="caption" color="textMuted" style={styles.hint}>
            Bloqueando Reels, Shorts, TikTok e Kwai. Conclua ou arquive com justificativa.
          </AppText>
          {renderRows(overdue)}
        </View>
      ) : null}

      {today.length > 0 ? (
        <View>
          <GroupHeader title="Hoje" count={today.length} />
          {renderRows(today)}
        </View>
      ) : null}

      <AgendaSection now={now} />
    </Screen>
  );
}

/** Cabeçalho de grupo: título e contador, sem cartão (lista corrida). */
function GroupHeader({
  title,
  count,
  danger = false,
}: {
  title: string;
  count: number;
  danger?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.group, { borderBottomColor: theme.border }]}>
      <AppText accessibilityRole="header" variant="bodyStrong" color={danger ? 'danger' : 'text'}>
        {title}
      </AppText>
      <AppText variant="caption" color={danger ? 'danger' : 'textMuted'}>
        {count}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: Space.s1 },
  group: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.s2,
    paddingVertical: Space.s2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  hint: { paddingTop: Space.s2 },
});
