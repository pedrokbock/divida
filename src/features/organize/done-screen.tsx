// Rota /concluidas: todas as tarefas concluídas, por dia de conclusão. Com
// ?projectId= mostra só as de um projeto.
import { format } from 'date-fns';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppText, Button, EmptyState, Icon } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useDoneTasks, useProjects } from '@/features/tasks';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

import { groupDoneByDay } from './done-logic';

const PAGE = 50;

export function DoneScreen() {
  const theme = useTheme();
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const done = useDoneTasks();
  const projects = useProjects();
  const now = useNow(60_000);
  const [limit, setLimit] = useState(PAGE);

  const names = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const { days, total, shown } = groupDoneByDay(done, now, { projectId, limit });
  const title = projectId ? `Concluídas em ${names.get(projectId) ?? 'projeto'}` : 'Concluídas';

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Concluídas' }} />
      <View style={styles.head}>
        <AppText variant="titleL" accessibilityRole="header">
          {title}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {total === 1 ? '1 tarefa concluída' : `${total} tarefas concluídas`}
        </AppText>
      </View>

      {total === 0 ? (
        <EmptyState
          kind="today"
          title="Nada concluído ainda"
          message="As tarefas que você concluir aparecem aqui, por dia."
        />
      ) : null}

      {days.map((d) => (
        <View key={d.key} style={styles.day}>
          <AppText variant="label" color="textMuted" accessibilityRole="header">
            {d.label} · {d.tasks.length}
          </AppText>
          {d.tasks.map((t) => (
            <Pressable
              key={t.id}
              accessibilityRole="button"
              accessibilityLabel={`${t.title}, concluída às ${format(t.doneAt as number, 'HH:mm')}`}
              onPress={() => router.push({ pathname: '/tarefa/[id]', params: { id: t.id } })}
              style={styles.row}
            >
              <Icon name="check-circle" size={22} color={theme.success} />
              <View style={styles.texts}>
                <AppText variant="body" color="textMuted" numberOfLines={2}>
                  {t.title}
                </AppText>
                <AppText variant="caption" color="textFaint" numberOfLines={1}>
                  {format(t.doneAt as number, 'HH:mm')}
                  {names.get(t.projectId) ? ` · ${names.get(t.projectId)}` : ''}
                </AppText>
              </View>
            </Pressable>
          ))}
        </View>
      ))}

      {shown < total ? (
        <Button
          label={`Mostrar mais (${total - shown})`}
          variant="secondary"
          onPress={() => setLimit((n) => n + PAGE)}
          fullWidth
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: Space.s1 },
  day: { gap: Space.s1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.s3, minHeight: 56 },
  texts: { flex: 1, gap: 2 },
});
