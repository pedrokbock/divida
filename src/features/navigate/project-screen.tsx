// Rota /projeto/[id]: tarefas do projeto por seção. Seções recolhíveis (estado salvo),
// tarefas e seções reordenáveis por arrastar, "+" no topo e "Adicionar tarefa" por seção.
import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { TaskRow } from '@/components/task-row';
import { useUndoFooter } from '@/components/undo-toast';
import { AppText, Button, EmptyState, Icon } from '@/components/ui';
import { Space } from '@/constants/theme';
import { INBOX_PROJECT_ID, INBOX_PROJECT_NAME, type Section } from '@/core/rules-engine';
import { AddTaskRow, openCreate } from '@/features/organize/add-task-row';
import { moveSection, reorderSections } from '@/features/organize/actions';
import { toggleCollapsed, useCollapsed } from '@/features/organize/collapsed';
import { sectionKey } from '@/features/organize/logic';
import { ReorderableList } from '@/features/organize/reorderable-list';
import { SectionHeader } from '@/features/organize/section-header';
import { ActionSheet, NameSheet, ReorderSheet, type MenuAction } from '@/features/organize/sheets';
import {
  createSection,
  deleteProject,
  deleteSection,
  renameSection,
  reorderTasks,
  updateProject,
  useOpenTasks,
  useProjects,
  useSections,
  type TaskView,
} from '@/features/tasks';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

import { groupProjectTasks } from './group';
import { ColorDot } from './ui';

type Sheet =
  | { kind: 'project-menu' }
  | { kind: 'new-section' }
  | { kind: 'reorder-sections' }
  | { kind: 'section-menu'; section: Section; count: number }
  | { kind: 'rename-section'; section: Section }
  | { kind: 'move-section'; section: Section }
  | null;

export function ProjectScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const projects = useProjects();
  const project = projects.find((p) => p.id === id);
  const sections = useSections(id);
  const tasks = useOpenTasks();
  const now = useNow();
  const undoFooter = useUndoFooter();
  const collapsed = useCollapsed();
  const [sheet, setSheet] = useState<Sheet>(null);
  const close = () => setSheet(null);

  if (!project) {
    return (
      <Screen>
        <Notice tone="warning" title="Projeto não encontrado." />
      </Screen>
    );
  }
  const isInbox = project.id === INBOX_PROJECT_ID;
  const groups = groupProjectTasks(tasks, sections, project.id);
  const loose = groups.find((g) => g.section === null)?.tasks ?? [];
  const sectionGroups = groups.filter((g) => g.section !== null);
  const total = groups.reduce((sum, g) => sum + g.tasks.length, 0);

  const openTask = (t: TaskView) => router.push({ pathname: '/tarefa/[id]', params: { id: t.id } });

  const taskList = (list: TaskView[]) => (
    <ReorderableList
      items={list}
      keyOf={(t) => t.id}
      handleLabel={(t) => `Reordenar ${t.title}`}
      onReorder={(ids) => void reorderTasks(ids)}
      renderItem={(t) => <TaskRow task={t} now={now} onPress={() => openTask(t)} />}
    />
  );

  function confirmDeleteSection(section: Section, count: number) {
    if (count > 0) {
      Alert.alert(
        'A seção não está vazia',
        'Só dá pra apagar uma seção vazia. Conclua as tarefas ou mova pra outra seção antes.',
      );
      return;
    }
    Alert.alert('Apagar a seção?', `"${section.name}" some.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          void deleteSection(section.id).then((r) => {
            if (!r.ok) Alert.alert('Não deu pra apagar', r.error);
          });
        },
      },
    ]);
  }

  function confirmDeleteProject() {
    const moved =
      total === 0
        ? 'O projeto e as seções dele somem.'
        : `O projeto e as seções dele somem. As ${total} tarefas abertas (e as concluídas) vão pra ${INBOX_PROJECT_NAME}.`;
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

  const projectActions: MenuAction[] = [
    {
      key: 'new-section',
      label: 'Nova seção',
      icon: 'plus',
      onPress: () => setSheet({ kind: 'new-section' }),
    },
    ...(sections.length > 1
      ? [
          {
            key: 'reorder',
            label: 'Reordenar seções',
            icon: 'subtask' as const,
            onPress: () => setSheet({ kind: 'reorder-sections' }),
          },
        ]
      : []),
    {
      key: 'done',
      label: 'Tarefas concluídas',
      icon: 'check-circle',
      onPress: () =>
        router.push({
          pathname: '/concluidas',
          params: { projectId: project.id },
        } as unknown as Href),
    },
    {
      key: 'favorite',
      label: project.favorite ? 'Tirar dos favoritos' : 'Favoritar',
      icon: 'flag',
      onPress: () => void updateProject(project.id, { favorite: !project.favorite }),
    },
    {
      key: 'edit',
      label: isInbox ? 'Editar cor e favorito' : 'Editar projeto',
      icon: 'edit',
      onPress: () => router.push({ pathname: '/projeto/novo', params: { id: project.id } }),
    },
    ...(isInbox
      ? []
      : [
          {
            key: 'delete',
            label: 'Apagar projeto',
            icon: 'trash' as const,
            destructive: true,
            onPress: confirmDeleteProject,
          },
        ]),
  ];

  const section = sheet && 'section' in sheet ? sheet.section : null;
  const sectionActions: MenuAction[] =
    sheet?.kind === 'section-menu' && section
      ? [
          {
            key: 'add',
            label: 'Adicionar tarefa',
            icon: 'plus',
            onPress: () => openCreate(project.id, section.id),
          },
          {
            key: 'rename',
            label: 'Renomear',
            icon: 'edit',
            onPress: () => setSheet({ kind: 'rename-section', section }),
          },
          ...(projects.length > 1
            ? [
                {
                  key: 'move',
                  label: 'Mover para outro projeto',
                  icon: 'folder' as const,
                  onPress: () => setSheet({ kind: 'move-section', section }),
                },
              ]
            : []),
          {
            key: 'delete',
            label: 'Apagar seção',
            subtitle: sheet.count > 0 ? 'Só seção vazia' : undefined,
            icon: 'trash',
            destructive: true,
            onPress: () => confirmDeleteSection(section, sheet.count),
          },
        ]
      : [];

  const moveTargets: MenuAction[] =
    sheet?.kind === 'move-section' && section
      ? projects
          .filter((p) => p.id !== project.id)
          .map((p) => ({
            key: p.id,
            label: p.name,
            onPress: () => {
              void moveSection(section.id, p.id).then((r) => {
                if (!r.ok) Alert.alert('Não deu pra mover', r.error);
              });
            },
          }))
      : [];

  return (
    <Screen footer={undoFooter} fab={{ projectId: project.id }}>
      <Stack.Screen
        options={{
          title: project.name,
          headerRight: () => (
            <View style={styles.headerButtons}>
              <HeaderButton
                icon="plus"
                label="Adicionar tarefa neste projeto"
                onPress={() => openCreate(project.id)}
              />
              <HeaderButton
                icon="more"
                label="Mais opções do projeto"
                onPress={() => setSheet({ kind: 'project-menu' })}
              />
            </View>
          ),
        }}
      />
      <View style={styles.header}>
        <ColorDot color={project.color} size={14} />
        <AppText variant="caption" color="textMuted">
          {total === 1 ? '1 tarefa aberta' : `${total} tarefas abertas`}
        </AppText>
      </View>

      {total === 0 && sections.length === 0 ? (
        <EmptyState
          kind="today"
          title="Nenhuma tarefa aqui"
          message="Adicione a primeira tarefa deste projeto."
        >
          <Button label="Adicionar tarefa" onPress={() => openCreate(project.id)} />
        </EmptyState>
      ) : (
        <>
          {loose.length > 0 ? taskList(loose) : null}
          {sections.length === 0 || loose.length > 0 ? (
            <AddTaskRow projectId={project.id} sectionId={null} />
          ) : null}

          {sectionGroups.map((g) => {
            const s = g.section as Section;
            const key = sectionKey(s.id, project.id);
            const isCollapsed = collapsed.has(key);
            return (
              <View key={s.id} style={styles.section}>
                <SectionHeader
                  title={s.name}
                  count={g.tasks.length}
                  collapsed={isCollapsed}
                  onToggle={() => toggleCollapsed(key)}
                  onMenu={() =>
                    setSheet({ kind: 'section-menu', section: s, count: g.tasks.length })
                  }
                />
                {isCollapsed ? null : (
                  <>
                    {g.tasks.length > 0 ? taskList(g.tasks) : null}
                    <AddTaskRow projectId={project.id} sectionId={s.id} />
                  </>
                )}
              </View>
            );
          })}
        </>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Adicionar seção"
        onPress={() => setSheet({ kind: 'new-section' })}
        style={styles.newSection}
      >
        <Icon name="plus" size={18} color={theme.textMuted} />
        <AppText variant="bodyMedium" color="textMuted">
          Adicionar seção
        </AppText>
      </Pressable>

      <ActionSheet
        visible={sheet?.kind === 'project-menu'}
        title="Projeto"
        actions={projectActions}
        onClose={close}
      />
      <ActionSheet
        visible={sheet?.kind === 'section-menu'}
        title={section?.name}
        actions={sectionActions}
        onClose={close}
      />
      <ActionSheet
        visible={sheet?.kind === 'move-section'}
        title="Mover para qual projeto?"
        actions={moveTargets}
        onClose={close}
      />
      <NameSheet
        visible={sheet?.kind === 'new-section'}
        title="Nova seção"
        placeholder="Ex.: Esta semana"
        submitLabel="Criar seção"
        onClose={close}
        onSubmit={async (name) => {
          const r = await createSection(project.id, name);
          return r.ok ? null : r.error;
        }}
      />
      <NameSheet
        visible={sheet?.kind === 'rename-section'}
        title="Renomear seção"
        initial={section?.name ?? ''}
        submitLabel="Salvar"
        onClose={close}
        onSubmit={async (name) => {
          if (!section) return null;
          const r = await renameSection(section.id, name);
          return r.ok ? null : r.error;
        }}
      />
      <ReorderSheet
        visible={sheet?.kind === 'reorder-sections'}
        title="Reordenar seções"
        items={sections}
        onReorder={(ids) => void reorderSections(ids)}
        onClose={close}
      />
    </Screen>
  );
}

function HeaderButton({
  icon,
  label,
  onPress,
}: {
  icon: 'plus' | 'more';
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.headerButton}
    >
      <Icon name={icon} size={24} color={theme.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.s2 },
  headerButtons: { flexDirection: 'row' },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  section: { gap: Space.s1 },
  newSection: { flexDirection: 'row', alignItems: 'center', gap: Space.s2, minHeight: 48 },
});
