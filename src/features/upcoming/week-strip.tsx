// Faixa da semana (7 dias) e calendário do mês, sem biblioteca.
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { capitalize } from '@/components/format';
import { DisplayFont, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { DayCell } from './group-by-day';

const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

type DayButtonProps = {
  cell: DayCell;
  selected: boolean;
  onPress: (cell: DayCell) => void;
  showWeekday?: boolean;
};

function DayButton({ cell, selected, onPress, showWeekday = false }: DayButtonProps) {
  const theme = useTheme();
  const dim = cell.outside || cell.isPast;
  const full = capitalize(format(cell.day, "EEEE, d 'de' MMMM", { locale: ptBR }));
  const tasks =
    cell.count === 0 ? 'sem tarefas' : `${cell.count} ${cell.count === 1 ? 'tarefa' : 'tarefas'}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${full}${cell.isToday ? ', hoje' : ''}, ${tasks}`}
      accessibilityState={{ selected }}
      onPress={() => onPress(cell)}
      style={[
        styles.day,
        selected && { backgroundColor: theme.primary },
        !selected && cell.isToday && { borderColor: theme.primary, borderWidth: 1 },
      ]}
    >
      {showWeekday ? (
        <Text style={[styles.weekday, { color: selected ? theme.onPrimary : theme.textSecondary }]}>
          {WEEKDAYS[(new Date(cell.day).getDay() + 6) % 7]}
        </Text>
      ) : null}
      <Text
        style={[
          styles.dayNumber,
          { color: selected ? theme.onPrimary : dim ? theme.textSecondary : theme.text },
        ]}
      >
        {cell.label}
      </Text>
      <View
        style={[
          styles.dot,
          {
            backgroundColor:
              cell.count === 0 ? 'transparent' : selected ? theme.onPrimary : theme.primary,
          },
        ]}
      />
      {cell.count > 0 ? (
        <Text style={[styles.count, { color: selected ? theme.onPrimary : theme.textSecondary }]}>
          {cell.count}
        </Text>
      ) : (
        <Text style={styles.count}> </Text>
      )}
    </Pressable>
  );
}

type WeekStripProps = {
  week: DayCell[];
  selectedKey: string;
  onSelect: (cell: DayCell) => void;
};

export function WeekStrip({ week, selectedKey, onSelect }: WeekStripProps) {
  return (
    <View style={styles.row}>
      {week.map((c) => (
        <DayButton
          key={c.key}
          cell={c}
          selected={c.key === selectedKey}
          onPress={onSelect}
          showWeekday
        />
      ))}
    </View>
  );
}

type MonthCalendarProps = {
  weeks: DayCell[][];
  selectedKey: string;
  onSelect: (cell: DayCell) => void;
};

export function MonthCalendar({ weeks, selectedKey, onSelect }: MonthCalendarProps) {
  const theme = useTheme();
  return (
    <View style={styles.month}>
      <View style={styles.row}>
        {WEEKDAYS.map((w, i) => (
          <Text key={i} style={[styles.monthHead, { color: theme.textSecondary }]}>
            {w}
          </Text>
        ))}
      </View>
      {weeks.map((w) => (
        <View key={w[0].key} style={styles.row}>
          {w.map((c) => (
            <DayButton key={c.key} cell={c} selected={c.key === selectedKey} onPress={onSelect} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  month: { gap: 4 },
  monthHead: { flex: 1, textAlign: 'center', fontSize: 12, fontFamily: DisplayFont.semibold },
  day: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: 14,
    minHeight: 56,
    gap: 1,
  },
  weekday: { fontSize: 11, fontFamily: DisplayFont.semibold },
  dayNumber: { fontSize: 16, fontFamily: DisplayFont.semibold },
  dot: { width: 4, height: 4, borderRadius: 2 },
  count: { fontSize: 10, fontWeight: 600, fontVariant: ['tabular-nums'] },
});
