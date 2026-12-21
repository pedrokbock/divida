// "Adicionar tarefa" no fim de cada seção: abre /criar já com projeto e seção.
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { AppText, Icon } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Parâmetros de /criar pra criar dentro de um projeto (e seção). O painel de criação os lê. */
export function createParams(projectId: string, sectionId: string | null) {
  return sectionId ? { projectId, sectionId } : { projectId };
}

export function openCreate(projectId: string, sectionId: string | null = null): void {
  router.push({ pathname: '/criar', params: createParams(projectId, sectionId) });
}

export function AddTaskRow({
  projectId,
  sectionId,
}: {
  projectId: string;
  sectionId: string | null;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Adicionar tarefa"
      onPress={() => openCreate(projectId, sectionId)}
      style={styles.row}
    >
      <Icon name="plus" size={20} color={theme.primaryInk} />
      <AppText variant="bodyMedium" color="primaryInk">
        Adicionar tarefa
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.s2, minHeight: 48 },
});
