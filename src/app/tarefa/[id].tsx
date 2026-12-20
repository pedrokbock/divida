import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { DueAtPicker } from '@/components/due-at-picker';
import { EmptyState } from '@/components/empty-state';
import {
  endOfLocalDay,
  formatDistance,
  formatLocksIn,
  formatTime,
  formatWhen,
  KIND_LABEL,
  nextSlot,
} from '@/components/format';
import { Notice } from '@/components/notice';
import { PhaseBadge } from '@/components/phase-badge';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import {
  defaultTimedDueAt,
  TaskForm,
  toNewTaskInput,
  type TaskFormValue,
} from '@/components/task-form';
import { SubtaskList } from '@/components/subtask-list';
import { TaskDates } from '@/components/task-dates';
import { useTaskRowMeta } from '@/components/task-hooks';
import { TaskOrganizer } from '@/components/task-organizer';
import { dueLine } from '@/components/task-row';
import { TextField } from '@/components/text-field';
import { ARCHIVE_REASON_MIN_LENGTH, MAX_RESCHEDULES, type Result } from '@/core/rules-engine';
import { PRIORITY_COLOR, priorityName, canUndoFree } from '@/features/tasks/view-extra';
import {
  archiveTask,
  completeTask,
  deleteTask,
  editTask,
  repeatTaskTomorrow,
  rescheduleTask,
  uncompleteTask,
  useTask,
  type TaskView,
} from '@/features/tasks';
import { DisplayFont, Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

type Busy = 'complete' | 'edit' | 'delete' | 'reschedule' | 'archive' | null;

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const task = useTask(id ?? '');
  const now = useNow(15_000);

  if (!task) {
    return (
      <Screen>
        {task === null ? (
          <EmptyState
            title="Tarefa não encontrada"
            message="Ela pode ter sido apagada enquanto era rascunho."
          >
            <Button label="Voltar" variant="secondary" onPress={() => router.back()} />
          </EmptyState>
        ) : (
          <ActivityIndicator accessibilityLabel="Carregando tarefa" style={styles.loading} />
        )}
      </Screen>
    );
  }

  return <TaskDetail task={task} now={now} />;
}

function TaskDetail({ task, now }: { task: TaskView; now: number }) {
  const theme = useTheme();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);

  /** Roda uma ação que devolve Result, cuidando do carregando e do erro. */
  async function run<T>(kind: Exclude<Busy, null>, action: () => Promise<Result<T>>) {
    setBusy(kind);
    setError(null);
    try {
      const result = await action();
      if (!result.ok) setError(result.error);
      return result.ok;
    } catch (e) {
      setError(`Algo deu errado: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    } finally {
      setBusy(null);
    }
  }

  const complete = () => void run('complete', () => completeTask(task.id));
  const meta = useTaskRowMeta()(task);
  const open = task.status === 'open';
  const priorityColor = PRIORITY_COLOR[task.priority];

  return (
    <Screen>
      <View style={styles.summary}>
        <PhaseBadge phase={task.phase} />
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          {task.title}
        </Text>
        <Text style={[styles.due, { color: task.phase === 'overdue' ? theme.danger : theme.text }]}>
          {dueLine(task, now)}
        </Text>
        <Text style={[styles.meta, { color: theme.textSecondary }]}>
          {KIND_LABEL[task.kind]} · criada {formatWhen(task.createdAt, now)}
          {task.reschedules > 0
            ? ` · reagendada ${task.reschedules} ${task.reschedules === 1 ? 'vez' : 'vezes'}`
            : ''}
        </Text>
        {task.priority !== 4 || meta.project || meta.labels.length > 0 ? (
          <View style={styles.chips}>
            {priorityColor ? (
              <View style={[styles.chip, { backgroundColor: `${priorityColor}26` }]}>
                <Text style={[styles.chipText, { color: priorityColor }]}>
                  {priorityName(task.priority)}
                </Text>
              </View>
            ) : null}
            {meta.project ? (
              <View style={styles.chip}>
                <View style={[styles.dot, { backgroundColor: meta.project.color }]} />
                <Text style={[styles.chipText, { color: theme.textSecondary }]}>
                  {meta.project.name}
                </Text>
              </View>
            ) : null}
            {meta.labels.map((l) => (
              <View key={l.id} style={[styles.chip, { backgroundColor: `${l.color}26` }]}>
                <Text style={[styles.chipText, { color: l.color }]}>{l.name}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {error ? (
        <Notice tone="danger" title="Não deu certo">
          {error}
        </Notice>
      ) : null}

      {task.phase === 'draft' || task.phase === 'undated' ? (
        <DraftActions task={task} now={now} busy={busy} run={run} onComplete={complete} />
      ) : null}
      {task.phase === 'locked' ? (
        <LockedActions task={task} now={now} busy={busy} run={run} onComplete={complete} />
      ) : null}
      {task.phase === 'overdue' ? (
        <OverdueActions task={task} now={now} busy={busy} run={run} onComplete={complete} />
      ) : null}
      {task.phase === 'done' ? <DoneInfo task={task} now={now} onError={setError} /> : null}
      {task.phase === 'archived' ? <ArchivedInfo task={task} now={now} /> : null}

      {task.status !== 'archived' ? (
        <SubtaskList parentId={task.id} editable={open} onError={setError} />
      ) : null}
      {open && !task.isStep ? <TaskDates task={task} now={now} onError={setError} /> : null}
      {open ? <TaskOrganizer task={task} isStep={task.isStep} onError={setError} /> : null}
    </Screen>
  );
}

type ActionsProps = {
  task: TaskView;
  now: number;
  busy: Busy;
  run: <T>(kind: Exclude<Busy, null>, action: () => Promise<Result<T>>) => Promise<boolean>;
  onComplete: () => void;
};

// ---------- Rascunho: editar, apagar, concluir ----------

function DraftActions({ task, now, busy, run, onComplete }: ActionsProps) {
  const [editing, setEditing] = useState<TaskFormValue | null>(null);

  const undated = task.dueAt === null;

  function startEdit() {
    setEditing({
      title: task.title,
      kind: task.kind,
      dueAt: task.kind === 'timed' && task.dueAt !== null ? task.dueAt : defaultTimedDueAt(now),
    });
  }

  async function saveEdit() {
    if (!editing) return;
    const input = toNewTaskInput(editing);
    const ok = await run('edit', () =>
      editTask(
        task.id,
        undated
          ? { title: input.title }
          : input.kind === 'timed'
            ? { title: input.title, kind: 'timed', dueAt: input.dueAt }
            : { title: input.title, kind: 'end_of_day' },
      ),
    );
    if (ok) setEditing(null);
  }

  function confirmDelete() {
    Alert.alert(
      'Apagar a tarefa?',
      `"${task.title}" some de vez. Só dá pra apagar enquanto é rascunho.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: async () => {
            const ok = await run('delete', () => deleteTask(task.id));
            if (ok) router.back();
          },
        },
      ],
    );
  }

  const lockNotice = (
    <Notice tone="warning" title={`Rascunho: ${formatLocksIn(task.draftEndsAt, now)}`}>
      {`Até as ${formatTime(task.draftEndsAt)} dá pra editar ou apagar. Depois vira promessa travada: não se apaga mais, só se conclui.`}
    </Notice>
  );

  if (editing) {
    return (
      <>
        {lockNotice}
        <Section title="Editar">
          {undated ? (
            <TextField
              label="Título"
              value={editing.title}
              onChangeText={(title) => setEditing({ ...editing, title })}
              maxLength={200}
              returnKeyType="done"
            />
          ) : (
            <TaskForm value={editing} onChange={setEditing} now={now} />
          )}
          <Button
            label="Salvar alterações"
            onPress={saveEdit}
            loading={busy === 'edit'}
            disabled={editing.title.trim().length === 0 || busy !== null}
          />
          <Button label="Cancelar" variant="ghost" onPress={() => setEditing(null)} />
        </Section>
      </>
    );
  }

  return (
    <>
      {lockNotice}
      <Button
        label="Concluir"
        onPress={onComplete}
        loading={busy === 'complete'}
        disabled={busy !== null}
      />
      <Button label="Editar" variant="secondary" onPress={startEdit} disabled={busy !== null} />
      <Button
        label="Apagar"
        variant="danger"
        onPress={confirmDelete}
        loading={busy === 'delete'}
        disabled={busy !== null}
      />
    </>
  );
}

// ---------- Travada: concluir ou reagendar (uma vez) ----------

/** Prazo atual (a tarefa travada ou atrasada sempre tem; o createdAt nunca é usado na prática). */
function dueOf(task: TaskView): number {
  return task.dueAt ?? task.createdAt;
}

function defaultReschedule(task: TaskView): number {
  return task.kind === 'timed'
    ? nextSlot(dueOf(task) + 60 * 60 * 1000)
    : endOfLocalDay(dueOf(task) + 24 * 60 * 60 * 1000);
}

function LockedActions({ task, now, busy, run, onComplete }: ActionsProps) {
  const theme = useTheme();
  const [newDueAt, setNewDueAt] = useState<number | null>(null);
  const canReschedule = task.reschedules < MAX_RESCHEDULES;

  function confirmReschedule() {
    if (newDueAt === null) return;
    Alert.alert(
      'Reagendar?',
      `O novo prazo fica ${formatWhen(newDueAt, now)}. Só dá pra reagendar uma vez por tarefa, e fica registrado.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Reagendar',
          onPress: async () => {
            const ok = await run('reschedule', () => rescheduleTask(task.id, newDueAt));
            if (ok) setNewDueAt(null);
          },
        },
      ],
    );
  }

  return (
    <>
      <Notice title="Promessa travada">
        Não dá mais pra editar nem apagar. Conclua antes do prazo pra não bloquear os vídeos curtos.
      </Notice>
      <Button
        label="Concluir"
        onPress={onComplete}
        loading={busy === 'complete'}
        disabled={busy !== null}
      />

      <Section title="Reagendar">
        {!canReschedule ? (
          <Text style={{ color: theme.textSecondary }}>
            Você já usou o reagendamento desta tarefa. Agora é concluir até o prazo.
          </Text>
        ) : newDueAt === null ? (
          <>
            <Notice tone="info" title="Só uma vez por tarefa">
              {`Imprevisto mudou o plano (ex.: o dentista remarcou)? Dá pra empurrar o prazo ${MAX_RESCHEDULES === 1 ? 'uma única vez' : `${MAX_RESCHEDULES} vezes`}, só antes de vencer, e fica registrado. Depois de vencida, não tem mais reagendamento.`}
            </Notice>
            <Button
              label="Escolher novo prazo"
              variant="secondary"
              onPress={() => setNewDueAt(defaultReschedule(task))}
              disabled={busy !== null}
            />
          </>
        ) : (
          <>
            <DueAtPicker
              value={newDueAt}
              onChange={setNewDueAt}
              mode={task.kind === 'timed' ? 'datetime' : 'date'}
              now={now}
              minAt={dueOf(task) + 60_000}
            />
            <Text style={[styles.previewText, { color: theme.text }]}>
              Novo prazo: {formatWhen(newDueAt, now)}
            </Text>
            <Button
              label="Confirmar reagendamento"
              onPress={confirmReschedule}
              loading={busy === 'reschedule'}
              disabled={busy !== null || newDueAt <= dueOf(task)}
            />
            <Button label="Cancelar" variant="ghost" onPress={() => setNewDueAt(null)} />
          </>
        )}
      </Section>
    </>
  );
}

// ---------- Atrasada: concluir ou arquivar com justificativa ----------

function OverdueActions({ task, now, busy, run, onComplete }: ActionsProps) {
  const [reason, setReason] = useState('');
  // Conta por ponto de código, igual ao archiveOverdue (um emoji conta como 1).
  const length = Array.from(reason.trim()).length;
  const enough = length >= ARCHIVE_REASON_MIN_LENGTH;

  return (
    <>
      <Notice tone="danger" strong title="Esta tarefa está bloqueando os vídeos curtos">
        {`Venceu há ${formatDistance(dueOf(task), now)}. Pra destravar: conclua, ou arquive com uma justificativa escrita.`}
      </Notice>

      <Button
        label="Concluir (fiz, mesmo atrasado)"
        onPress={onComplete}
        loading={busy === 'complete'}
        disabled={busy !== null}
      />

      <Section
        title="Arquivar com justificativa"
        hint="A tarefa vai pros Acertos com o que você prometeu, quando venceu e o que você escrever aqui. Destrava, mas fica registrado."
      >
        <TextField
          label="Por que não foi feita?"
          placeholder="Seja honesto com você mesmo."
          value={reason}
          onChangeText={setReason}
          multiline
          maxLength={1000}
          helper={
            enough
              ? `${length}/${ARCHIVE_REASON_MIN_LENGTH}: pode arquivar`
              : `${length}/${ARCHIVE_REASON_MIN_LENGTH}: faltam ${ARCHIVE_REASON_MIN_LENGTH - length} caracteres (sem contar espaços nas pontas)`
          }
          helperTone={enough ? 'success' : 'default'}
        />
        <Button
          label="Arquivar com justificativa"
          variant="danger"
          onPress={() => void run('archive', () => archiveTask(task.id, reason.trim()))}
          loading={busy === 'archive'}
          disabled={!enough || busy !== null}
        />
      </Section>
    </>
  );
}

// ---------- Só leitura ----------

function DoneInfo({
  task,
  now,
  onError,
}: {
  task: TaskView;
  now: number;
  onError: (message: string | null) => void;
}) {
  const late = task.doneAt !== null && task.dueAt !== null && task.doneAt > task.dueAt;
  const [repeating, setRepeating] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const free = canUndoFree(task, now);

  async function undo() {
    setUndoing(true);
    onError(null);
    try {
      const result = await uncompleteTask(task.id);
      if (!result.ok) {
        onError(result.error);
        return;
      }
      if (result.value.returnsDebt) {
        Alert.alert(
          'A dívida voltou',
          'O prazo desta tarefa já tinha vencido: ela reabriu atrasada e os vídeos curtos travam de novo até você concluir ou arquivar.',
        );
      }
    } finally {
      setUndoing(false);
    }
  }

  function confirmReopen() {
    const overdue = task.dueAt !== null && now > task.dueAt;
    Alert.alert(
      'Reabrir a tarefa?',
      overdue
        ? 'O prazo já venceu: ela volta atrasada e a dívida (o bloqueio) volta na hora.'
        : 'Ela volta pra lista de abertas.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Reabrir', onPress: () => void undo() },
      ],
    );
  }

  async function repeat() {
    setRepeating(true);
    try {
      const result = await repeatTaskTomorrow(task.id);
      if (!result.ok) {
        Alert.alert('Não deu pra repetir', result.error);
        return;
      }
      Alert.alert(
        'Pronto',
        result.value.dueAt === null
          ? 'Criada sem data.'
          : `Criada pra ${formatWhen(result.value.dueAt, now)}.`,
      );
    } finally {
      setRepeating(false);
    }
  }

  return (
    <>
      <Notice tone="success" title="Concluída">
        {task.doneAt === null || task.dueAt === null
          ? 'Promessa cumprida.'
          : late
            ? `Concluída ${formatWhen(task.doneAt, now)}, ${formatDistance(task.dueAt, task.doneAt)} depois do prazo (${formatWhen(task.dueAt, now)}).`
            : `Concluída ${formatWhen(task.doneAt, now)}, dentro do prazo (${formatWhen(task.dueAt, now)}).`}
      </Notice>
      {free ? (
        <Button
          label="Desfazer conclusão"
          variant="secondary"
          onPress={() => void undo()}
          loading={undoing}
          accessibilityHint="Reabre a tarefa; vale por 5 minutos depois de concluir"
        />
      ) : (
        <Button label="Reabrir tarefa" variant="ghost" onPress={confirmReopen} loading={undoing} />
      )}
      <Button
        label="Fazer de novo amanhã"
        variant="secondary"
        onPress={repeat}
        loading={repeating}
        accessibilityHint="Cria a mesma tarefa pra amanhã"
      />
    </>
  );
}

function ArchivedInfo({ task, now }: { task: TaskView; now: number }) {
  const theme = useTheme();
  return (
    <>
      <Notice tone="danger" title="Arquivada nos Acertos">
        {`Venceu ${formatWhen(dueOf(task), now)}${task.archivedAt !== null ? ` e foi arquivada ${formatWhen(task.archivedAt, now)}` : ''}.`}
      </Notice>
      <Section title="Justificativa">
        <View style={[styles.quote, { borderLeftColor: theme.danger }]}>
          <Text style={[styles.quoteText, { color: theme.text }]}>
            {task.archiveReason ?? '(sem justificativa registrada)'}
          </Text>
        </View>
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: Spacing.six },
  summary: { gap: Spacing.one },
  title: { fontSize: 26, fontFamily: DisplayFont.bold, lineHeight: 32, letterSpacing: -0.4 },
  due: { fontSize: 16, fontWeight: 600 },
  meta: { fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: Spacing.one },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontSize: 12, fontWeight: 600 },
  previewText: { fontSize: 16, fontWeight: 700 },
  quote: { borderLeftWidth: 3, paddingLeft: Spacing.three, paddingVertical: Spacing.one },
  quoteText: { fontSize: 16, lineHeight: 24, fontStyle: 'italic' },
});
