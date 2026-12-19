import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { capitalize } from '@/components/format';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { groupOpenTasks, plural } from '@/components/task-groups';
import { TaskRow } from '@/components/task-row';
import { AgendaSection } from '@/features/calendar';
import { useDebt, useOpenTasks, type TaskView } from '@/features/tasks';
import { useGuardStatus, type GuardStatus } from '@/hooks/use-guard-status';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

/** Aviso do bloqueio: módulo ausente, permissão faltando ou serviço parado. */
function guardWarning(guard: GuardStatus): { title: string; body: string } | null {
  if (!guard.available) {
    return {
      title: 'Bloqueio indisponível neste build',
      body: 'O módulo nativo não foi encontrado. Sem ele, nada é bloqueado.',
    };
  }
  if (guard.missing.length > 0) {
    return {
      title: 'O bloqueio precisa de permissões',
      body: `${guard.missing.length === 1 ? 'Falta 1 permissão' : `Faltam ${guard.missing.length} permissões`}. Sem elas, os vídeos curtos não são bloqueados.`,
    };
  }
  if (!guard.serviceRunning) {
    return {
      title: 'O serviço de bloqueio está parado',
      body: 'As permissões estão certas, mas o serviço não está rodando.',
    };
  }
  return null;
}

export default function TodayScreen() {
  const theme = useTheme();
  const now = useNow();
  const tasks = useOpenTasks();
  const debt = useDebt();
  const guard = useGuardStatus();
  const { overdue, today, upcoming } = groupOpenTasks(tasks, now);
  const warning = guardWarning(guard);

  const open = (task: TaskView) =>
    router.push({ pathname: '/tarefa/[id]', params: { id: task.id } });
  const newTask = () => router.push('/tarefa/nova');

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

      {warning ? (
        <Notice
          tone="warning"
          title={warning.title}
          onPress={() => router.push('/permissoes')}
          actionLabel="Ver permissões"
        >
          {warning.body}
        </Notice>
      ) : null}

      <AgendaSection now={now} />

      <Button label="+ Nova tarefa" onPress={newTask} />

      {tasks.length === 0 ? (
        <EmptyState
          title="Nenhuma tarefa aberta"
          message="Prometa a si mesmo o que vai fazer hoje. Se vencer sem estar feita, os vídeos curtos travam até você resolver."
        >
          <Button label="Criar a primeira tarefa" variant="secondary" onPress={newTask} />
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
  title: { fontSize: 34, fontWeight: 700, lineHeight: 40 },
  date: { fontSize: 15, fontWeight: 500 },
});
