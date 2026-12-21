// Rotinas: tarefas que se repetem nos dias escolhidos. O app cria a tarefa de
// hoje e a de amanhã sozinho (regra em src/core/rules-engine/routine.ts). Mudar
// ou apagar uma rotina só vale pras próximas tarefas.
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';

import { ChoiceChips } from '@/components/choice-chips';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { AppText, Button, Card, EmptyState, ListRow } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import {
  ALL_WEEKDAYS,
  WORKDAYS,
  describeWeekdays,
  type Routine,
  type TaskKind,
  type Weekday,
} from '@/core/rules-engine';
import { TimeStepper } from '@/features/notifications/settings-ui';
import { deleteRoutine, saveRoutine, useRoutines, type RoutineDraft } from '@/features/routines';
import { useTheme } from '@/hooks/use-theme';

const DAY_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;
const DAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] as const;

const EMPTY: RoutineDraft = {
  title: '',
  kind: 'end_of_day',
  time: null,
  days: [...ALL_WEEKDAYS],
  active: true,
};

function timeLabel(r: Pick<Routine, 'kind' | 'time'>): string {
  if (r.kind === 'end_of_day' || r.time === null) return 'vence 23h59';
  return `às ${String(r.time.hour).padStart(2, '0')}h${String(r.time.minute).padStart(2, '0')}`;
}

export default function RoutinesScreen() {
  const routines = useRoutines();
  const [draft, setDraft] = useState<RoutineDraft | null>(null);

  return (
    <Screen>
      <View style={styles.header}>
        <AppText variant="titleL" accessibilityRole="header">
          Rotinas
        </AppText>
        <AppText color="textMuted">
          O que você faz sempre, sem decidir todo dia. O app cria a tarefa de hoje e a de amanhã nos
          dias escolhidos. A de amanhã já chega travada: não dá pra apagar, só concluir.
        </AppText>
      </View>

      {draft ? (
        <RoutineForm draft={draft} onChange={setDraft} onDone={() => setDraft(null)} />
      ) : (
        <Button label="Nova rotina" icon="plus" onPress={() => setDraft({ ...EMPTY })} fullWidth />
      )}

      <Section title="Suas rotinas" count={routines.length}>
        {routines.length === 0 ? (
          <EmptyState
            kind="upcoming"
            title="Nenhuma rotina ainda"
            message='Ex.: "Treinar", seg, qua e sex às 7h.'
          />
        ) : (
          routines.map((r) => (
            <RoutineCard key={r.id} routine={r} onEdit={() => setDraft({ ...r })} />
          ))
        )}
      </Section>
    </Screen>
  );
}

function RoutineCard({ routine, onEdit }: { routine: Routine; onEdit: () => void }) {
  const theme = useTheme();

  async function toggle(active: boolean) {
    const result = await saveRoutine({ ...routine, active });
    if (!result.ok) Alert.alert('Não deu pra mudar', result.error);
  }

  function remove() {
    Alert.alert(
      'Apagar a rotina?',
      'As tarefas que ela já criou continuam na lista. Só param de vir as próximas.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: () =>
            void deleteRoutine(routine.id).then((r) => {
              if (!r.ok) Alert.alert('Não deu pra apagar', r.error);
            }),
        },
      ],
    );
  }

  const meta = `${describeWeekdays(routine.days)} · ${timeLabel(routine)}${routine.active ? '' : ' · pausada'}`;

  return (
    <Card style={{ opacity: routine.active ? 1 : 0.6 }}>
      <ListRow
        title={routine.title}
        subtitle={meta}
        trailing={
          <Switch
            accessibilityLabel={`Rotina ${routine.title} ativa`}
            value={routine.active}
            onValueChange={(v) => void toggle(v)}
            trackColor={{ true: theme.primary, false: theme.surfaceActive }}
            thumbColor={theme.text}
          />
        }
      />
      <View style={styles.cardActions}>
        <Button label="Editar" variant="ghost" size="sm" icon="edit" onPress={onEdit} />
        <Button label="Apagar" variant="ghost" size="sm" icon="trash" onPress={remove} />
      </View>
    </Card>
  );
}

function RoutineForm({
  draft,
  onChange,
  onDone,
}: {
  draft: RoutineDraft;
  onChange: (next: RoutineDraft) => void;
  onDone: () => void;
}) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editing = draft.id !== undefined;

  const set = (patch: Partial<RoutineDraft>) => {
    setError(null);
    onChange({ ...draft, ...patch });
  };
  const toggleDay = (d: Weekday) =>
    set({
      days: draft.days.includes(d)
        ? draft.days.filter((x) => x !== d)
        : [...draft.days, d].sort((a, b) => a - b),
    });
  const preset =
    draft.days.length === 7
      ? 'all'
      : draft.days.length === 5 && WORKDAYS.every((d) => draft.days.includes(d))
        ? 'work'
        : null;

  async function submit() {
    setBusy(true);
    try {
      const result = await saveRoutine(draft);
      if (result.ok) onDone();
      else setError(result.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.form}>
      <TextField
        label={editing ? 'Editar rotina' : 'Nova rotina'}
        value={draft.title}
        onChangeText={(title) => set({ title })}
        placeholder="Ex.: Treinar"
        maxLength={200}
        autoFocus={!editing}
      />

      <View style={styles.field}>
        <AppText variant="label" color="textMuted">
          Prazo
        </AppText>
        <ChoiceChips<TaskKind>
          layout="segmented"
          accessibilityLabel="Prazo da rotina"
          options={[
            { value: 'end_of_day', label: 'Fim do dia', description: 'vence 23h59' },
            { value: 'timed', label: 'Com horário' },
          ]}
          value={draft.kind}
          onChange={(kind) =>
            set({ kind, time: kind === 'timed' ? (draft.time ?? { hour: 9, minute: 0 }) : null })
          }
        />
        {draft.kind === 'timed' && draft.time ? (
          <TimeStepper
            hour={draft.time.hour}
            minute={draft.time.minute}
            onChange={(hour, minute) => set({ time: { hour, minute } })}
          />
        ) : null}
      </View>

      <View style={styles.field}>
        <AppText variant="label" color="textMuted">
          Dias
        </AppText>
        <ChoiceChips<'all' | 'work'>
          layout="segmented"
          accessibilityLabel="Atalhos de dias"
          options={[
            { value: 'all', label: 'Todo dia' },
            { value: 'work', label: 'Dias úteis' },
          ]}
          value={preset}
          onChange={(p) => set({ days: p === 'all' ? [...ALL_WEEKDAYS] : [...WORKDAYS] })}
        />
        <View style={styles.days} accessibilityLabel="Dias da semana">
          {ALL_WEEKDAYS.map((d) => {
            const on = draft.days.includes(d);
            return (
              <Pressable
                key={d}
                accessibilityRole="checkbox"
                accessibilityLabel={DAY_NAMES[d]}
                accessibilityState={{ checked: on }}
                onPress={() => toggleDay(d)}
                hitSlop={4}
                style={({ pressed }) => [
                  styles.day,
                  {
                    backgroundColor: on ? theme.primary : theme.surface,
                    borderColor: on ? theme.primary : theme.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <AppText variant="bodyStrong" style={{ color: on ? theme.onPrimary : theme.text }}>
                  {DAY_LETTERS[d]}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {error ? (
        <Notice tone="danger" title="Não deu pra salvar">
          {error}
        </Notice>
      ) : null}

      <Button
        label={editing ? 'Salvar rotina' : 'Criar rotina'}
        onPress={() => void submit()}
        loading={busy}
        fullWidth
      />
      <Button label="Cancelar" variant="secondary" onPress={onDone} disabled={busy} fullWidth />
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { gap: Space.s1 },
  cardActions: { flexDirection: 'row', gap: Space.s2, paddingHorizontal: Space.s2 },
  form: { gap: Space.s3 },
  field: { gap: Space.s2 },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
