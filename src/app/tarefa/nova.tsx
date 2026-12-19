import { router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { formatTime } from '@/components/format';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import {
  defaultTimedDueAt,
  TaskForm,
  toNewTaskInput,
  type TaskFormValue,
} from '@/components/task-form';
import { DRAFT_WINDOW_MS } from '@/core/rules-engine';
import { createTask } from '@/features/tasks';
import { useNow } from '@/hooks/use-now';

export default function NewTaskScreen() {
  const now = useNow(15_000);
  const [value, setValue] = useState<TaskFormValue>(() => ({
    title: '',
    kind: 'end_of_day',
    dueAt: defaultTimedDueAt(now),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const titleMissing = value.title.trim().length === 0;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const result = await createTask(toNewTaskInput(value));
      if (result.ok) {
        router.back();
        return;
      }
      setError(result.error);
    } catch (e) {
      setError(`Não deu pra salvar: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      footer={
        <Button
          label={titleMissing ? 'Escreva o que vai fazer' : 'Criar tarefa'}
          onPress={save}
          disabled={titleMissing}
          loading={saving}
        />
      }
    >
      <TaskForm value={value} onChange={setValue} now={now} autoFocus />

      <Notice tone="warning" title="Depois de 1 hora, vira promessa">
        {`Até as ${formatTime(now + DRAFT_WINDOW_MS)} é rascunho: dá pra editar ou apagar. Depois disso a tarefa trava: não se apaga mais, só se conclui. Se vencer sem estar feita, os vídeos curtos ficam bloqueados até você concluir ou arquivar com justificativa.`}
      </Notice>

      {error ? (
        <Notice tone="danger" title="Não foi possível criar a tarefa">
          {error}
        </Notice>
      ) : null}
    </Screen>
  );
}
