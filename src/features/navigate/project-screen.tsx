// Rota /projeto/[id]: tarefas do projeto agrupadas por seção; criar, renomear e
// apagar seções; editar e apagar o projeto (a Entrada não apaga).
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { useUndoFooter } from '@/components/undo-toast';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { INBOX_PROJECT_ID, INBOX_PROJECT_NAME } from '@/core/rules-engine';
import {
  createSection,
  deleteProject,
  deleteSection,
  renameSection,
  useOpenTasks,
  useProjects,
  useSections,
} from '@/features/tasks';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

import { groupProjectTasks } from './group';
import { ColorDot, TaskList } from './ui';

export function ProjectScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const projects = useProjects();
  const project = projects.find((p) => p.id === id);
  const sections = useSections(id);
  const tasks = useOpenTasks();
  const now = useNow();
  const undoFooter = useUndoFooter();

  const [newName, setNewName] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!project) {
    return (
      <Screen>
        <Notice tone="warning" title="Projeto não encontrado." />
      </Screen>
    );
  }
  const isInbox = project.id === INBOX_PROJECT_ID;
  const groups = groupProjectTasks(tasks, sections, project.id);
  const total = groups.reduce((sum, g) => sum + g.tasks.length, 0);

  async function addSection() {
    setError(null);
    const result = await createSection(project!.id, newName ?? '');
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNewName(null);
  }

  async function saveRename(sectionId: string) {
    setError(null);
    const result = await renameSection(sectionId, renameValue);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setRenamingId(null);
  }

  function confirmDeleteSection(sectionId: string, name: string) {
    Alert.alert('Apagar a seção?', `"${name}" some, mas as tarefas ficam no projeto, sem seção.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          void deleteSection(sectionId).then((r) => {
            if (!r.ok) Alert.alert('Não deu pra apagar', r.error);
          });
        },
      },
    ]);
  }

  function confirmDeleteProject() {
    const n = total;
    const moved =
      n === 0
        ? 'O projeto e as seções dele somem.'
        : `O projeto e as seções dele somem. As ${n} tarefas abertas (e as concluídas) vão pra ${INBOX_PROJECT_NAME}.`;
    Alert.alert(`Apagar "${project!.name}"?`, moved, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          void deleteProject(project!.id).then((r) => {
            if (r.ok) router.back();
            else Alert.alert('Não deu pra apagar', r.error);
          });
        },
      },
    ]);
  }

  return (
    <Screen footer={undoFooter}>
      <Stack.Screen options={{ title: project.name }} />
      <View style={styles.header}>
        <ColorDot color={project.color} size={16} />
        <Text style={[styles.count, { color: theme.textSecondary }]}>
          {total === 1 ? '1 tarefa aberta' : `${total} tarefas abertas`}
        </Text>
      </View>

      {total === 0 && groups.every((g) => g.section === null) ? (
        <TaskList
          tasks={[]}
          now={now}
          emptyTitle="Nenhuma tarefa aqui"
          emptyMessage="Escolha este projeto ao criar ou editar uma tarefa."
        />
      ) : null}

      {groups.map((g) => {
        const section = g.section;
        if (!section) {
          return (
            <Section key="sem-secao" title="Sem seção" count={g.tasks.length}>
              <TaskList tasks={g.tasks} now={now} emptyTitle="Nenhuma tarefa" />
            </Section>
          );
        }
        const renaming = renamingId === section.id;
        return (
          <Section key={section.id} title={section.name} count={g.tasks.length}>
            {renaming ? (
              <View style={styles.inline}>
                <TextField
                  label="Nome da seção"
                  value={renameValue}
                  onChangeText={setRenameValue}
                  maxLength={60}
                  autoFocus
                />
                <Button label="Salvar" onPress={() => void saveRename(section.id)} />
                <Button label="Cancelar" variant="ghost" onPress={() => setRenamingId(null)} />
              </View>
            ) : (
              <>
                {g.tasks.length > 0 ? (
                  <TaskList tasks={g.tasks} now={now} emptyTitle="Nenhuma tarefa" />
                ) : (
                  <Text style={{ color: theme.textSecondary }}>Seção vazia.</Text>
                )}
                <View style={styles.actions}>
                  <Button
                    label="Renomear"
                    variant="ghost"
                    onPress={() => {
                      setRenamingId(section.id);
                      setRenameValue(section.name);
                      setError(null);
                    }}
                  />
                  <Button
                    label="Apagar seção"
                    variant="ghost"
                    onPress={() => confirmDeleteSection(section.id, section.name)}
                  />
                </View>
              </>
            )}
          </Section>
        );
      })}

      {error ? <Notice tone="danger" title={error} /> : null}

      <Section title="Seções">
        {newName === null ? (
          <Button label="Nova seção" variant="secondary" onPress={() => setNewName('')} />
        ) : (
          <View style={styles.inline}>
            <TextField
              label="Nome da seção"
              value={newName}
              onChangeText={setNewName}
              maxLength={60}
              autoFocus
              placeholder="Ex.: Esta semana"
            />
            <Button label="Criar seção" onPress={() => void addSection()} />
            <Button label="Cancelar" variant="ghost" onPress={() => setNewName(null)} />
          </View>
        )}
      </Section>

      <Section title="Projeto">
        <Button
          label={isInbox ? 'Editar cor e favorito' : 'Editar projeto'}
          variant="secondary"
          onPress={() => router.push({ pathname: '/projeto/novo', params: { id: project.id } })}
        />
        {isInbox ? (
          <Text style={[styles.note, { color: theme.textSecondary }]}>
            A Entrada é fixa: não pode ser apagada nem renomeada.
          </Text>
        ) : (
          <Button label="Apagar projeto" variant="danger" onPress={confirmDeleteProject} />
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  count: { fontSize: 14 },
  inline: { gap: Spacing.two },
  actions: { flexDirection: 'row', gap: Spacing.two },
  note: { fontSize: 13, lineHeight: 18 },
});
