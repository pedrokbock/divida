// Rota /projeto/[id]: tarefas do projeto por seção. Seções recolhíveis (estado salvo),
// tarefas e seções reordenáveis por arrastar, "+" no topo e "Adicionar tarefa" por seção.
import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { withAlpha } from '@/components/ui/ui-logic';

import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { TaskRow } from '@/components/task-row';
import { useUndoFooter } from '@/components/undo-toast';
import { AppText, Button, EmptyState, Icon } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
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
  useDoneTasks,
  useOpenTasks,
  useProjects,
  useSections,
  type TaskView,
} from '@/features/tasks';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

import { groupProjectTasks, projectProgress, projectSummary } from './group';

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
  const doneTasks = useDoneTasks();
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
  const progress = projectProgress(tasks, doneTasks, project.id);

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
      subtitle: 'Agrupa as tarefas do projeto',
      icon: 'plus',
      onPress: () => setSheet({ kind: 'new-section' }),
    },
    ...(sections.length > 1
      ? [
          {
            key: 'reorder',
            label: 'Reordenar seções',
            subtitle: 'Muda a ordem em que aparecem',
            icon: 'subtask' as const,
            onPress: () => setSheet({ kind: 'reorder-sections' }),
          },
        ]
      : []),
    {
      key: 'done',
      label: 'Tarefas concluídas',
      subtitle: progress.done === 0 ? 'Nenhuma ainda' : `${progress.done} feitas neste projeto`,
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
      subtitle: project.favorite ? 'Sai da lista de favoritos' : 'Aparece no topo do Navegar',
      icon: 'flag',
      onPress: () => void updateProject(project.id, { favorite: !project.favorite }),
    },
    {
      key: 'edit',
      label: isInbox ? 'Editar cor' : 'Editar projeto',
      subtitle: isInbox ? 'A Entrada não muda de nome' : 'Nome e cor',
      icon: 'edit',
      onPress: () => router.push({ pathname: '/projeto/novo', params: { id: project.id } }),
    },
    ...(isInbox
      ? []
      : [
          {
            key: 'delete',
            label: 'Apagar projeto',
            subtitle:
              total === 0 ? undefined : `As ${total} tarefas abertas vão pra ${INBOX_PROJECT_NAME}`,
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
          title: '',
          headerRight: () => (
            <HeaderButton
              icon="more"
              label="Mais opções do projeto"
              onPress={() => setSheet({ kind: 'project-menu' })}
            />
          ),
        }}
      />
      <View style={styles.header}>
        <View style={[styles.mark, { backgroundColor: withAlpha(project.color, 0.16) }]}>
          <AppText variant="titleM" style={{ color: project.color }} accessibilityElementsHidden>
            #
          </AppText>
        </View>
        <View style={styles.headerTexts}>
          <AppText variant="titleL" accessibilityRole="header" numberOfLines={2}>
            {project.name}
          </AppText>
          <AppText
            variant="caption"
            color={progress.overdue > 0 ? 'danger' : 'textMuted'}
            accessibilityLabel={`${projectSummary(progress)}. ${progress.done} concluídas.`}
          >
            {projectSummary(progress)}
          </AppText>
        </View>
      </View>
      {progress.open + progress.done > 0 ? (
        <View
          style={styles.progress}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Progresso: ${progress.done} de ${progress.open + progress.done} tarefas concluídas`}
          accessibilityValue={{ min: 0, max: 100, now: progress.percent }}
        >
          <View style={[styles.track, { backgroundColor: theme.surfaceActive }]}>
            <View
              style={[
                styles.fill,
                { backgroundColor: project.color, width: `${progress.percent}%` },
              ]}
            />
          </View>
          <AppText variant="caption" color="textMuted">
            {progress.done} de {progress.open + progress.done} feitas
          </AppText>
        </View>
      ) : null}

      {total === 0 && sections.length === 0 ? (
        <EmptyState
          kind="today"
          title={progress.done > 0 ? 'Tudo feito por aqui' : 'Projeto vazio'}
          message={
            progress.done > 0
              ? `${progress.done} ${progress.done === 1 ? 'tarefa concluída' : 'tarefas concluídas'}. Adicione outra quando surgir.`
              : 'Adicione tarefas, ou crie seções pra organizar por etapa.'
          }
        >
          <Button label="Adicionar tarefa" onPress={() => openCreate(project.id)} />
          <Button
            label="Nova seção"
            variant="ghost"
            onPress={() => setSheet({ kind: 'new-section' })}
          />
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
  icon: 'more';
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
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.s3 },
  mark: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTexts: { flex: 1, gap: 2 },
  progress: { gap: Space.s1 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  section: { gap: Space.s1 },
});
