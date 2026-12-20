import { StyleSheet, Text, View } from 'react-native';

import type { TaskPhase } from '@/core/rules-engine';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export const PHASE_LABEL: Record<TaskPhase, string> = {
  undated: 'Sem data',
  draft: 'Rascunho',
  locked: 'Travada',
  overdue: 'Atrasada',
  done: 'Concluída',
  archived: 'Arquivada',
};

/** Etiqueta colorida com a fase da tarefa. */
export function PhaseBadge({ phase }: { phase: TaskPhase }) {
  const theme = useTheme();

  const colors = {
    undated: { bg: theme.backgroundSelected, fg: theme.textSecondary },
    draft: { bg: theme.warningSoft, fg: theme.warning },
    locked: { bg: theme.backgroundSelected, fg: theme.text },
    overdue: { bg: theme.danger, fg: theme.onDanger },
    done: { bg: theme.successSoft, fg: theme.success },
    archived: { bg: theme.dangerSoft, fg: theme.danger },
  }[phase];

  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }]}>
      <Text style={[styles.text, { color: colors.fg }]}>{PHASE_LABEL[phase]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: 999,
  },
  text: {
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: 0.3,
  },
});
