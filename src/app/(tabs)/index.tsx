import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { DisplayFont } from '@/constants/theme';
import { EmptyState } from '@/components/empty-state';
import { capitalize } from '@/components/format';
import { Notice } from '@/components/notice';
import { QuickAdd } from '@/components/quick-add';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { groupOpenTasks, plural } from '@/components/task-groups';
import { TaskRow } from '@/components/task-row';
import { AgendaSection } from '@/features/calendar';
import { useDebt, useOpenTasks, type TaskView } from '@/features/tasks';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

export default function TodayScreen() {
  const theme = useTheme();
  const now = useNow();
  const tasks = useOpenTasks();
  const debt = useDebt();
  const { overdue, today, upcoming } = groupOpenTasks(tasks, now);

  const open = (task: TaskView) =>
    router.push({ pathname: '/tarefa/[id]', params: { id: task.id } });

  const renderRows = (list: TaskView[]) =>
    list.map((t) => <TaskRow key={t.id} task={t} now={now} onPress={() => open(t)} />);

  return (
    <Screen tab>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          Hoje
        </Text>
        <Text style={[styles.date, { color: theme.textSecondary }]}>
          {capitalize(format(now, "EEEE, d 'de' MMMM", { locale: ptBR }))}
        </Text>
      </View>

      {debt.hasDebt ? (
        <Notice tone="danger" strong title="Vídeos curtos bloqueados">
          {`${plural(debt.overdue.length, 'tarefa atrasada', 'tarefas atrasadas')}. Conclua ou arquive com justificativa pra destravar Reels, Shorts, TikTok e Kwai.`}
        </Notice>
      ) : null}

      <AgendaSection now={now} />

      <QuickAdd now={now} />

      {tasks.length === 0 ? (
        <EmptyState
          title="Nenhuma tarefa aberta"
          message="Escreva acima o que vai fazer hoje. Se vencer sem estar feita, os vídeos curtos travam até você resolver."
        >
          <Button
            label="Planejar o dia"
            variant="secondary"
            onPress={() => router.push('/manha')}
          />
        </EmptyState>
      ) : null}

      {overdue.length > 0 ? (
        <Section
          title="Atrasadas"
          count={overdue.length}
          tone="danger"
          hint="Conclua ou arquive com justificativa pra destravar."
        >
          {renderRows(overdue)}
        </Section>
      ) : null}

      {today.length > 0 ? (
        <Section title="Hoje" count={today.length}>
          {renderRows(today)}
        </Section>
      ) : null}

      {upcoming.length > 0 ? (
        <Section title="Próximas" count={upcoming.length}>
          {renderRows(upcoming)}
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 2 },
  title: { fontSize: 34, fontFamily: DisplayFont.bold, lineHeight: 40, letterSpacing: -0.7 },
  date: { fontSize: 15, fontWeight: 500 },
});
