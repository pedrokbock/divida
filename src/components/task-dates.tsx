// Datas da tarefa aberta no detalhe. Duas datas diferentes (ADR 0014):
// - prazo final: o único que gera dívida; reagendar fica nas ações da tarefa (1 vez);
// - data planejada: organiza a semana, muda de graça quantas vezes quiser.
// Tarefa sem data: dar a primeira data vira o prazo e passa a cobrar.
import { format } from 'date-fns';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import type { Task } from '@/core/rules-engine';
import { setTaskDate } from '@/features/tasks';
import { plannedOrDue } from '@/features/tasks/view-extra';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Button } from './button';
import { ChoiceChips } from './choice-chips';
import { DueAtPicker } from './due-at-picker';
import { endOfLocalDay, formatWhen, nextSlot, startOfLocalDay } from './format';
import { Section } from './section';

type Props = {
  task: Pick<Task, 'id' | 'dueAt' | 'plannedAt'>;
  now: number;
  onError: (message: string | null) => void;
};

type Kind = 'end_of_day' | 'timed';

const dayKey = (at: number) => format(at, 'yyyy-MM-dd');

export function TaskDates({ task, now, onError }: Props) {
  const theme = useTheme();
  const undated = task.dueAt === null;
  const [picking, setPicking] = useState(false);
  const [kind, setKind] = useState<Kind>('end_of_day');
  const [value, setValue] = useState(() => endOfLocalDay(startOfLocalDay(now, undated ? 1 : 0)));
  const [busy, setBusy] = useState(false);

  const planned = plannedOrDue(task);
  const sameAsDeadline = task.plannedAt === null || task.plannedAt === task.dueAt;

  function start() {
    onError(null);
    setKind('end_of_day');
    setValue(
      undated
        ? endOfLocalDay(startOfLocalDay(now, 1))
        : endOfLocalDay(task.plannedAt ?? task.dueAt ?? now),
    );
    setPicking(true);
  }

  async function save(input: Parameters<typeof setTaskDate>[1]) {
    setBusy(true);
    onError(null);
    try {
      const result = await setTaskDate(task.id, input);
      if (!result.ok) onError(result.error);
      else setPicking(false);
    } finally {
      setBusy(false);
    }
  }

  function confirm() {
    const input =
      undated && kind === 'timed'
        ? ({ kind: 'timed', dueAt: value } as const)
        : ({ kind: 'end_of_day', day: dayKey(value) } as const);
    if (!undated) {
      void save({ kind: 'end_of_day', day: dayKey(value) });
      return;
    }
    Alert.alert(
      'Dar uma data à tarefa?',
      'Essa data vira o prazo final. A partir daí a tarefa cobra: se vencer sem estar feita, bloqueia os vídeos curtos.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Dar a data', onPress: () => void save(input) },
      ],
    );
  }

  const afterDeadline =
    !undated && task.dueAt !== null && picking && endOfLocalDay(value) > task.dueAt;

  return (
    <Section
      title={undated ? 'Data' : 'Data planejada'}
      hint={
        undated
          ? 'Sem data a tarefa existe, mas não cobra e não trava nada.'
          : 'Só organiza a semana: mudar é de graça e não conta como reagendamento. O prazo final é o que gera dívida.'
      }
    >
      {!picking ? (
        <>
          {!undated ? (
            <Text style={[styles.value, { color: theme.text }]}>
              {planned === null || sameAsDeadline
                ? 'Planejada pro mesmo dia do prazo'
                : `Planejada ${formatWhen(task.plannedAt as number, now)}`}
            </Text>
          ) : null}
          <Button
            label={undated ? 'Dar uma data' : 'Mudar data planejada'}
            variant="secondary"
            onPress={start}
          />
          {!undated && !sameAsDeadline ? (
            <Button
              label="Voltar pro dia do prazo"
              variant="ghost"
              onPress={() => void save(null)}
              disabled={busy}
            />
          ) : null}
        </>
      ) : (
        <View style={styles.picker}>
          {undated ? (
            <ChoiceChips
              accessibilityLabel="Tipo do prazo"
              layout="segmented"
              value={kind}
              onChange={(k) => {
                setKind(k);
                setValue(
                  k === 'timed'
                    ? nextSlot(now + 2 * 60 * 60 * 1000)
                    : endOfLocalDay(startOfLocalDay(now, 1)),
                );
              }}
              options={[
                { value: 'end_of_day', label: 'Fim do dia', description: 'vence às 23h59' },
                { value: 'timed', label: 'Com horário', description: 'vence na hora marcada' },
              ]}
            />
          ) : null}
          <DueAtPicker
            value={value}
            onChange={setValue}
            mode={undated && kind === 'timed' ? 'datetime' : 'date'}
            now={now}
            minAt={undated && kind === 'timed' ? now + 60_000 : startOfLocalDay(now)}
          />
          <Text style={[styles.value, { color: theme.text }]}>
            {undated ? 'Prazo' : 'Planejada'}: {formatWhen(value, now)}
          </Text>
          {afterDeadline ? (
            <Text style={[styles.warn, { color: theme.warning }]}>
              Isso é depois do prazo final. O prazo não muda: a dívida nasce nele.
            </Text>
          ) : null}
          <Button
            label={undated ? 'Confirmar data' : 'Salvar data planejada'}
            onPress={confirm}
            loading={busy}
            disabled={busy}
          />
          <Button label="Cancelar" variant="ghost" onPress={() => setPicking(false)} />
        </View>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  picker: { gap: Spacing.three },
  value: { fontSize: 15, fontWeight: 600 },
  warn: { fontSize: 13, lineHeight: 18 },
});
