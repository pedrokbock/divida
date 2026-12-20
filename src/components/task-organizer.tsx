// Organização da tarefa aberta no detalhe: prioridade, projeto, seção e etiquetas.
// Tudo é livre (não mexe no prazo, então não cria nem esconde dívida).
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  PRIORITIES,
  INBOX_PROJECT_ID,
  type Priority,
  type Result,
  type Task,
} from '@/core/rules-engine';
import {
  moveTask,
  setTaskLabels,
  setTaskPriority,
  useLabels,
  useProjects,
  useSections,
  useTaskLabelMap,
} from '@/features/tasks';
import { PRIORITY_COLOR, priorityName } from '@/features/tasks/view-extra';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ChoiceChips } from './choice-chips';
import { Section } from './section';

const PRIORITY_HINT: Record<Priority, string> = {
  1: 'urgente',
  2: 'alta',
  3: 'média',
  4: 'normal',
};

type Props = {
  task: Pick<Task, 'id' | 'priority' | 'projectId' | 'sectionId'>;
  /** Passo: segue o projeto da tarefa principal. */
  isStep: boolean;
  /** Recebe a mensagem de erro (ou null ao tentar de novo). */
  onError: (message: string | null) => void;
};

export function TaskOrganizer({ task, isStep, onError }: Props) {
  const theme = useTheme();
  const projects = useProjects();
  const sections = useSections(task.projectId);
  const labels = useLabels();
  const labelIds = useTaskLabelMap()[task.id] ?? [];

  async function act<T>(action: () => Promise<Result<T>>) {
    onError(null);
    const result = await action();
    if (!result.ok) onError(result.error);
  }

  const toggleLabel = (id: string) =>
    act(() =>
      setTaskLabels(
        task.id,
        labelIds.includes(id) ? labelIds.filter((l) => l !== id) : [...labelIds, id],
      ),
    );

  return (
    <Section title="Organizar">
      <Text style={[styles.label, { color: theme.text }]}>Prioridade</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Prioridade" style={styles.row}>
        {PRIORITIES.map((p) => {
          const selected = task.priority === p;
          const color = PRIORITY_COLOR[p] ?? theme.textSecondary;
          return (
            <Pressable
              key={p}
              accessibilityRole="radio"
              accessibilityLabel={`Prioridade ${priorityName(p)}, ${PRIORITY_HINT[p]}`}
              accessibilityState={{ selected }}
              onPress={() => void act(() => setTaskPriority(task.id, p))}
              style={[
                styles.priority,
                {
                  borderColor: selected ? color : theme.border,
                  backgroundColor: selected ? `${color}26` : theme.backgroundElement,
                },
              ]}
            >
              <View style={[styles.flag, { backgroundColor: color }]} />
              <Text style={[styles.priorityText, { color: selected ? color : theme.text }]}>
                {priorityName(p)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {isStep ? (
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          Este passo fica no projeto da tarefa principal.
        </Text>
      ) : (
        <>
          <Text style={[styles.label, { color: theme.text }]}>Projeto</Text>
          <ChoiceChips
            accessibilityLabel="Projeto"
            value={task.projectId}
            onChange={(id) => void act(() => moveTask(task.id, id, null))}
            options={projects.map((p) => ({
              value: p.id,
              label: p.id === INBOX_PROJECT_ID ? 'Entrada' : p.name,
            }))}
          />
          {sections.length > 0 ? (
            <>
              <Text style={[styles.label, { color: theme.text }]}>Seção</Text>
              <ChoiceChips
                accessibilityLabel="Seção"
                value={task.sectionId ?? ''}
                onChange={(id) => void act(() => moveTask(task.id, task.projectId, id || null))}
                options={[
                  { value: '', label: 'Sem seção' },
                  ...sections.map((s) => ({ value: s.id, label: s.name })),
                ]}
              />
            </>
          ) : null}
        </>
      )}

      <Text style={[styles.label, { color: theme.text }]}>Etiquetas</Text>
      {labels.length === 0 ? (
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          Você ainda não criou etiquetas.
        </Text>
      ) : (
        <View style={styles.row}>
          {labels.map((l) => {
            const selected = labelIds.includes(l.id);
            return (
              <Pressable
                key={l.id}
                accessibilityRole="checkbox"
                accessibilityLabel={`Etiqueta ${l.name}`}
                accessibilityState={{ checked: selected }}
                onPress={() => void toggleLabel(l.id)}
                style={[
                  styles.labelChip,
                  {
                    borderColor: selected ? l.color : theme.border,
                    backgroundColor: selected ? `${l.color}33` : theme.backgroundElement,
                  },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: l.color }]} />
                <Text style={[styles.labelText, { color: theme.text }]}>{l.name}</Text>
                {selected ? <Text style={{ color: l.color, fontWeight: '800' }}>✓</Text> : null}
              </Pressable>
            );
          })}
        </View>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: 700, marginTop: Spacing.one },
  hint: { fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  priority: {
    minHeight: 44,
    minWidth: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
    borderWidth: 1,
  },
  flag: { width: 10, height: 10, borderRadius: 5 },
  priorityText: { fontSize: 15, fontWeight: 700 },
  labelChip: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.three,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  labelText: { fontSize: 14, fontWeight: 600 },
});
