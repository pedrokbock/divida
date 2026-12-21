import { addDays, format } from 'date-fns';
import { useRef } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, {
  SwipeDirection,
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';

import { AppText, Checkbox, Icon } from '@/components/ui';
import { Duration, ProjectColors, Radius, Space } from '@/constants/theme';
import { deleteTask, setTaskDate, type TaskView } from '@/features/tasks';
import { rowDate, type DateTone } from '@/features/tasks/row-date';
import { swipeActions } from '@/features/tasks/swipe';
import { formatSteps } from '@/features/tasks/view-extra';
import { canUndo, undoStore } from '@/features/tasks/undo-store';
import { useTheme } from '@/hooks/use-theme';

import { capitalize, formatDistance, formatLocksIn, formatWhen } from './format';
import { useTaskRowMeta, type RowMeta } from './task-hooks';
import { completeWithUndo, undoCompletion } from './undo-toast';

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

/** Linha curta embaixo do título (usada em outras telas e no rótulo de acessibilidade). */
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
 * Linha de tarefa no estilo Todoist: círculo de concluir (cor da prioridade, mantida
 * mesmo atrasada), título, e embaixo a data colorida, passos e etiquetas à esquerda,
 * projeto à direita. Deslizar pra direita conclui; pra esquerda: "Amanhã" (muda só a
 * data planejada) e "Excluir" (só enquanto rascunho ou sem data). Concluir abre a faixa
 * de desfazer por 5 min.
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
  const reduced = useReducedMotion();
  const swipeRef = useRef<SwipeableMethods>(null);
  const done = task.status === 'done';
  const open = task.status === 'open';
  const date = rowDate(task, now);
  const actions = swipeActions(task, now);
  const tone: Record<DateTone, string> = {
    danger: theme.danger,
    success: theme.success,
    warning: theme.warning,
    violet: ProjectColors.violet,
    muted: theme.textMuted,
  };
  const dateColor = date ? tone[date.tone] : theme.textMuted;
  const freeUndo = done && canUndo(undoStore.getState(), task.id, now);

  const a11y = [
    task.title,
    rowSubtitle(task, now),
    meta.project ? `Projeto ${meta.project.name}` : null,
    meta.steps ? `${formatSteps(meta.steps)} passos` : null,
    ...meta.labels.map((l) => `etiqueta ${l.name}`),
    task.priority !== 4 ? `prioridade ${task.priority}` : null,
  ]
    .filter(Boolean)
    .join('. ');

  function closeSwipe() {
    swipeRef.current?.close();
  }

  async function tomorrow() {
    closeSwipe();
    const day = format(addDays(now, 1), 'yyyy-MM-dd');
    const result = await setTaskDate(task.id, { kind: 'end_of_day', day });
    if (!result.ok) Alert.alert('Não deu pra mudar a data', result.error);
  }

  function remove() {
    closeSwipe();
    Alert.alert('Excluir tarefa?', `"${task.title}" some de vez. Só dá enquanto é rascunho.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () =>
          void deleteTask(task.id).then((r) => {
            if (!r.ok) Alert.alert('Não deu pra excluir', r.error);
          }),
      },
    ]);
  }

  const content = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y + '.'}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? theme.surface : theme.bg, borderBottomColor: theme.border },
      ]}
    >
      <Checkbox
        checked={done}
        priority={task.priority}
        label={task.title}
        disabled={!open && !freeUndo}
        onChange={(next) => {
          if (next) void completeWithUndo(task);
          else if (freeUndo) void undoCompletion(task.id, task.title);
        }}
      />
      <View style={styles.body}>
        <AppText
          variant="bodyMedium"
          color={done ? 'textMuted' : 'text'}
          style={done ? styles.doneTitle : undefined}
          numberOfLines={3}
        >
          {task.title}
        </AppText>
        <View style={styles.meta}>
          <View style={styles.metaLeft}>
            {date ? (
              <View style={styles.inline}>
                <Icon name="calendar" size={12} color={dateColor} />
                <AppText variant="caption" style={{ color: dateColor }} numberOfLines={1}>
                  {date.label}
                </AppText>
              </View>
            ) : null}
            {meta.steps ? (
              <View style={styles.inline}>
                <Icon name="subtask" size={12} color={theme.textMuted} />
                <AppText variant="caption" color="textMuted">
                  {formatSteps(meta.steps)}
                </AppText>
              </View>
            ) : null}
            {task.phase === 'draft' ? (
              <Icon name="lock-open" size={12} color={theme.textMuted} />
            ) : null}
            {meta.labels.map((l) => (
              <AppText key={l.id} variant="caption" style={{ color: l.color }} numberOfLines={1}>
                {l.name}
              </AppText>
            ))}
          </View>
          {meta.project ? (
            <View style={styles.project}>
              <AppText
                variant="caption"
                color="textMuted"
                numberOfLines={1}
                style={styles.flexText}
              >
                {meta.project.name}
              </AppText>
              <View style={[styles.dot, { backgroundColor: meta.project.color }]} />
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );

  const swipeable =
    actions.complete || actions.tomorrow || actions.remove || actions.overdueHint ? (
      <ReanimatedSwipeable
        ref={swipeRef}
        friction={2}
        overshootLeft={false}
        overshootRight={false}
        leftThreshold={80}
        rightThreshold={40}
        renderLeftActions={
          actions.complete
            ? () => (
                <View style={[styles.action, { backgroundColor: theme.success }]}>
                  <Icon name="check" size={22} color={theme.onPrimary} />
                  <AppText variant="label" style={{ color: theme.onPrimary }}>
                    Concluir
                  </AppText>
                </View>
              )
            : undefined
        }
        renderRightActions={
          actions.tomorrow || actions.remove || actions.overdueHint
            ? () => (
                <View style={styles.actionsRight}>
                  {actions.overdueHint ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Atrasada: conclua ou abra a tarefa"
                      onPress={() => {
                        closeSwipe();
                        onPress();
                      }}
                      style={[styles.hint, { backgroundColor: theme.surface }]}
                    >
                      <Icon name="lock" size={18} color={theme.textMuted} />
                      <AppText variant="caption" color="textMuted" style={styles.hintText}>
                        Atrasada: conclua ou abra a tarefa
                      </AppText>
                    </Pressable>
                  ) : null}
                  {actions.tomorrow ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Mudar ${task.title} para amanhã`}
                      onPress={() => void tomorrow()}
                      style={[styles.action, { backgroundColor: theme.warning }]}
                    >
                      <Icon name="calendar" size={22} color={theme.onPrimary} />
                      <AppText variant="label" style={{ color: theme.onPrimary }}>
                        Amanhã
                      </AppText>
                    </Pressable>
                  ) : null}
                  {actions.remove ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Excluir ${task.title}`}
                      onPress={remove}
                      style={[styles.action, { backgroundColor: theme.danger }]}
                    >
                      <Icon name="trash" size={22} color={theme.onDanger} />
                      <AppText variant="label" style={{ color: theme.onDanger }}>
                        Excluir
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              )
            : undefined
        }
        onSwipeableOpen={(direction) => {
          if (direction === SwipeDirection.RIGHT && actions.complete) {
            closeSwipe();
            void completeWithUndo(task);
          }
        }}
      >
        {content}
      </ReanimatedSwipeable>
    ) : (
      content
    );

  return (
    <Animated.View
      layout={reduced ? undefined : LinearTransition.duration(Duration.base)}
      exiting={reduced ? undefined : FadeOut.duration(Duration.base)}
      style={{ opacity: done ? 0.6 : 1 }}
    >
      {swipeable}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: Space.s2,
    paddingRight: Space.s2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  body: { flex: 1, gap: 2, paddingVertical: Space.s2 },
  doneTitle: { textDecorationLine: 'line-through' },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.s3,
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Space.s3,
    flex: 1,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  project: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '40%' },
  flexText: { flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: Radius.full },
  action: {
    width: 88,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  actionsRight: { flexDirection: 'row' },
  hint: {
    width: 168,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: Space.s3,
  },
  hintText: { textAlign: 'center' },
});
