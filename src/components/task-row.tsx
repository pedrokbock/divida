import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { TaskView } from '@/features/tasks';
import { dateHint, formatSteps, PRIORITY_COLOR, priorityName } from '@/features/tasks/view-extra';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { capitalize, formatDay, formatDistance, formatLocksIn, formatWhen } from './format';
import { useTaskRowMeta, type RowMeta } from './task-hooks';
import { completeWithUndo } from './undo-toast';

/** Linha de vencimento por extenso, de acordo com a fase. */
export function dueLine(task: TaskView, now: number): string {
  const due = task.dueAt;
  if (due === null) {
    return task.phase === 'done' && task.doneAt !== null
      ? `Concluída ${formatWhen(task.doneAt, now)}`
      : 'Sem data';
  }
  switch (task.phase) {
    case 'overdue':
      return `Venceu ${formatWhen(due, now)}, há ${formatDistance(due, now)}`;
    case 'done':
      return task.doneAt !== null
        ? `Concluída ${formatWhen(task.doneAt, now)}`
        : `Vencia ${formatWhen(due, now)}`;
    case 'archived':
      return `Venceu ${formatWhen(due, now)}`;
    default:
      return `Vence ${formatWhen(due, now)}`;
  }
}

/** Texto extra da fase: contagem do rascunho ou explicação curta. */
export function phaseLine(task: TaskView, now: number): string | null {
  switch (task.phase) {
    case 'draft':
      return `${formatLocksIn(task.draftEndsAt, now)}; até lá dá pra editar ou apagar`;
    case 'locked':
      return 'Promessa travada: só concluir';
    case 'overdue':
      return 'Bloqueando os vídeos curtos';
    default:
      return null;
  }
}

/** Linha curta embaixo do título, no formato da lista (direção Grafite). */
export function rowSubtitle(task: TaskView, now: number): string {
  const due = task.dueAt;
  if (due === null) return capitalize(dueLine(task, now));
  switch (task.phase) {
    case 'overdue':
      return `Venceu ${formatWhen(due, now)} · conclua ou arquive`;
    case 'draft':
      return `Vence ${formatWhen(due, now)} · ${formatLocksIn(task.draftEndsAt, now)}`;
    case 'locked':
      return `Vence ${formatWhen(due, now)} · travada`;
    default:
      return capitalize(dueLine(task, now));
  }
}

type TaskRowProps = {
  task: TaskView;
  now: number;
  onPress: () => void;
  /** Projeto, etiquetas e passos. Sem isto a linha mesma busca (mais lento em lista grande). */
  meta?: RowMeta;
};

/**
 * Item de lista de tarefa: caixa de concluir (borda na cor da prioridade), título,
 * linha de prazo e fase, e uma linha de detalhes (projeto, etiquetas, passos, selo
 * de data). Concluir pela caixa mostra a faixa "Concluída. Desfazer".
 */
export function TaskRow(props: TaskRowProps) {
  return props.meta ? <TaskRowView {...props} meta={props.meta} /> : <TaskRowWithMeta {...props} />;
}

function TaskRowWithMeta(props: TaskRowProps) {
  const meta = useTaskRowMeta()(props.task);
  return <TaskRowView {...props} meta={meta} />;
}

function TaskRowView({ task, now, onPress, meta }: TaskRowProps & { meta: RowMeta }) {
  const theme = useTheme();
  const overdue = task.phase === 'overdue';
  const done = task.phase === 'done';
  const open = task.status === 'open';
  const hint = dateHint(task, now);
  const subtitle = hint === 'undated' ? null : rowSubtitle(task, now);
  const priorityColor = PRIORITY_COLOR[task.priority];
  const details = [
    task.priority !== 4 ? priorityName(task.priority) : null,
    meta.project ? meta.project.name : null,
    meta.steps ? `${formatSteps(meta.steps)} passos` : null,
    hint === 'undated' ? 'sem data' : null,
    hint === 'planned-passed' ? 'data planejada passou' : null,
    ...meta.labels.map((l) => `etiqueta ${l.name}`),
  ].filter((d): d is string => d !== null);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[task.title, subtitle, ...details].filter(Boolean).join('. ') + '.'}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: done ? 'transparent' : theme.backgroundElement,
          borderColor: overdue ? theme.danger : 'transparent',
          opacity: done ? 0.55 : pressed ? 0.75 : 1,
        },
      ]}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`Concluir ${task.title}`}
        accessibilityState={{ checked: done, disabled: !open }}
        disabled={!open}
        onPress={() => void completeWithUndo(task)}
        hitSlop={12}
        style={[
          styles.check,
          done
            ? { backgroundColor: theme.primary, borderColor: theme.primary }
            : {
                borderColor: overdue ? theme.danger : (priorityColor ?? theme.backgroundSelected),
                backgroundColor: priorityColor && !overdue ? `${priorityColor}22` : undefined,
              },
        ]}
      >
        {done ? <Text style={[styles.checkMark, { color: theme.onPrimary }]}>✓</Text> : null}
      </Pressable>
      <View style={styles.body}>
        <Text
          style={[styles.title, { color: theme.text }, done && styles.doneTitle]}
          numberOfLines={3}
        >
          {task.title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: overdue ? theme.danger : theme.textSecondary }]}>
            {subtitle}
          </Text>
        ) : null}
        {hint !== null || meta.project || meta.labels.length > 0 || meta.steps ? (
          <View style={styles.chips}>
            {hint === 'undated' ? (
              <Chip text="Sem data" color={theme.textSecondary} bg={theme.backgroundSelected} />
            ) : null}
            {hint === 'planned-passed' && task.plannedAt !== null ? (
              <Chip
                text={`Era pra ${formatDay(task.plannedAt, now)}`}
                color={theme.danger}
                bg={theme.dangerSoft}
              />
            ) : null}
            {meta.steps ? (
              <Chip
                text={`☑ ${formatSteps(meta.steps)}`}
                color={theme.textSecondary}
                bg={theme.backgroundSelected}
              />
            ) : null}
            {meta.project ? (
              <Chip text={meta.project.name} dot={meta.project.color} color={theme.textSecondary} />
            ) : null}
            {meta.labels.map((l) => (
              <Chip key={l.id} text={l.name} color={l.color} bg={`${l.color}26`} />
            ))}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function Chip({
  text,
  color,
  bg,
  dot,
}: {
  text: string;
  color: string;
  bg?: string;
  dot?: string;
}) {
  return (
    <View style={[styles.chip, bg ? { backgroundColor: bg } : null]}>
      {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
      <Text numberOfLines={1} style={[styles.chipText, { color }]}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: 14,
    paddingHorizontal: Spacing.three,
    borderRadius: 16,
    borderWidth: 1,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { fontSize: 15, fontWeight: 800, lineHeight: 18 },
  body: { flex: 1, gap: 3 },
  title: { fontSize: 16, fontWeight: 600, lineHeight: 21 },
  doneTitle: { textDecorationLine: 'line-through' },
  subtitle: { fontSize: 13, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    maxWidth: '100%',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontSize: 12, fontWeight: 600 },
});
