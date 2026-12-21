// Histórico da tarefa (task_events) visível no detalhe, do mais novo ao mais antigo.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatWhen } from '@/components/format';
import { AppText, Button } from '@/components/ui';
import { Space } from '@/constants/theme';

import { useTaskHistory } from './use-task-history';

const COLLAPSED = 4;

export function HistoryList({ taskId, now }: { taskId: string; now: number }) {
  const items = useTaskHistory(taskId);
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  const shown = all ? items : items.slice(0, COLLAPSED);

  return (
    <View style={styles.root}>
      <AppText variant="bodyStrong">Histórico</AppText>
      {shown.map((item) => (
        <View key={item.id} style={styles.row}>
          <AppText variant="body" style={styles.title}>
            {item.title}
            {item.instants.length > 0
              ? `: ${item.instants.map((at) => formatWhen(at, now)).join(' → ')}`
              : ''}
          </AppText>
          <AppText variant="caption" color="textMuted">
            {formatWhen(item.at, now)}
          </AppText>
        </View>
      ))}
      {items.length > COLLAPSED ? (
        <Button
          label={all ? 'Mostrar menos' : `Ver todo o histórico (${items.length})`}
          variant="ghost"
          size="sm"
          onPress={() => setAll((v) => !v)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: Space.s2 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Space.s3,
    alignItems: 'flex-start',
  },
  title: { flex: 1 },
});
