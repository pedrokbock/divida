// Agendador (folha): atalhos (Hoje, Amanhã, Fim de semana, Próxima semana), calendário do
// mês com a contagem de tarefas de cada dia, horário opcional e "Sem data".
// Devolve a escolha como `DateChoice` (mesmo formato dos chips da criação).
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { DueAtPicker } from '@/components/due-at-picker';
import { AppText, Button, FilterChip, Icon, Sheet } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import type { UtcOffsetMinutes } from '@/core/rules-engine';
import { useOpenTasks } from '@/features/tasks';
import { plannedOrDue } from '@/features/tasks/view-extra';
import { useTheme } from '@/hooks/use-theme';

import {
  countByDay,
  isoOfInstant,
  localInstant,
  monthGrid,
  monthTitle,
  parseIso,
  scheduleShortcuts,
  shiftMonth,
  WEEKDAY_HEADERS,
} from './calendar-logic';
import type { DateChoice } from './to-input';

const TIME_PRESETS = [
  { label: '9h', hour: 9, minute: 0 },
  { label: '12h', hour: 12, minute: 0 },
  { label: '14h', hour: 14, minute: 0 },
  { label: '18h', hour: 18, minute: 0 },
  { label: '20h', hour: 20, minute: 0 },
] as const;

export type DateSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** Escolha atual; null = padrão (hoje, fim do dia). */
  value: DateChoice | null;
  now: number;
  offset: UtcOffsetMinutes;
  /** Chamado ao escolher; a folha fecha em seguida. null = voltar ao padrão (hoje). */
  onPick: (choice: DateChoice | null) => void;
  /** Mostra "Sem data" (tarefa que não cobra). Padrão true. */
  allowNone?: boolean;
  /**
   * Escolher hoje sem horário devolve null ("padrão"), como na criação. Com false devolve
   * o dia explícito (o detalhe da tarefa precisa dele). Padrão true.
   */
  todayAsDefault?: boolean;
  title?: string;
};

function selectedIso(
  value: DateChoice | null,
  now: number,
  offset: UtcOffsetMinutes,
): string | null {
  if (value === null) return isoOfInstant(now, offset);
  if (value.kind === 'none') return null;
  if (value.kind === 'timed') return isoOfInstant(value.dueAt, offset);
  return value.day || isoOfInstant(now, offset);
}

export function DateSheet({
  visible,
  onClose,
  value,
  now,
  offset,
  onPick,
  allowNone = true,
  todayAsDefault = true,
  title = 'Data',
}: DateSheetProps) {
  const theme = useTheme();
  const tasks = useOpenTasks();
  const counts = useMemo(
    () =>
      countByDay(
        tasks.filter((t) => !t.isStep).map((t) => plannedOrDue(t)),
        offset,
      ),
    [tasks, offset],
  );

  const today = isoOfInstant(now, offset);
  const current = selectedIso(value, now, offset);
  const start = parseIso(current ?? today);
  const [cursor, setCursor] = useState({ year: start.year, month: start.month });
  // Dia escolhido no calendário que espera o horário (ou "sem horário").
  const [picked, setPicked] = useState<string | null>(null);
  const [customTime, setCustomTime] = useState(false);
  const [customAt, setCustomAt] = useState<number | null>(null);

  const grid = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor]);
  const shortcuts = useMemo(() => scheduleShortcuts(now, offset), [now, offset]);
  const day = picked ?? current;
  const timedAt = value?.kind === 'timed' ? value.dueAt : null;

  function finish(choice: DateChoice | null) {
    setPicked(null);
    setCustomTime(false);
    onPick(choice);
    onClose();
  }

  function chooseDay(iso: string) {
    // Hoje sem horário volta ao padrão; outro dia vira "fim do dia" daquele dia.
    finish(iso === today && todayAsDefault ? null : { kind: 'end_of_day', day: iso });
  }

  function chooseTime(iso: string, hour: number, minute: number) {
    const at = localInstant(iso, hour, minute, offset);
    if (at <= now) return;
    finish({ kind: 'timed', dueAt: at });
  }

  const dayTitle = day ? `${parseIso(day).day}/${parseIso(day).month + 1}` : null;

  return (
    <Sheet visible={visible} onClose={onClose} title={title} maxHeightFraction={0.92}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.shortcuts}>
          {shortcuts.map((s) => (
            <FilterChip
              key={s.key}
              label={`${s.label} · ${s.hint}`}
              icon="calendar"
              selected={current === s.iso && value?.kind !== 'timed'}
              onPress={() => chooseDay(s.iso)}
            />
          ))}
          {allowNone ? (
            <FilterChip
              label="Sem data"
              selected={value?.kind === 'none'}
              onPress={() => finish({ kind: 'none' })}
            />
          ) : null}
        </View>

        <View style={styles.monthBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mês anterior"
            hitSlop={8}
            onPress={() => setCursor((c) => shiftMonth(c.year, c.month, -1))}
            style={styles.monthButton}
          >
            <Icon name="chevron-left" size={22} color={theme.text} />
          </Pressable>
          <AppText variant="titleS" accessibilityLiveRegion="polite">
            {monthTitle(cursor.year, cursor.month)}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Próximo mês"
            hitSlop={8}
            onPress={() => setCursor((c) => shiftMonth(c.year, c.month, 1))}
            style={styles.monthButton}
          >
            <Icon name="chevron-right" size={22} color={theme.text} />
          </Pressable>
        </View>

        <View style={styles.weekRow}>
          {WEEKDAY_HEADERS.map((h, i) => (
            <View key={i} style={styles.cell}>
              <AppText variant="caption" color="textMuted">
                {h}
              </AppText>
            </View>
          ))}
        </View>
        {grid.map((week, wi) => (
          <View key={wi} style={styles.weekRow}>
            {week.map((cell) => {
              const isPast = cell.iso < today;
              const isSelected = cell.iso === day;
              const count = counts[cell.iso] ?? 0;
              return (
                <Pressable
                  key={cell.iso}
                  accessibilityRole="button"
                  accessibilityLabel={`${cell.day} de ${monthTitle(cursor.year, parseIso(cell.iso).month)}${
                    count > 0 ? `, ${count} ${count === 1 ? 'tarefa' : 'tarefas'}` : ''
                  }`}
                  accessibilityState={{ selected: isSelected, disabled: isPast }}
                  disabled={isPast}
                  onPress={() => setPicked(cell.iso)}
                  style={styles.cell}
                >
                  <View
                    style={[
                      styles.day,
                      isSelected && { backgroundColor: theme.primary },
                      !isSelected &&
                        cell.iso === today && { borderColor: theme.primary, borderWidth: 1 },
                    ]}
                  >
                    <AppText
                      variant="bodyMedium"
                      style={{
                        color: isSelected
                          ? theme.onPrimary
                          : isPast
                            ? theme.textFaint
                            : cell.inMonth
                              ? theme.text
                              : theme.textMuted,
                      }}
                    >
                      {cell.day}
                    </AppText>
                  </View>
                  <AppText
                    variant="micro"
                    style={{ color: count > 0 ? theme.textMuted : 'transparent' }}
                  >
                    {count > 0 ? String(count) : '·'}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ))}

        {picked ? (
          <View style={styles.timeBox}>
            <AppText variant="bodyStrong">Horário em {dayTitle}</AppText>
            <View style={styles.shortcuts}>
              <FilterChip label="Sem horário (fim do dia)" onPress={() => chooseDay(picked)} />
              {TIME_PRESETS.map((t) => (
                <FilterChip
                  key={t.label}
                  label={t.label}
                  disabled={localInstant(picked, t.hour, t.minute, offset) <= now}
                  selected={timedAt === localInstant(picked, t.hour, t.minute, offset)}
                  onPress={() => chooseTime(picked, t.hour, t.minute)}
                />
              ))}
              <FilterChip
                label="Outro horário"
                selected={customTime}
                onPress={() => setCustomTime((v) => !v)}
              />
            </View>
            {customTime ? (
              <>
                <DueAtPicker
                  value={customAt ?? Math.max(localInstant(picked, 12, 0, offset), now + 60_000)}
                  onChange={setCustomAt}
                  now={now}
                  minAt={now}
                />
                <Button
                  label="Usar este horário"
                  size="md"
                  onPress={() =>
                    finish({
                      kind: 'timed',
                      dueAt: customAt ?? localInstant(picked, 12, 0, offset),
                    })
                  }
                />
              </>
            ) : null}
          </View>
        ) : null}

        <Button label="Fechar" variant="ghost" size="md" onPress={onClose} />
      </ScrollView>
    </Sheet>
  );
}

const CELL = `${100 / 7}%` as const;

const styles = StyleSheet.create({
  content: { gap: Space.s3, paddingBottom: Space.s3 },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.s2 },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Space.s2,
  },
  monthButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  weekRow: { flexDirection: 'row' },
  cell: { width: CELL, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  day: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeBox: { gap: Space.s2, marginTop: Space.s2 },
});
