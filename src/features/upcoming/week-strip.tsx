// Faixa da semana (7 dias) e calendário do mês, sem biblioteca.
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { Pressable, StyleSheet, View } from 'react-native';

import { capitalize } from '@/components/format';
import { AppText } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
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
        !selected && cell.isToday && { backgroundColor: theme.primarySoft },
      ]}
    >
      {showWeekday ? (
        <AppText variant="micro" style={{ color: selected ? theme.onPrimary : theme.textMuted }}>
          {WEEKDAYS[(new Date(cell.day).getDay() + 6) % 7]}
        </AppText>
      ) : null}
      <AppText
        variant="bodyStrong"
        style={{
          color: selected
            ? theme.onPrimary
            : cell.isToday
              ? theme.primaryInk
              : dim
                ? theme.textFaint
                : theme.text,
        }}
      >
        {cell.label}
      </AppText>
      <View
        style={[
          styles.dot,
          {
            backgroundColor:
              cell.count === 0 ? 'transparent' : selected ? theme.onPrimary : theme.primary,
          },
        ]}
      />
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
  return (
    <View style={styles.month}>
      <View style={styles.row}>
        {WEEKDAYS.map((w, i) => (
          <AppText key={i} variant="micro" color="textMuted" style={styles.monthHead}>
            {w}
          </AppText>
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
  row: { flexDirection: 'row', gap: Space.s1 },
  month: { gap: Space.s1 },
  monthHead: { flex: 1, textAlign: 'center' },
  day: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Space.s2,
    borderRadius: Radius.sm,
    minHeight: 52,
    gap: 2,
  },
  dot: { width: 5, height: 5, borderRadius: 3 },
});
