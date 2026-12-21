// Aba Em breve: faixa da semana, calendário do mês e todos os dias em sequência, com
// os eventos da agenda num cartão à parte (só leitura, nunca geram dívida).
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { capitalize } from '@/components/format';
import { Screen } from '@/components/screen';
import { TaskRow } from '@/components/task-row';
import { useUndoFooter } from '@/components/undo-toast';
import { AppText, Button, Card, EmptyState, Icon } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { toggleCollapsed, useCollapsed } from '@/features/organize/collapsed';
import { ActionSheet, type MenuAction } from '@/features/organize/sheets';
import { setTaskDate, useOpenTasks, type TaskView } from '@/features/tasks';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

import {
  countByDay,
  dayHeading,
  dayKey,
  compactDays,
  daySequence,
  gapLabel,
  groupByDay,
  monthGrid,
  weekOffsetOf,
  weekStrip,
  type DayCell,
} from './group-by-day';
import { useAgendaEvents } from './use-agenda-events';
import { MonthCalendar, WeekStrip } from './week-strip';

const shortDate = (at: number) => `${format(at, 'd MMM', { locale: ptBR }).replace(/[.]$/, '')}.`;
const hhmm = (at: number) => format(at, 'HH:mm');
const UNDATED_KEY = 'upcoming:undated';
/** Dias oferecidos no menu "Mudar de dia". */
const MOVE_DAYS = 14;
/** Janela inicial e passo de "mostrar mais", em dias. */
const WINDOW = 30;
const MORE_STEP = 30;

export function UpcomingScreen() {
  const theme = useTheme();
  const now = useNow();
  const undoFooter = useUndoFooter();
  const tasks = useOpenTasks();
  const events = useAgendaEvents();
  const collapsed = useCollapsed();

  const [selected, setSelected] = useState<number | null>(null); // 00:00 do dia, null = hoje
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [monthOpen, setMonthOpen] = useState(false);
  const [extraDays, setExtraDays] = useState(0);
  const [moving, setMoving] = useState<TaskView | null>(null);

  const counts = useMemo(() => countByDay(tasks), [tasks]);
  const today = new Date(now).setHours(0, 0, 0, 0);
  const selectedDay = selected ?? today;
  const selectedKey = dayKey(selectedDay);
  const groups = useMemo(
    () => groupByDay(tasks, events, now, { from: selectedDay }),
    [tasks, events, now, selectedDay],
  );
  const compact = useMemo(
    () => compactDays(groups.days, selectedDay, Math.min(365, WINDOW + extraDays)),
    [groups.days, selectedDay, extraDays],
  );
  const week = weekStrip(now, weekOffset, counts);
  const month = monthGrid(now, monthOffset, counts);

  const select = (cell: DayCell) => {
    setSelected(cell.day === today ? null : cell.day);
    setWeekOffset(weekOffsetOf(cell.day, now));
    setMonthOpen(false);
    setExtraDays(0);
  };
  const open = (task: TaskView) =>
    router.push({ pathname: '/tarefa/[id]', params: { id: task.id } });

  const title = monthOpen
    ? capitalize(format(month.month, 'MMMM yyyy', { locale: ptBR }))
    : capitalize(format(week[3].day, 'MMMM yyyy', { locale: ptBR }));
  const empty = tasks.length === 0 && events.length === 0;
  const nothingAhead = compact.items.length === 0 && compact.hiddenDays === 0;
  const undatedCollapsed = collapsed.has(UNDATED_KEY);

  const moveActions: MenuAction[] = moving
    ? daySequence([], today, MOVE_DAYS)
        .filter((d) => d.key !== dayKey(moving.plannedAt ?? moving.dueAt ?? 0))
        .map((d) => ({
          key: d.key,
          label: dayHeading(d.day, now),
          icon: 'calendar' as const,
          onPress: () => {
            void setTaskDate(moving.id, { kind: 'end_of_day', day: d.key }).then((r) => {
              if (!r.ok) Alert.alert('Não deu pra mudar o dia', r.error);
            });
          },
        }))
    : [];

  return (
    <Screen tab footer={undoFooter}>
      <View style={styles.header}>
        <AppText variant="titleL" accessibilityRole="header">
          Em breve
        </AppText>
        <View style={styles.monthRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${monthOpen ? 'Fechar' : 'Abrir'} o calendário do mês`}
            accessibilityState={{ expanded: monthOpen }}
            onPress={() => {
              setMonthOffset(monthsBetween(selectedDay, now));
              setMonthOpen((v) => !v);
            }}
            style={styles.monthButton}
          >
            <AppText variant="bodyMedium" color="textMuted">
              {title}
            </AppText>
            <View style={{ transform: [{ rotate: monthOpen ? '180deg' : '0deg' }] }}>
              <Icon name="chevron-down" size={18} color={theme.textMuted} />
            </View>
          </Pressable>
          <View style={styles.nav}>
            <NavButton
              label={monthOpen ? 'Mês anterior' : 'Semana anterior'}
              icon="chevron-left"
              onPress={() =>
                monthOpen ? setMonthOffset((m) => m - 1) : setWeekOffset((w) => w - 1)
              }
            />
            <NavButton
              label={monthOpen ? 'Próximo mês' : 'Próxima semana'}
              icon="chevron-right"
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

      {selected !== null ? (
        <View style={styles.alignStart}>
          <Button
            label="Voltar para hoje"
            variant="ghost"
            size="sm"
            icon="today"
            onPress={() => {
              setSelected(null);
              setWeekOffset(0);
              setExtraDays(0);
            }}
          />
        </View>
      ) : null}

      {groups.earlier.length > 0 ? (
        <AppText variant="caption" color="danger">
          {groups.earlier.length === 1
            ? '1 tarefa atrasada'
            : `${groups.earlier.length} tarefas atrasadas`}
          : ficam em Hoje.
        </AppText>
      ) : null}

      {empty ? (
        <EmptyState
          kind="upcoming"
          title="Nada pela frente"
          message="Nenhuma tarefa aberta nem evento na agenda. Use o + pra planejar algo, com data."
        />
      ) : (
        compact.items.map((item) => {
          if (item.type === 'gap') {
            return (
              <AppText key={item.key} variant="caption" color="textFaint" style={styles.gap}>
                {gapLabel(item.from, item.until)}
              </AppText>
            );
          }
          const d = item.day;
          const isToday = d.day === today;
          return (
            <View key={d.key} style={styles.day}>
              <View style={styles.dayHead}>
                <AppText
                  variant="titleS"
                  accessibilityRole="header"
                  color={isToday ? 'primaryInk' : 'text'}
                >
                  {dayHeading(d.day, now)}
                </AppText>
                {d.tasks.length > 0 ? (
                  <AppText variant="caption" color="textMuted">
                    {d.tasks.length}
                  </AppText>
                ) : null}
              </View>
              {d.events.length > 0 ? (
                <Card style={styles.events}>
                  {d.events.map((e) => (
                    <View
                      key={e.id}
                      accessible
                      accessibilityLabel={`Evento da agenda: ${e.title}, ${e.allDay ? 'dia inteiro' : `${hhmm(e.start)} às ${hhmm(e.end)}`}`}
                      style={styles.event}
                    >
                      <View style={[styles.eventBar, { backgroundColor: theme.info }]} />
                      <View style={styles.eventTexts}>
                        <AppText variant="bodyMedium" numberOfLines={2}>
                          {e.title}
                        </AppText>
                        <AppText variant="caption" color="textMuted">
                          {e.allDay ? 'Dia inteiro' : `${hhmm(e.start)} às ${hhmm(e.end)}`}
                        </AppText>
                      </View>
                    </View>
                  ))}
                </Card>
              ) : null}
              {d.tasks.map((t) => (
                <View key={t.id} style={styles.taskLine}>
                  <View style={styles.flex}>
                    <TaskRow task={t} now={now} onPress={() => open(t)} />
                  </View>
                  {t.phase === 'overdue' ? null : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Mudar o dia de ${t.title}`}
                      onPress={() => setMoving(t)}
                      style={styles.moveButton}
                    >
                      <Icon name="calendar" size={20} color={theme.textMuted} />
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
          );
        })
      )}

      {!empty && nothingAhead ? (
        <AppText variant="caption" color="textFaint" style={styles.gap}>
          {selected === null ? 'Nada com data pela frente.' : 'Nada a partir deste dia.'}
        </AppText>
      ) : null}

      {compact.hiddenDays > 0 && compact.nextDay !== null ? (
        <Button
          label={`Mostrar mais · próximo em ${shortDate(compact.nextDay)}`}
          variant="secondary"
          onPress={() =>
            setExtraDays((n) => {
              // Pelo menos um passo e o suficiente pra alcançar o próximo dia com conteúdo.
              const reach = Math.round(((compact.nextDay ?? 0) - selectedDay) / 86_400_000) + 1;
              return Math.max(n + MORE_STEP, reach - WINDOW);
            })
          }
          fullWidth
        />
      ) : null}

      {groups.undated.length > 0 ? (
        <View style={styles.day}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: !undatedCollapsed }}
            onPress={() => toggleCollapsed(UNDATED_KEY)}
            style={styles.dayHead}
          >
            <View style={{ transform: [{ rotate: undatedCollapsed ? '-90deg' : '0deg' }] }}>
              <Icon name="chevron-down" size={20} color={theme.textMuted} />
            </View>
            <AppText variant="titleS">Sem data</AppText>
            <AppText variant="caption" color="textMuted">
              {groups.undated.length}
            </AppText>
          </Pressable>
          {undatedCollapsed
            ? null
            : groups.undated.map((t) => (
                <TaskRow key={t.id} task={t} now={now} onPress={() => open(t)} />
              ))}
        </View>
      ) : null}

      <ActionSheet
        visible={moving !== null}
        title="Mudar de dia"
        actions={moveActions}
        onClose={() => setMoving(null)}
      />
    </Screen>
  );
}

/** Meses de diferença entre o mês de `day` e o de `now`. */
function monthsBetween(day: number, now: number): number {
  const a = new Date(now);
  const b = new Date(day);
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
}

function NavButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: 'chevron-left' | 'chevron-right';
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={[styles.navButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
    >
      <Icon name={icon} size={20} color={theme.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { gap: Space.s1 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthButton: { flexDirection: 'row', alignItems: 'center', gap: Space.s1, minHeight: 44 },
  nav: { flexDirection: 'row', gap: Space.s2 },
  navButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alignStart: { alignItems: 'flex-start' },
  day: { gap: Space.s1 },
  gap: { paddingVertical: Space.s1 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: Space.s2, minHeight: 40 },
  events: { padding: Space.s3, gap: Space.s3 },
  event: { flexDirection: 'row', gap: Space.s3 },
  eventBar: { width: 4, borderRadius: 2 },
  eventTexts: { flex: 1, gap: 2 },
  taskLine: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  moveButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
