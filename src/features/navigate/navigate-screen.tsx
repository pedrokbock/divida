import { type Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { DisplayFont, Spacing } from '@/constants/theme';
import { INBOX_PROJECT_ID, PRIORITIES } from '@/core/rules-engine';
import { useLabels, useOpenTasks, useProjects, useTaskLabelMap } from '@/features/tasks';
import { useTheme } from '@/hooks/use-theme';
import { router } from 'expo-router';

import {
  openCountByLabel,
  openCountByPriority,
  openCountByProject,
  PRIORITY_COLORS,
  taskCountLabel,
} from './group';
import { NavRow } from './ui';

type Entry = { label: string; hint: string; href: Href };

const MORE: Entry[] = [
  {
    label: 'Acertos',
    hint: 'Promessas arquivadas, com a justificativa, e as concluídas recentes.',
    href: '/acertos',
  },
  {
    label: 'Relatório',
    hint: 'Tempo de tela, aberturas evitadas, dívidas e saúde do bloqueio.',
    href: '/relatorio',
  },
  { label: 'Rotinas', hint: 'Tarefas que se repetem nos dias escolhidos.', href: '/rotinas' },
  {
    label: 'Saúde e permissões',
    hint: 'Passo a passo das permissões e da bateria, estado do serviço.',
    href: '/saude',
  },
  { label: 'Backup', hint: 'Exportar ou restaurar os dados num arquivo JSON.', href: '/backup' },
  { label: 'Ajustes', hint: 'Notificações, agenda, dados e sobre o app.', href: '/ajustes' },
];

const projectHref = (id: string): Href => ({ pathname: '/projeto/[id]', params: { id } });

// Aba Navegar: organização (Entrada, favoritos, projetos, etiquetas, prioridades)
// e o "mais". Contrato: export `NavigateScreen`, sem props.
export function NavigateScreen() {
  const theme = useTheme();
  const projects = useProjects();
  const labels = useLabels();
  const tasks = useOpenTasks();
  const labelMap = useTaskLabelMap();

  const byProject = openCountByProject(tasks);
  const byLabel = openCountByLabel(tasks, labelMap);
  const byPriority = openCountByPriority(tasks);

  const inbox = projects.find((p) => p.id === INBOX_PROJECT_ID);
  const others = projects.filter((p) => p.id !== INBOX_PROJECT_ID);
  const favorites = projects.filter((p) => p.favorite && p.id !== INBOX_PROJECT_ID);

  const projectRow = (p: { id: string; name: string; color: string }) => (
    <NavRow
      key={p.id}
      label={p.name}
      color={p.color}
      trailing={String(byProject[p.id] ?? 0)}
      href={projectHref(p.id)}
    />
  );

  return (
    <Screen tab>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          Navegar
        </Text>
      </View>

      <Section title="Entrada">
        <NavRow
          label={inbox?.name ?? 'Entrada'}
          color={inbox?.color}
          hint="Tarefas sem projeto."
          trailing={String(byProject[INBOX_PROJECT_ID] ?? 0)}
          href={projectHref(INBOX_PROJECT_ID)}
        />
      </Section>

      {favorites.length > 0 ? (
        <Section title="Favoritos">{favorites.map(projectRow)}</Section>
      ) : null}

      <Section title="Projetos" count={others.length}>
        {others.map(projectRow)}
        <Button
          label="Novo projeto"
          variant="secondary"
          onPress={() => router.push('/projeto/novo')}
        />
      </Section>

      <Section title="Etiquetas" count={labels.length}>
        {labels.map((l) => (
          <NavRow
            key={l.id}
            label={`@${l.name}`}
            color={l.color}
            trailing={String(byLabel[l.id] ?? 0)}
            href={{ pathname: '/etiqueta/[id]', params: { id: l.id } }}
          />
        ))}
        <Button
          label={labels.length === 0 ? 'Criar etiqueta' : 'Gerenciar etiquetas'}
          variant="secondary"
          onPress={() => router.push('/etiquetas')}
        />
      </Section>

      <Section title="Prioridades">
        {PRIORITIES.map((p) => (
          <NavRow
            key={p}
            label={`Prioridade P${p}`}
            color={PRIORITY_COLORS[p]}
            hint={taskCountLabel(byPriority[p])}
            href={{ pathname: '/prioridade/[p]', params: { p: String(p) } }}
          />
        ))}
      </Section>

      <Section title="Mais">
        {MORE.map((e) => (
          <NavRow key={e.label} label={e.label} hint={e.hint} href={e.href} />
        ))}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.one },
  title: { fontFamily: DisplayFont.bold, fontSize: 28 },
});
