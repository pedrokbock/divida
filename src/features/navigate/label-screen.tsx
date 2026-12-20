// Rota /etiqueta/[id]: tarefas abertas com a etiqueta; editar e apagar a etiqueta.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { useUndoFooter } from '@/components/undo-toast';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import {
  deleteLabel,
  updateLabel,
  useLabels,
  useOpenTasks,
  useTaskLabelMap,
} from '@/features/tasks';
import { useNow } from '@/hooks/use-now';

import { tasksWithLabel } from './group';
import { ColorPicker, TaskList } from './ui';

export function LabelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const labels = useLabels();
  const label = labels.find((l) => l.id === id);
  const tasks = useOpenTasks();
  const labelMap = useTaskLabelMap();
  const now = useNow();
  const undoFooter = useUndoFooter();

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!label) {
    return (
      <Screen>
        <Notice tone="warning" title="Etiqueta não encontrada." />
      </Screen>
    );
  }

  async function save() {
    setError(null);
    const result = await updateLabel(label!.id, { name, color });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setEditing(false);
  }

  function confirmDelete() {
    Alert.alert(
      'Apagar a etiqueta?',
      `A etiqueta @${label!.name} sai de todas as tarefas. As tarefas continuam.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: () => {
            void deleteLabel(label!.id).then((r) => {
              if (r.ok) router.back();
              else Alert.alert('Não deu pra apagar', r.error);
            });
          },
        },
      ],
    );
  }

  const list = tasksWithLabel(tasks, labelMap, label.id);

  return (
    <Screen footer={undoFooter}>
      <Stack.Screen options={{ title: `@${label.name}` }} />
      <Section title="Tarefas abertas" count={list.length}>
        <TaskList
          tasks={list}
          now={now}
          emptyTitle="Nenhuma tarefa com essa etiqueta"
          emptyMessage="Marque uma tarefa com ela pelo detalhe da tarefa."
        />
      </Section>
      {editing ? (
        <Section title="Editar etiqueta">
          <TextField label="Nome" value={name} onChangeText={setName} maxLength={60} />
          <ColorPicker value={color} onChange={setColor} />
          {error ? <Notice tone="danger" title={error} /> : null}
          <Button label="Salvar" onPress={() => void save()} />
          <Button label="Cancelar" variant="ghost" onPress={() => setEditing(false)} />
        </Section>
      ) : (
        <Section title="Etiqueta">
          <Button
            label="Editar nome e cor"
            variant="secondary"
            onPress={() => {
              setName(label.name);
              setColor(label.color);
              setError(null);
              setEditing(true);
            }}
          />
          <Button label="Apagar etiqueta" variant="danger" onPress={confirmDelete} />
        </Section>
      )}
    </Screen>
  );
}
