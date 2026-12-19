import { differenceInCalendarDays } from 'date-fns';
import { StyleSheet, Text, View } from 'react-native';

import {
  DRAFT_WINDOW_MS,
  type NewTaskInput,
  type Result,
  type TaskKind,
} from '@/core/rules-engine';
import { previewDueAt, quickTimes } from '@/features/tasks';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ChoiceChips } from './choice-chips';
import { DueAtPicker } from './due-at-picker';
import { formatWhen, nextSlot } from './format';
import { TextField } from './text-field';

export interface TaskFormValue {
  title: string;
  kind: TaskKind;
  /** Prazo escolhido no seletor (só vale pro tipo com horário). */
  dueAt: number;
}

/** Margem extra sobre a hora de rascunho, pra o prazo não ficar no limite. */
const MIN_MARGIN_MS = 60_000;

/** Menor prazo aceito pra tarefa com horário criada agora (depois da hora de rascunho). */
export function minTimedDueAt(now: number): number {
  return now + DRAFT_WINDOW_MS + MIN_MARGIN_MS;
}

/** Prazo sugerido pra tarefa com horário: uns 2h pra frente, em horário redondo. */
export function defaultTimedDueAt(now: number): number {
  return nextSlot(now + 2 * DRAFT_WINDOW_MS);
}

export function toNewTaskInput(value: TaskFormValue): NewTaskInput {
  const title = value.title.trim();
  return value.kind === 'timed'
    ? { title, kind: 'timed', dueAt: value.dueAt }
    : { title, kind: 'end_of_day' };
}

/** Prévia do vencimento. Não depende do título: aparece antes de digitar. */
export function previewFor(value: TaskFormValue): Result<number> {
  return previewDueAt(
    value.kind === 'timed' ? { kind: 'timed', dueAt: value.dueAt } : { kind: 'end_of_day' },
  );
}

type TaskFormProps = {
  value: TaskFormValue;
  onChange: (value: TaskFormValue) => void;
  now: number;
  autoFocus?: boolean;
};

/** Campos de tarefa (título, tipo e prazo) com a prévia do vencimento por extenso. */
export function TaskForm({ value, onChange, now, autoFocus }: TaskFormProps) {
  const theme = useTheme();
  const preview = previewFor(value);
  const quick = quickTimes(now);
  const lateEndOfDay =
    preview.ok && value.kind === 'end_of_day' && differenceInCalendarDays(preview.value, now) >= 1;

  return (
    <View style={styles.form}>
      <TextField
        label="O que você promete fazer?"
        placeholder="Ex.: Mandar o relatório pro cliente"
        value={value.title}
        onChangeText={(title) => onChange({ ...value, title })}
        autoFocus={autoFocus}
        maxLength={200}
        returnKeyType="done"
      />

      <View style={styles.group}>
        <Text style={[styles.label, { color: theme.text }]}>Tipo</Text>
        <ChoiceChips
          accessibilityLabel="Tipo de tarefa"
          layout="segmented"
          value={value.kind}
          onChange={(kind) => onChange({ ...value, kind })}
          options={[
            { value: 'end_of_day', label: 'Fim do dia', description: 'vence às 23h59' },
            { value: 'timed', label: 'Com horário', description: 'vence na hora marcada' },
          ]}
        />
      </View>

      {value.kind === 'timed' ? (
        <View style={styles.group}>
          <Text style={[styles.label, { color: theme.text }]}>Atalhos</Text>
          <ChoiceChips
            accessibilityLabel="Atalhos de horário"
            value={quick.find((q) => q.at === value.dueAt)?.at ?? null}
            onChange={(dueAt) => onChange({ ...value, dueAt })}
            options={quick.map((q) => ({ value: q.at, label: q.label }))}
          />
        </View>
      ) : null}

      {value.kind === 'timed' ? (
        <DueAtPicker
          value={value.dueAt}
          onChange={(dueAt) => onChange({ ...value, dueAt })}
          now={now}
          minAt={minTimedDueAt(now)}
        />
      ) : null}

      <View
        accessibilityLiveRegion="polite"
        style={[
          styles.preview,
          {
            backgroundColor: preview.ok ? theme.backgroundElement : theme.dangerSoft,
            borderColor: preview.ok ? theme.border : theme.danger,
          },
        ]}
      >
        {preview.ok ? (
          <>
            <Text style={[styles.previewMain, { color: theme.text }]}>
              Vence {formatWhen(preview.value, now)}
            </Text>
            {lateEndOfDay ? (
              <Text style={[styles.previewNote, { color: theme.textSecondary }]}>
                Criada depois das 23h, a tarefa de fim do dia vale pro dia seguinte.
              </Text>
            ) : null}
          </>
        ) : (
          <Text style={[styles.previewMain, { color: theme.danger }]}>{preview.error}</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.three },
  group: { gap: Spacing.two },
  label: { fontSize: 14, fontWeight: 700 },
  preview: {
    padding: Spacing.three,
    borderRadius: 12,
    borderWidth: 1,
    gap: Spacing.one,
  },
  previewMain: { fontSize: 17, fontWeight: 700 },
  previewNote: { fontSize: 13, lineHeight: 18 },
});
