// Rotinas: tarefas que se repetem nos dias escolhidos. O app cria a tarefa de
// hoje e a de amanhã sozinho (regra em src/core/rules-engine/routine.ts). Mudar
// ou apagar uma rotina só vale pras próximas tarefas.
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { ChoiceChips } from '@/components/choice-chips';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { DisplayFont, Spacing } from '@/constants/theme';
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
  const theme = useTheme();
  const routines = useRoutines();
  const [draft, setDraft] = useState<RoutineDraft | null>(null);

  return (
    <Screen>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          Rotinas
        </Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          O que você faz sempre, sem decidir todo dia. O app cria a tarefa de hoje e a de amanhã nos
          dias escolhidos. A de amanhã já chega travada: não dá pra apagar, só concluir.
        </Text>
      </View>

      {draft ? (
        <RoutineForm draft={draft} onChange={setDraft} onDone={() => setDraft(null)} />
      ) : (
        <Button label="Nova rotina" variant="primary" onPress={() => setDraft({ ...EMPTY })} />
      )}

      <Section title="Suas rotinas" count={routines.length}>
        {routines.length === 0 ? (
          <Text style={[styles.empty, { color: theme.textSecondary }]}>
            Nenhuma rotina ainda. Ex.: &quot;Treinar&quot;, seg, qua e sex às 7h.
          </Text>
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

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.backgroundElement,
          borderColor: theme.border,
          opacity: routine.active ? 1 : 0.6,
        },
      ]}
    >
      <View style={styles.cardTop}>
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: theme.text }]} numberOfLines={2}>
            {routine.title}
          </Text>
          <Text style={[styles.cardMeta, { color: theme.textSecondary }]}>
            {describeWeekdays(routine.days)} · {timeLabel(routine)}
            {routine.active ? '' : ' · pausada'}
          </Text>
        </View>
        <Switch
          accessibilityLabel={`Rotina ${routine.title} ativa`}
          value={routine.active}
          onValueChange={(v) => void toggle(v)}
          trackColor={{ true: theme.primary, false: theme.backgroundSelected }}
          thumbColor={theme.text}
        />
      </View>
      <View style={styles.cardActions}>
        <Pressable accessibilityRole="button" onPress={onEdit} hitSlop={8}>
          <Text style={[styles.action, { color: theme.primary }]}>Editar</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={remove} hitSlop={8}>
          <Text style={[styles.action, { color: theme.textSecondary }]}>Apagar</Text>
        </Pressable>
      </View>
    </View>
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
    <View style={[styles.form, { borderColor: theme.border }]}>
      <TextField
        label={editing ? 'Editar rotina' : 'Nova rotina'}
        value={draft.title}
        onChangeText={(title) => set({ title })}
        placeholder="Ex.: Treinar"
        maxLength={200}
        autoFocus={!editing}
      />

      <View style={styles.field}>
        <Text style={[styles.label, { color: theme.textSecondary }]}>Prazo</Text>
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
        <Text style={[styles.label, { color: theme.textSecondary }]}>Dias</Text>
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
                style={({ pressed }) => [
                  styles.day,
                  {
                    backgroundColor: on ? theme.primary : theme.backgroundElement,
                    borderColor: on ? theme.primary : theme.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text style={[styles.dayText, { color: on ? theme.onPrimary : theme.text }]}>
                  {DAY_LETTERS[d]}
                </Text>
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
        variant="primary"
        onPress={() => void submit()}
        loading={busy}
      />
      <Button label="Cancelar" variant="secondary" onPress={onDone} disabled={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.one },
  title: { fontSize: 30, fontFamily: DisplayFont.bold, lineHeight: 36, letterSpacing: -0.5 },
  subtitle: { fontSize: 15, lineHeight: 21 },
  empty: { fontSize: 15, lineHeight: 21 },
  card: { borderRadius: 16, borderWidth: 1, padding: Spacing.three, gap: Spacing.two },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  cardText: { flex: 1, gap: 2 },
  cardTitle: { fontSize: 17, fontWeight: 600 },
  cardMeta: { fontSize: 13 },
  cardActions: { flexDirection: 'row', gap: Spacing.four },
  action: { fontSize: 14, fontWeight: 700, paddingVertical: Spacing.one },
  form: { gap: Spacing.three, borderWidth: 1, borderRadius: 16, padding: Spacing.three },
  field: { gap: Spacing.two },
  label: { fontSize: 13, fontWeight: 600 },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: { fontSize: 15, fontWeight: 700 },
});
