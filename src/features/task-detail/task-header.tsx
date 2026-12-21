// Topo do detalhe da tarefa no padrão Todoist: caminho "Projeto / Seção" (toca pra
// mover), círculo de concluir com o título grande e as linhas de data, prioridade,
// etiquetas e duração, cada uma abrindo a sua folha de edição.
import { useState, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { formatWhen } from '@/components/format';
import { dueLine } from '@/components/task-row';
import { AppText, Button, Checkbox, FilterChip, Icon, Sheet, type IconName } from '@/components/ui';
import { PriorityColors, Radius, Space } from '@/constants/theme';
import {
  DURATION_PRESETS,
  formatDuration,
  INBOX_PROJECT_ID,
  type DueInput,
  type Priority,
  type Result,
} from '@/core/rules-engine';
import { OWN_REMINDER_CHOICES, ownReminderLabel } from '@/features/notifications/schedule';
import { DateSheet } from '@/features/quick-create/date-sheet';
import { isoOfInstant } from '@/features/quick-create/calendar-logic';
import type { DateChoice } from '@/features/quick-create/to-input';
import {
  moveTask,
  setTaskDate,
  setTaskDetails,
  setTaskLabels,
  setTaskPriority,
  useLabels,
  useProjects,
  useSections,
  useTaskLabelMap,
  type TaskView,
} from '@/features/tasks';
import { plannedOrDue, priorityName } from '@/features/tasks/view-extra';
import { useTheme } from '@/hooks/use-theme';
import { utcOffset } from '@/lib/clock';

type SheetName = 'move' | 'priority' | 'labels' | 'duration' | 'reminder' | null;

type Props = {
  task: TaskView;
  now: number;
  onComplete: () => void;
  onError: (message: string | null) => void;
  /** Selo da fase (rascunho, travada...), mostrado ao lado do caminho. */
  badge?: ReactNode;
};

function choiceToDue(choice: DateChoice): DueInput | null {
  if (choice.kind === 'none') return null;
  if (choice.kind === 'timed') return { kind: 'timed', dueAt: choice.dueAt };
  return { kind: 'end_of_day', day: choice.day };
}

export function TaskHeader({ task, now, onComplete, onError, badge }: Props) {
  const theme = useTheme();
  const offset = utcOffset(now);
  const projects = useProjects();
  const sections = useSections();
  const labels = useLabels();
  const labelMap = useTaskLabelMap();
  const [sheet, setSheet] = useState<SheetName>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [moveProject, setMoveProject] = useState(task.projectId);

  const open = task.status === 'open';
  const editable = open;
  const canMove = open && !task.isStep;
  const project = projects.find((p) => p.id === task.projectId);
  const section = sections.find((s) => s.id === task.sectionId);
  const projectName = project
    ? project.id === INBOX_PROJECT_ID
      ? 'Entrada'
      : project.name
    : 'Entrada';
  const path = section ? `${projectName} / ${section.name}` : projectName;
  const taskLabelIds = labelMap[task.id] ?? [];
  const taskLabels = labels.filter((l) => taskLabelIds.includes(l.id));
  const priorityColor = PriorityColors[task.priority];

  async function act<T>(action: () => Promise<Result<T>>): Promise<boolean> {
    onError(null);
    try {
      const result = await action();
      if (!result.ok) {
        onError(result.error);
        return false;
      }
      return true;
    } catch (e) {
      onError(`Algo deu errado: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    }
  }

  const planned = plannedOrDue(task);
  // Lembrete próprio só em tarefa aberta que cobra (com prazo e que não é passo).
  const canRemind = open && task.dueAt !== null && !task.isStep;
  const showPlanned =
    task.dueAt !== null && task.plannedAt !== null && task.plannedAt !== task.dueAt;
  const dateValue: DateChoice | null =
    planned === null
      ? { kind: 'none' }
      : task.kind === 'timed'
        ? { kind: 'timed', dueAt: planned }
        : { kind: 'end_of_day', day: isoOfInstant(planned, offset) };

  return (
    <View style={styles.root}>
      <View style={styles.pathRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Local da tarefa: ${path}`}
          accessibilityHint={canMove ? 'Toque pra mover de projeto ou seção' : undefined}
          disabled={!canMove}
          onPress={() => {
            setMoveProject(task.projectId);
            setSheet('move');
          }}
          style={styles.path}
        >
          <Icon name="folder" size={16} color={project?.color ?? theme.textMuted} />
          <AppText variant="label" color="textMuted" numberOfLines={1} style={styles.pathText}>
            {path}
          </AppText>
          {canMove ? <Icon name="chevron-down" size={16} color={theme.textMuted} /> : null}
        </Pressable>
        {badge}
      </View>

      <View style={styles.titleRow}>
        <Checkbox
          checked={task.status === 'done'}
          onChange={(next) => {
            if (next) onComplete();
          }}
          disabled={!open}
          priority={task.priority}
          label={task.title}
        />
        <AppText variant="titleL" accessibilityRole="header" style={styles.title}>
          {task.title}
        </AppText>
      </View>

      <View style={[styles.rows, { borderColor: theme.border }]}>
        <MetaRow
          icon="calendar"
          label="Data"
          value={dueLine(task, now)}
          valueColor={task.phase === 'overdue' ? theme.danger : undefined}
          onPress={editable && !task.isStep ? () => setDateOpen(true) : undefined}
        />
        {showPlanned ? (
          <MetaRow
            icon="calendar"
            label="Planejada"
            value={formatWhen(task.plannedAt as number, now)}
          />
        ) : null}
        <MetaRow
          icon="flag"
          label="Prioridade"
          value={priorityName(task.priority)}
          valueColor={task.priority === 4 ? undefined : priorityColor}
          onPress={editable ? () => setSheet('priority') : undefined}
        />
        <MetaRow
          icon="label"
          label="Etiquetas"
          value={taskLabels.length > 0 ? taskLabels.map((l) => `@${l.name}`).join(' ') : 'Nenhuma'}
          onPress={editable ? () => setSheet('labels') : undefined}
        />
        <MetaRow
          icon="clock"
          label="Duração"
          value={task.durationMin ? formatDuration(task.durationMin) : 'Sem duração'}
          onPress={task.status !== 'archived' ? () => setSheet('duration') : undefined}
          last={!canRemind}
        />
        {canRemind ? (
          <MetaRow
            icon="bell"
            label="Lembrete"
            value={
              task.reminderOffsetMin === null
                ? 'Sem lembrete'
                : (ownReminderLabel(task.reminderOffsetMin) ??
                  `${task.reminderOffsetMin} min antes`)
            }
            onPress={() => setSheet('reminder')}
            last
          />
        ) : null}
      </View>

      <DateSheet
        visible={dateOpen}
        onClose={() => setDateOpen(false)}
        value={dateValue}
        now={now}
        offset={offset}
        todayAsDefault={false}
        allowNone={task.dueAt !== null}
        title={task.dueAt === null ? 'Data da tarefa' : 'Data planejada'}
        onPick={(choice) => {
          if (choice === null) return;
          const apply = () => void act(() => setTaskDate(task.id, choiceToDue(choice)));
          if (task.dueAt === null && choice.kind !== 'none') {
            // Primeira data vira o prazo final e a tarefa passa a cobrar (ADR 0014).
            Alert.alert(
              'Dar uma data à tarefa?',
              'Essa data vira o prazo final. A partir daí a tarefa cobra: se vencer sem estar feita, bloqueia os vídeos curtos.',
              [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Dar a data', onPress: apply },
              ],
            );
            return;
          }
          apply();
        }}
      />

      <Sheet visible={sheet === 'move'} onClose={() => setSheet(null)} title="Mover para">
        <View style={styles.sheetBody}>
          <View style={styles.wrap}>
            {projects.map((p) => (
              <FilterChip
                key={p.id}
                label={p.id === INBOX_PROJECT_ID ? 'Entrada' : p.name}
                icon="folder"
                selected={p.id === moveProject}
                onPress={() => setMoveProject(p.id)}
              />
            ))}
          </View>
          <View style={styles.wrap}>
            <FilterChip
              label="Sem seção"
              selected={moveProject !== task.projectId || task.sectionId === null}
              onPress={() => {
                setSheet(null);
                void act(() => moveTask(task.id, moveProject, null));
              }}
            />
            {sections
              .filter((s) => s.projectId === moveProject)
              .map((s) => (
                <FilterChip
                  key={s.id}
                  label={s.name}
                  selected={s.id === task.sectionId}
                  onPress={() => {
                    setSheet(null);
                    void act(() => moveTask(task.id, moveProject, s.id));
                  }}
                />
              ))}
          </View>
          <AppText variant="caption" color="textMuted">
            Escolha o projeto e depois a seção. Os passos vão junto.
          </AppText>
        </View>
      </Sheet>

      <Sheet visible={sheet === 'priority'} onClose={() => setSheet(null)} title="Prioridade">
        <View style={styles.sheetBody}>
          {([1, 2, 3, 4] as Priority[]).map((p) => (
            <Pressable
              key={p}
              accessibilityRole="button"
              accessibilityState={{ selected: task.priority === p }}
              onPress={() => {
                setSheet(null);
                void act(() => setTaskPriority(task.id, p));
              }}
              style={styles.option}
            >
              <Icon name="flag" size={20} color={p === 4 ? theme.textMuted : PriorityColors[p]} />
              <AppText variant="bodyMedium" style={styles.optionText}>
                {priorityName(p)}
              </AppText>
              {task.priority === p ? (
                <Icon name="check" size={20} color={theme.primaryInk} />
              ) : null}
            </Pressable>
          ))}
        </View>
      </Sheet>

      <Sheet visible={sheet === 'labels'} onClose={() => setSheet(null)} title="Etiquetas">
        <View style={styles.sheetBody}>
          {labels.length === 0 ? (
            <AppText color="textMuted">Sem etiquetas ainda. Crie em Navegar, Etiquetas.</AppText>
          ) : (
            <View style={styles.wrap}>
              {labels.map((l) => {
                const on = taskLabelIds.includes(l.id);
                return (
                  <FilterChip
                    key={l.id}
                    label={`@${l.name}`}
                    selected={on}
                    onPress={() =>
                      void act(() =>
                        setTaskLabels(
                          task.id,
                          on ? taskLabelIds.filter((id) => id !== l.id) : [...taskLabelIds, l.id],
                        ),
                      )
                    }
                  />
                );
              })}
            </View>
          )}
          <Button label="Pronto" size="md" onPress={() => setSheet(null)} />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'reminder'} onClose={() => setSheet(null)} title="Lembrete">
        <View style={styles.sheetBody}>
          <AppText variant="caption" color="textMuted">
            Só avisa: não muda o prazo nem a dívida. Vale além dos avisos automáticos.
          </AppText>
          <View style={styles.wrap}>
            {OWN_REMINDER_CHOICES.map((c) => (
              <FilterChip
                key={c.minutes}
                label={c.label}
                selected={task.reminderOffsetMin === c.minutes}
                onPress={() => {
                  setSheet(null);
                  void act(() => setTaskDetails(task.id, { reminderOffsetMin: c.minutes }));
                }}
              />
            ))}
          </View>
          {task.reminderOffsetMin !== null ? (
            <Button
              label="Remover lembrete"
              variant="ghost"
              size="md"
              onPress={() => {
                setSheet(null);
                void act(() => setTaskDetails(task.id, { reminderOffsetMin: null }));
              }}
            />
          ) : null}
        </View>
      </Sheet>

      <Sheet visible={sheet === 'duration'} onClose={() => setSheet(null)} title="Duração">
        <View style={styles.sheetBody}>
          <AppText variant="caption" color="textMuted">
            Só planejamento: a duração não muda prazo nem dívida.
          </AppText>
          <View style={styles.wrap}>
            {DURATION_PRESETS.map((m) => (
              <FilterChip
                key={m}
                label={formatDuration(m)}
                selected={task.durationMin === m}
                onPress={() => {
                  setSheet(null);
                  void act(() => setTaskDetails(task.id, { durationMin: m }));
                }}
              />
            ))}
          </View>
          {task.durationMin ? (
            <Button
              label="Remover duração"
              variant="ghost"
              size="md"
              onPress={() => {
                setSheet(null);
                void act(() => setTaskDetails(task.id, { durationMin: null }));
              }}
            />
          ) : null}
        </View>
      </Sheet>
    </View>
  );
}

function MetaRow({
  icon,
  label,
  value,
  valueColor,
  onPress,
  last,
}: {
  icon: IconName;
  label: string;
  value: string;
  valueColor?: string;
  onPress?: () => void;
  last?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${label}: ${value}`}
      disabled={!onPress}
      onPress={onPress}
      style={[
        styles.metaRow,
        !last && { borderBottomColor: theme.border, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}
    >
      <Icon name={icon} size={20} color={theme.textMuted} />
      <AppText variant="bodyMedium" color="textMuted" style={styles.metaLabel}>
        {label}
      </AppText>
      <AppText
        variant="bodyMedium"
        numberOfLines={2}
        style={[styles.metaValue, { color: valueColor ?? theme.text }]}
      >
        {value}
      </AppText>
      {onPress ? <Icon name="chevron-right" size={18} color={theme.textFaint} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { gap: Space.s3 },
  pathRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.s2,
  },
  path: { flexDirection: 'row', alignItems: 'center', gap: Space.s2, minHeight: 48, flexShrink: 1 },
  pathText: { flexShrink: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.s2 },
  title: { flex: 1, paddingTop: Space.s2 },
  rows: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Space.s3, minHeight: 52 },
  metaLabel: { width: 96 },
  metaValue: { flex: 1, textAlign: 'right' },
  sheetBody: { gap: Space.s3, paddingBottom: Space.s3 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.s2 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.s3,
    minHeight: 52,
    borderRadius: Radius.sm,
  },
  optionText: { flex: 1 },
});
