// Aba Em breve: faixa da semana, calendário do mês e lista dia a dia, com os
// eventos da agenda no meio (só leitura, nunca geram dívida).
import { format, isSameDay } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { capitalize, formatDay } from '@/components/format';
import { Screen } from '@/components/screen';
import { useUndoFooter } from '@/components/undo-toast';
import { Section } from '@/components/section';
import { plural } from '@/components/task-groups';
import { TaskRow } from '@/components/task-row';
import { DisplayFont, Spacing } from '@/constants/theme';
import { useOpenTasks, type TaskView } from '@/features/tasks';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

import {
  countByDay,
  dayKey,
  groupByDay,
  monthGrid,
  weekOffsetOf,
  weekStrip,
  type DayCell,
} from './group-by-day';
import { useAgendaEvents } from './use-agenda-events';
import { MonthCalendar, WeekStrip } from './week-strip';

const hhmm = (at: number) => format(at, 'HH:mm');

export function UpcomingScreen() {
  const theme = useTheme();
  const now = useNow();
  const undoFooter = useUndoFooter();
  const tasks = useOpenTasks();
  const events = useAgendaEvents();

  const [selected, setSelected] = useState<number | null>(null); // 00:00 do dia, null = hoje
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [monthOpen, setMonthOpen] = useState(false);
  const [undatedOpen, setUndatedOpen] = useState(false);

  const counts = useMemo(() => countByDay(tasks), [tasks]);
  const today = new Date(now).setHours(0, 0, 0, 0);
  const selectedDay = selected ?? today;
  const selectedKey = dayKey(selectedDay);
  const groups = useMemo(
    () => groupByDay(tasks, events, now, { from: selectedDay }),
    [tasks, events, now, selectedDay],
  );
  const week = weekStrip(now, weekOffset, counts);
  const month = monthGrid(now, monthOffset, counts);

  const select = (cell: DayCell) => {
    setSelected(cell.day === today ? null : cell.day);
    setWeekOffset(weekOffsetOf(cell.day, now));
    setMonthOpen(false);
  };
  const open = (task: TaskView) =>
    router.push({ pathname: '/tarefa/[id]', params: { id: task.id } });

  const title = monthOpen
    ? capitalize(format(month.month, 'MMMM yyyy', { locale: ptBR }))
    : capitalize(format(week[0].day, 'MMMM yyyy', { locale: ptBR }));
  const selectedHasItems = groups.days.some((d) => d.key === selectedKey);
  const empty = tasks.length === 0 && events.length === 0 && groups.undated.length === 0;

  return (
    <Screen tab footer={undoFooter}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          Em breve
        </Text>
        <View style={styles.monthRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${monthOpen ? 'Fechar' : 'Abrir'} o calendário do mês`}
            accessibilityState={{ expanded: monthOpen }}
            onPress={() => {
              setMonthOffset(weekOffsetMonth(selectedDay, now));
              setMonthOpen((v) => !v);
            }}
            style={styles.monthButton}
          >
            <Text style={[styles.monthLabel, { color: theme.textSecondary }]}>
              {title} {monthOpen ? '▴' : '▾'}
            </Text>
          </Pressable>
          <View style={styles.nav}>
            <NavButton
              label={monthOpen ? 'Mês anterior' : 'Semana anterior'}
              glyph="‹"
              onPress={() =>
                monthOpen ? setMonthOffset((m) => m - 1) : setWeekOffset((w) => w - 1)
              }
            />
            <NavButton
              label={monthOpen ? 'Próximo mês' : 'Próxima semana'}
              glyph="›"
              onPress={() =>
                monthOpen ? setMonthOffset((m) => m + 1) : setWeekOffset((w) => w + 1)
              }
            />
          </View>
        </View>
      </View>

      {monthOpen ? (
        <MonthCalendar weeks={month.weeks} selectedKey={selectedKey} onSelect={select} />
      ) : (
        <WeekStrip week={week} selectedKey={selectedKey} onSelect={select} />
      )}

      {groups.earlier.length > 0 ? (
        <Text style={[styles.note, { color: theme.danger }]}>
          {plural(groups.earlier.length, 'tarefa atrasada', 'tarefas atrasadas')}: ficam em Hoje.
        </Text>
      ) : null}

      {empty ? (
        <EmptyState
          title="Nada pela frente"
          message="Nenhuma tarefa aberta nem evento na agenda. Use o + pra planejar algo, com data."
        />
      ) : null}

      {!empty && !selectedHasItems ? (
        <Text style={[styles.note, { color: theme.textSecondary }]}>
          Nada em {formatDay(selectedDay, now).toLowerCase()}.
        </Text>
      ) : null}

      {groups.days.map((d) => (
        <Section
          key={d.key}
          title={dayTitle(d.day, now)}
          count={d.tasks.length > 0 ? d.tasks.length : undefined}
        >
          {d.events.map((e) => (
            <View
              key={e.id}
              accessible
              accessibilityLabel={`Evento da agenda: ${e.title}, ${e.allDay ? 'dia inteiro' : `${hhmm(e.start)} às ${hhmm(e.end)}`}`}
              style={[styles.event, { borderColor: theme.backgroundSelected }]}
            >
              <Text style={[styles.eventWhen, { color: theme.textSecondary }]}>
                {e.allDay ? 'Dia inteiro' : `${hhmm(e.start)}–${hhmm(e.end)}`}
              </Text>
              <Text style={[styles.eventTitle, { color: theme.textSecondary }]} numberOfLines={2}>
                {e.title}
              </Text>
            </View>
          ))}
          {d.tasks.map((t) => (
            <TaskRow key={t.id} task={t} now={now} onPress={() => open(t)} />
          ))}
        </Section>
      ))}

      {groups.undated.length > 0 ? (
        <View style={styles.undated}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: undatedOpen }}
            onPress={() => setUndatedOpen((v) => !v)}
          >
            <Text style={[styles.undatedTitle, { color: theme.textSecondary }]}>
              SEM DATA ({groups.undated.length}) {undatedOpen ? '▴' : '▾'}
            </Text>
          </Pressable>
          {undatedOpen
            ? groups.undated.map((t) => (
                <TaskRow key={t.id} task={t} now={now} onPress={() => open(t)} />
              ))
            : null}
        </View>
      ) : null}
    </Screen>
  );
}

/** Meses de diferença entre o mês de `day` e o de `now`. */
function weekOffsetMonth(day: number, now: number): number {
  const a = new Date(now);
  const b = new Date(day);
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
}

function dayTitle(day: number, now: number): string {
  if (isSameDay(day, now)) return 'Hoje';
  if (isSameDay(day, new Date(now).setDate(new Date(now).getDate() + 1))) return 'Amanhã';
  return format(day, "EEEE, d 'de' MMM", { locale: ptBR });
}

function NavButton({
  label,
  glyph,
  onPress,
}: {
  label: string;
  glyph: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={[styles.navButton, { backgroundColor: theme.backgroundElement }]}
    >
      <Text style={[styles.navGlyph, { color: theme.text }]}>{glyph}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.one },
  title: { fontSize: 34, fontFamily: DisplayFont.bold, lineHeight: 40, letterSpacing: -0.7 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthButton: { paddingVertical: Spacing.one },
  monthLabel: { fontSize: 15, fontWeight: 500 },
  nav: { flexDirection: 'row', gap: Spacing.two },
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navGlyph: { fontSize: 22, lineHeight: 26 },
  note: { fontSize: 13, lineHeight: 18 },
  // Evento: sem preenchimento, só contorno tracejado, pra não parecer tarefa.
  event: {
    flexDirection: 'row',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  eventWhen: { fontSize: 13, fontWeight: 600, minWidth: 96, fontVariant: ['tabular-nums'] },
  eventTitle: { flex: 1, fontSize: 14 },
  undated: { gap: Spacing.two },
  undatedTitle: { fontSize: 12, fontFamily: DisplayFont.semibold, letterSpacing: 1 },
});
