// Ritual da manhã (proposta de 19/12/2026, ideia 5): a notificação de manhã abre
// esta tela. Mostra o que ficou pra trás e pede de 1 a 3 compromissos do dia,
// cada um com a mesma escrita rápida da tela Hoje.
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { capitalize, formatWhen } from '@/components/format';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { groupOpenTasks, plural } from '@/components/task-groups';
import { TaskRow } from '@/components/task-row';
import { TextField } from '@/components/text-field';
import { AppText, Button } from '@/components/ui';
import { Space } from '@/constants/theme';
import {
  createTask,
  previewDueAt,
  quickAddInput,
  useOpenTasks,
  type TaskView,
} from '@/features/tasks';
import { useNow } from '@/hooks/use-now';
import { utcOffset } from '@/lib/clock';

const SLOTS = 3;

export default function MorningScreen() {
  const now = useNow(15_000);
  const tasks = useOpenTasks();
  const { overdue, today } = groupOpenTasks(tasks, now);
  const [texts, setTexts] = useState<string[]>(() => Array(SLOTS).fill(''));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filled = texts.map((t) => t.trim()).filter((t) => t.length > 0);
  const open = (task: TaskView) =>
    router.push({ pathname: '/tarefa/[id]', params: { id: task.id } });

  function helperFor(text: string): { text?: string; tone: 'default' | 'danger' } {
    if (!text.trim()) return { tone: 'default' };
    const input = quickAddInput(text, now, utcOffset(now));
    const preview = previewDueAt(
      input.kind === 'timed' ? { kind: 'timed', dueAt: input.dueAt } : { kind: 'end_of_day' },
    );
    return preview.ok
      ? { text: `Vence ${formatWhen(preview.value, now)}`, tone: 'default' }
      : { text: preview.error, tone: 'danger' };
  }

  async function promise() {
    setSaving(true);
    setError(null);
    try {
      const remaining = [...texts];
      for (let i = 0; i < remaining.length; i++) {
        const text = remaining[i].trim();
        if (!text) continue;
        const result = await createTask(quickAddInput(text, now, utcOffset(now)));
        if (!result.ok) {
          // Mantém na tela só o que falhou e os que faltam.
          setTexts(remaining);
          setError(`"${text}": ${result.error}`);
          return;
        }
        remaining[i] = '';
      }
      router.replace('/');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Button
            label={
              filled.length === 0
                ? 'Escreva pelo menos um'
                : `Prometer ${plural(filled.length, 'tarefa', 'tarefas')}`
            }
            onPress={promise}
            disabled={filled.length === 0}
            loading={saving}
            fullWidth
          />
          <Button label="Agora não" variant="ghost" onPress={() => router.back()} fullWidth />
        </View>
      }
    >
      <View style={styles.header}>
        <AppText variant="titleL" accessibilityRole="header">
          Bom dia
        </AppText>
        <AppText variant="bodyMedium" color="textMuted">
          {capitalize(format(now, "EEEE, d 'de' MMMM", { locale: ptBR }))}
        </AppText>
      </View>

      {overdue.length > 0 ? (
        <Section
          title="Ficou pra trás"
          count={overdue.length}
          tone="danger"
          hint="Enquanto estiverem atrasadas, os vídeos curtos ficam bloqueados. Conclua ou arquive com justificativa."
        >
          {overdue.map((t) => (
            <TaskRow key={t.id} task={t} now={now} onPress={() => open(t)} />
          ))}
        </Section>
      ) : (
        <Notice tone="success" title="Nada atrasado">
          Você começa o dia sem dívida.
        </Notice>
      )}

      {today.length > 0 ? (
        <Section title="Já prometido pra hoje" count={today.length}>
          {today.map((t) => (
            <TaskRow key={t.id} task={t} now={now} onPress={() => open(t)} />
          ))}
        </Section>
      ) : null}

      <Section
        title="O que você promete hoje?"
        hint={'De 1 a 3 coisas. Sem horário, vence às 23h59; escreva "às 18h" pra marcar a hora.'}
      >
        {texts.map((text, i) => {
          const helper = helperFor(text);
          return (
            <TextField
              key={i}
              label={`Compromisso ${i + 1}${i === 0 ? '' : ' (opcional)'}`}
              placeholder={i === 0 ? 'Ex.: Mandar o relatório' : ''}
              value={text}
              onChangeText={(t) => {
                setTexts((current) => current.map((c, j) => (j === i ? t : c)));
                setError(null);
              }}
              maxLength={200}
              helper={helper.text}
              helperTone={helper.tone}
              returnKeyType="next"
            />
          );
        })}
      </Section>

      {error ? (
        <Notice tone="danger" title="Não deu pra criar">
          {error}
        </Notice>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: Space.s1 },
  footer: { gap: Space.s1 },
});
