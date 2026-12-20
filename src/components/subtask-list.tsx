// Passos (sub-tarefas) como checklist dentro da tarefa. Só a tarefa principal
// cobra: os passos não têm prazo próprio. Concluir a principal conclui os passos que faltam.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Task } from '@/core/rules-engine';
import { completeTask, createSubtask, uncompleteTask } from '@/features/tasks';
import { formatSteps } from '@/features/tasks/view-extra';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Section } from './section';
import { useSteps } from './task-hooks';

type Props = {
  parentId: string;
  /** Tarefa principal aberta: dá pra criar e marcar passos. */
  editable: boolean;
  onError: (message: string | null) => void;
};

export function SubtaskList({ parentId, editable, onError }: Props) {
  const theme = useTheme();
  const steps = useSteps(parentId);
  const [title, setTitle] = useState('');
  const [adding, setAdding] = useState(false);

  if (!editable && steps.length === 0) return null;

  const done = steps.filter((s) => s.status === 'done').length;
  const pending = steps.length - done;

  async function toggle(step: Task) {
    onError(null);
    const result = await (step.status === 'done' ? uncompleteTask(step.id) : completeTask(step.id));
    if (!result.ok) onError(result.error);
  }

  async function add() {
    const clean = title.trim();
    if (!clean || adding) return;
    setAdding(true);
    onError(null);
    try {
      const result = await createSubtask(parentId, { title: clean, kind: 'none' });
      if (result.ok) setTitle('');
      else onError(result.error);
    } finally {
      setAdding(false);
    }
  }

  return (
    <Section
      title="Passos"
      hint={
        steps.length > 0
          ? `${formatSteps({ done, total: steps.length })} concluídos. Só a tarefa principal tem prazo${editable && pending > 0 ? '; concluí-la conclui os passos que faltam' : ''}.`
          : 'Quebre a tarefa em passos. Só a tarefa principal tem prazo e cobra.'
      }
    >
      {steps.map((step) => {
        const checked = step.status === 'done';
        return (
          <Pressable
            key={step.id}
            accessibilityRole="checkbox"
            accessibilityLabel={step.title}
            accessibilityState={{ checked, disabled: !editable }}
            disabled={!editable}
            onPress={() => void toggle(step)}
            style={[styles.step, { backgroundColor: theme.backgroundElement }]}
          >
            <View
              style={[
                styles.box,
                checked
                  ? { backgroundColor: theme.primary, borderColor: theme.primary }
                  : { borderColor: theme.backgroundSelected },
              ]}
            >
              {checked ? <Text style={[styles.mark, { color: theme.onPrimary }]}>✓</Text> : null}
            </View>
            <Text
              style={[
                styles.stepTitle,
                { color: checked ? theme.textSecondary : theme.text },
                checked && styles.struck,
              ]}
            >
              {step.title}
            </Text>
          </Pressable>
        );
      })}

      {editable ? (
        <View style={styles.addRow}>
          <TextInput
            accessibilityLabel="Novo passo"
            placeholder="Novo passo"
            placeholderTextColor={theme.textSecondary}
            value={title}
            onChangeText={setTitle}
            onSubmitEditing={() => void add()}
            returnKeyType="done"
            maxLength={200}
            blurOnSubmit={false}
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.backgroundElement,
                borderColor: theme.border,
              },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Adicionar passo"
            disabled={!title.trim() || adding}
            onPress={() => void add()}
            style={[
              styles.addButton,
              { backgroundColor: theme.primary, opacity: !title.trim() || adding ? 0.4 : 1 },
            ]}
          >
            <Text style={[styles.addText, { color: theme.onPrimary }]}>+</Text>
          </Pressable>
        </View>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: 12,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: { fontSize: 14, fontWeight: 800, lineHeight: 17 },
  stepTitle: { flex: 1, fontSize: 15, lineHeight: 20 },
  struck: { textDecorationLine: 'line-through' },
  addRow: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  input: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    fontSize: 16,
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontSize: 26, fontWeight: 600, lineHeight: 28 },
});
