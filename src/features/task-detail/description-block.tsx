// Descrição da tarefa: texto com Markdown básico. Toca pra editar; vale em qualquer fase
// (não mexe em prazo nem em dívida).
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText, Button, Icon } from '@/components/ui';
import { Radius, Space, TypeScale } from '@/constants/theme';
import { DESCRIPTION_MAX_LENGTH } from '@/core/rules-engine';
import { setTaskDetails, type TaskView } from '@/features/tasks';
import { useTheme } from '@/hooks/use-theme';

import { MarkdownView } from './markdown-view';

export function DescriptionBlock({
  task,
  onError,
}: {
  task: TaskView;
  onError: (message: string | null) => void;
}) {
  const theme = useTheme();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const canEdit = task.status !== 'archived';

  function start() {
    setDraft(task.description ?? '');
    setEditing(true);
    onError(null);
  }

  async function save() {
    setSaving(true);
    try {
      const result = await setTaskDetails(task.id, { description: draft });
      if (!result.ok) {
        onError(result.error);
        return;
      }
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <View style={styles.root}>
        <AppText variant="bodyStrong">Descrição</AppText>
        <TextInput
          autoFocus
          multiline
          value={draft}
          onChangeText={setDraft}
          maxLength={DESCRIPTION_MAX_LENGTH}
          placeholder="Detalhes, links, passos. Aceita **negrito**, *itálico*, listas com - e [texto](link)."
          placeholderTextColor={theme.textFaint}
          accessibilityLabel="Descrição da tarefa"
          style={[
            TypeScale.body,
            styles.input,
            { color: theme.text, borderColor: theme.borderStrong, backgroundColor: theme.surface },
          ]}
        />
        <View style={styles.actions}>
          <Button label="Salvar" size="md" onPress={() => void save()} loading={saving} />
          <Button
            label="Cancelar"
            size="md"
            variant="ghost"
            onPress={() => setEditing(false)}
            disabled={saving}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <AppText variant="bodyStrong">Descrição</AppText>
      {task.description ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Editar descrição"
          disabled={!canEdit}
          onPress={start}
        >
          <MarkdownView source={task.description} />
        </Pressable>
      ) : canEdit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Adicionar descrição"
          onPress={start}
          style={styles.add}
        >
          <Icon name="plus" size={18} color={theme.textMuted} />
          <AppText color="textMuted">Adicionar descrição</AppText>
        </Pressable>
      ) : (
        <AppText color="textMuted">Sem descrição.</AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: Space.s2 },
  add: { flexDirection: 'row', alignItems: 'center', gap: Space.s2, minHeight: 48 },
  input: {
    minHeight: 120,
    maxHeight: 260,
    borderWidth: 1,
    borderRadius: Radius.sm,
    padding: Space.s3,
    textAlignVertical: 'top',
  },
  actions: { flexDirection: 'row', gap: Space.s2 },
});
