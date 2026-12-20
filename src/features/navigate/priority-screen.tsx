// Rota /prioridade/[p]: tarefas abertas de uma prioridade (P1 a P4).
import { Stack, useLocalSearchParams } from 'expo-router';

import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { useUndoFooter } from '@/components/undo-toast';
import { useOpenTasks } from '@/features/tasks';
import { useNow } from '@/hooks/use-now';

import { parsePriorityParam, tasksWithPriority } from './group';
import { TaskList } from './ui';

export function PriorityScreen() {
  const { p } = useLocalSearchParams<{ p: string }>();
  const priority = parsePriorityParam(p);
  const tasks = useOpenTasks();
  const now = useNow();
  const undoFooter = useUndoFooter();

  if (priority === null) {
    return (
      <Screen>
        <Notice tone="warning" title="A prioridade vai de P1 a P4." />
      </Screen>
    );
  }

  return (
    <Screen footer={undoFooter}>
      <Stack.Screen options={{ title: `Prioridade P${priority}` }} />
      <TaskList
        tasks={tasksWithPriority(tasks, priority)}
        now={now}
        emptyTitle={`Nenhuma tarefa em P${priority}`}
        emptyMessage="Mude a prioridade pelo detalhe da tarefa."
      />
    </Screen>
  );
}
