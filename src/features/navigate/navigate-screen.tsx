import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppText, Card, type IconName } from '@/components/ui';
import { Space } from '@/constants/theme';
import { INBOX_PROJECT_ID, PRIORITIES } from '@/core/rules-engine';
import { reorderProjects } from '@/features/organize/actions';
import { toggleCollapsed, useCollapsed } from '@/features/organize/collapsed';
import { SectionHeader } from '@/features/organize/section-header';
import { ActionSheet, ReorderSheet } from '@/features/organize/sheets';
import { useLabels, useOpenTasks, useProjects, useTaskLabelMap } from '@/features/tasks';

import {
  openCountByLabel,
  openCountByPriority,
  openCountByProject,
  PRIORITY_COLORS,
  taskCountLabel,
} from './group';
import { ColorDot, NavRow } from './ui';

type Entry = { label: string; hint: string; href: Href; icon: IconName };

const SHORTCUTS: Entry[] = [
  {
    label: 'Concluídas',
    hint: 'Tudo o que você já fez, por dia de conclusão.',
    href: '/concluidas' as Href,
    icon: 'check-circle',
  },
  {
    label: 'Acertos',
    hint: 'Promessas arquivadas, com a justificativa.',
    href: '/acertos',
    icon: 'archive',
  },
  {
    label: 'Relatório',
    hint: 'Tempo de tela, aberturas evitadas e dívidas.',
    href: '/relatorio',
    icon: 'usage',
  },
  { label: 'Rotinas', hint: 'Tarefas que se repetem.', href: '/rotinas', icon: 'clock' },
  {
    label: 'Saúde e permissões',
    hint: 'Estado do bloqueio e passo a passo das permissões.',
    href: '/saude',
    icon: 'shield-check',
  },
  { label: 'Backup', hint: 'Exportar ou restaurar os dados.', href: '/backup', icon: 'folder' },
  {
    label: 'Configurações',
    hint: 'Notificações, agenda e dados.',
    href: '/ajustes',
    icon: 'settings',
  },
];

const KEY_FAVORITES = 'nav:favorites';
const KEY_PROJECTS = 'nav:projects';
const KEY_LABELS = 'nav:labels';

const projectHref = (id: string): Href => ({ pathname: '/projeto/[id]', params: { id } });

// Aba Navegar: Entrada, favoritos, projetos, etiquetas, prioridades e atalhos.
// Contrato: export `NavigateScreen`, sem props.
export function NavigateScreen() {
  const projects = useProjects();
  const labels = useLabels();
  const tasks = useOpenTasks();
  const labelMap = useTaskLabelMap();
  const collapsed = useCollapsed();
  const [projectMenu, setProjectMenu] = useState(false);
  const [reordering, setReordering] = useState(false);

  const byProject = openCountByProject(tasks);
  const byLabel = openCountByLabel(tasks, labelMap);
  const byPriority = openCountByPriority(tasks);

  const inbox = projects.find((p) => p.id === INBOX_PROJECT_ID);
  const others = projects.filter((p) => p.id !== INBOX_PROJECT_ID);
  const favorites = others.filter((p) => p.favorite);

  const projectRows = (list: typeof others) => (
    <Card style={styles.group}>
      {list.map((p, i) => (
        <NavRow
          key={p.id}
          label={p.name}
          color={p.color}
          divider={i < list.length - 1}
          trailing={String(byProject[p.id] ?? 0)}
          href={projectHref(p.id)}
        />
      ))}
    </Card>
  );

  return (
    <Screen tab>
      <AppText variant="titleL" accessibilityRole="header">
        Navegar
      </AppText>

      <Card style={styles.group}>
        <NavRow
          label={inbox?.name ?? 'Entrada'}
          icon="grid"
          trailing={String(byProject[INBOX_PROJECT_ID] ?? 0)}
          href={projectHref(INBOX_PROJECT_ID)}
        />
      </Card>

      {favorites.length > 0 ? (
        <View style={styles.block}>
          <SectionHeader
            title="Favoritos"
            count={favorites.length}
            collapsed={collapsed.has(KEY_FAVORITES)}
            onToggle={() => toggleCollapsed(KEY_FAVORITES)}
          />
          {collapsed.has(KEY_FAVORITES) ? null : projectRows(favorites)}
        </View>
      ) : null}

      <View style={styles.block}>
        <SectionHeader
          title="Projetos"
          count={others.length}
          collapsed={collapsed.has(KEY_PROJECTS)}
          onToggle={() => toggleCollapsed(KEY_PROJECTS)}
          onAdd={() => router.push('/projeto/novo')}
          addLabel="Novo projeto"
          onMenu={others.length > 1 ? () => setProjectMenu(true) : undefined}
        />
        {collapsed.has(KEY_PROJECTS) ? null : others.length > 0 ? (
          projectRows(others)
        ) : (
          <AppText variant="body" color="textMuted">
            Nenhum projeto ainda. Toque no + para criar o primeiro.
          </AppText>
        )}
      </View>

      <View style={styles.block}>
        <SectionHeader
          title="Etiquetas"
          count={labels.length}
          collapsed={collapsed.has(KEY_LABELS)}
          onToggle={() => toggleCollapsed(KEY_LABELS)}
          onAdd={() => router.push('/etiquetas')}
          addLabel={labels.length === 0 ? 'Criar etiqueta' : 'Gerenciar etiquetas'}
        />
        {collapsed.has(KEY_LABELS) ? null : labels.length > 0 ? (
          <Card style={styles.group}>
            {labels.map((l, i) => (
              <NavRow
                key={l.id}
                label={l.name}
                color={l.color}
                glyph="@"
                divider={i < labels.length - 1}
                trailing={String(byLabel[l.id] ?? 0)}
                href={{ pathname: '/etiqueta/[id]', params: { id: l.id } }}
              />
            ))}
          </Card>
        ) : (
          <AppText variant="body" color="textMuted">
            Etiquetas marcam tarefas de projetos diferentes, como @casa.
          </AppText>
        )}
      </View>

      <View style={styles.block}>
        <AppText variant="titleS">Prioridades</AppText>
        <Card style={styles.group}>
          {PRIORITIES.map((p, i) => (
            <NavRow
              key={p}
              label={`Prioridade P${p}`}
              hint={taskCountLabel(byPriority[p])}
              divider={i < PRIORITIES.length - 1}
              onPress={() => router.push({ pathname: '/prioridade/[p]', params: { p: String(p) } })}
              color={PRIORITY_COLORS[p]}
              glyph="#"
            />
          ))}
        </Card>
      </View>

      <View style={styles.block}>
        <AppText variant="titleS">Mais</AppText>
        <Card style={styles.group}>
          {SHORTCUTS.map((e, i) => (
            <NavRow
              key={e.label}
              label={e.label}
              hint={e.hint}
              icon={e.icon}
              divider={i < SHORTCUTS.length - 1}
              href={e.href}
            />
          ))}
        </Card>
      </View>

      <ActionSheet
        visible={projectMenu}
        title="Projetos"
        actions={[
          {
            key: 'reorder',
            label: 'Reordenar projetos',
            icon: 'subtask',
            onPress: () => setReordering(true),
          },
          {
            key: 'new',
            label: 'Novo projeto',
            icon: 'plus',
            onPress: () => router.push('/projeto/novo'),
          },
        ]}
        onClose={() => setProjectMenu(false)}
      />
      <ReorderSheet
        visible={reordering}
        title="Reordenar projetos"
        items={others}
        renderLeading={(p) => <ColorDot color={p.color} />}
        onReorder={(ids) => void reorderProjects(ids)}
        onClose={() => setReordering(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { padding: 0 },
  block: { gap: Space.s1 },
});
