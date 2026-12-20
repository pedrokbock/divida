// Aba Uso: gráfico do dia, tempo por app com porcentagem, navegação entre os
// dias e as tarefas do dia junto ("50 min de tela, 3 de 5 tarefas feitas").
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { DisplayFont, Spacing } from '@/constants/theme';
import { requireFeature } from '@/features/permissions';
import { formatDuration } from '@/features/report/format';
import { useDoneTasks, useOpenTasks, useShameList } from '@/features/tasks';
import { useGuardStatus } from '@/hooks/use-guard-status';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { utcOffset } from '@/lib/clock';

import {
  appBars,
  chartKind,
  clampDaysBack,
  daySummaryText,
  dayTitle,
  hourBars,
  taskDaySummary,
  usageDay,
  type Bar,
} from './summary';
import { useUsageDay } from './use-usage-day';

const CHART_HEIGHT = 120;
const HOUR_TICKS = [0, 6, 12, 18, 23];

export function UsageScreen() {
  const theme = useTheme();
  const now = useNow(60_000);
  const offset = utcOffset(now);
  const guard = useGuardStatus();
  const permitted = guard.permissions.usageAccess;

  const [daysBack, setDaysBack] = useState(0);
  const [focusTick, setFocusTick] = useState(0);
  useFocusEffect(useCallback(() => setFocusTick((n) => n + 1), []));

  const day = useMemo(() => usageDay(now, offset, daysBack), [now, offset, daysBack]);
  const isToday = daysBack === 0;
  // Hoje relê a cada minuto; dia passado só ao ganhar foco.
  const refreshKey = focusTick * 100_000 + (isToday ? Math.floor(now / 60_000) % 100_000 : 0);
  const data = useUsageDay(day, now, permitted, refreshKey);

  const open = useOpenTasks();
  const done = useDoneTasks();
  const archived = useShameList();
  const taskSummary = useMemo(
    () => taskDaySummary([...open, ...done, ...archived], day),
    [open, done, archived, day],
  );

  const kind = chartKind(data.msByHour, data.usage);
  const bars = kind === 'hour' ? hourBars(data.msByHour ?? []) : appBars(data.usage);
  const hasData = data.usage.totalMs > 0;
  const summaryMs = permitted ? data.usage.totalMs : null;

  return (
    <Screen tab>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
        Uso
      </Text>

      <View style={styles.nav}>
        <NavButton
          label="Dia anterior"
          glyph="‹"
          onPress={() => setDaysBack((n) => clampDaysBack(n + 1))}
        />
        <Text accessibilityRole="header" style={[styles.dayTitle, { color: theme.text }]}>
          {dayTitle(day, now, offset)}
        </Text>
        <NavButton
          label="Próximo dia"
          glyph="›"
          disabled={isToday}
          onPress={() => setDaysBack((n) => clampDaysBack(n - 1))}
        />
      </View>

      {!permitted ? (
        <EmptyState
          title="Sem acesso ao uso"
          message="Pra mostrar o tempo de tela, o Dívida precisa do acesso ao uso do Android. Nada sai do celular."
        >
          <Button label="Ativar em Permissões" onPress={() => void requireFeature('usageStats')} />
        </EmptyState>
      ) : (
        <>
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <Text style={[styles.total, { color: theme.text }]}>
              {data.loading ? '…' : formatDuration(data.usage.totalMs)}
            </Text>
            <Text style={[styles.caption, { color: theme.textSecondary }]}>
              {daySummaryText(summaryMs, taskSummary)}
            </Text>
          </View>

          {!data.loading && !hasData ? (
            <EmptyState
              title="Sem tempo de tela registrado"
              message={
                isToday
                  ? 'Ainda não há uso dos apps medidos hoje, ou o Android ainda não entregou.'
                  : 'Não há registro desse dia. O Android guarda poucos dias, e o Dívida só copia o que viu.'
              }
            />
          ) : null}

          {hasData ? (
            <Section
              title={kind === 'hour' ? 'Por hora' : 'Por app'}
              hint={
                kind === 'app'
                  ? 'Esse dia não tem detalhe por hora; as barras mostram os apps.'
                  : undefined
              }
            >
              <Chart bars={bars} byHour={kind === 'hour'} />
            </Section>
          ) : null}

          {hasData ? (
            <Section title="Tempo por app" count={data.usage.apps.length}>
              <View style={styles.list}>
                {data.usage.apps.map((app) => (
                  <View
                    key={app.package}
                    accessible
                    accessibilityLabel={`${app.label}, ${formatDuration(app.ms)}, ${app.percent} por cento`}
                    style={styles.appRow}
                  >
                    <View style={styles.appHead}>
                      <Text style={[styles.appName, { color: theme.text }]}>{app.label}</Text>
                      <Text style={[styles.appTime, { color: theme.textSecondary }]}>
                        {formatDuration(app.ms)} · {app.percent}%
                      </Text>
                    </View>
                    <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
                      <View
                        style={[
                          styles.fill,
                          { backgroundColor: theme.primary, width: `${Math.max(app.percent, 2)}%` },
                        ]}
                      />
                    </View>
                  </View>
                ))}
              </View>
            </Section>
          ) : null}

          <Text style={[styles.note, { color: theme.textSecondary }]}>
            Só entram Instagram, YouTube, TikTok e Kwai. Instagram e YouTube contam o app inteiro,
            não só Reels e Shorts.
          </Text>
        </>
      )}
    </Screen>
  );
}

function Chart({ bars, byHour }: { bars: Bar[]; byHour: boolean }) {
  const theme = useTheme();
  const summary = bars
    .filter((b) => b.ms > 0)
    .map((b) => `${byHour ? `${b.label} h` : b.label}: ${formatDuration(b.ms)}`)
    .join('; ');
  return (
    <View
      accessible
      accessibilityLabel={`Gráfico. ${summary || 'Sem uso.'}`}
      style={[styles.card, { backgroundColor: theme.backgroundElement }]}
    >
      <View style={styles.chart}>
        {bars.map((bar) => (
          <View key={bar.label} style={styles.barSlot}>
            <View
              style={[
                styles.bar,
                {
                  backgroundColor: theme.primary,
                  // Barra com tempo mas minúscula ainda aparece (mínimo de 3 px).
                  height: bar.ms > 0 ? Math.max(3, bar.ratio * CHART_HEIGHT) : 1,
                  opacity: bar.ms > 0 ? 1 : 0.25,
                },
              ]}
            />
          </View>
        ))}
      </View>
      {byHour ? (
        <View style={styles.ticks}>
          {HOUR_TICKS.map((h) => (
            <Text key={h} style={[styles.tick, { color: theme.textSecondary }]}>
              {h} h
            </Text>
          ))}
        </View>
      ) : (
        <View style={styles.ticks}>
          {bars.map((b) => (
            <Text
              key={b.label}
              numberOfLines={1}
              style={[styles.tick, styles.appTick, { color: theme.textSecondary }]}
            >
              {b.label}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

function NavButton({
  label,
  glyph,
  onPress,
  disabled = false,
}: {
  label: string;
  glyph: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={[styles.navButton, { backgroundColor: theme.backgroundElement }]}
    >
      <Text style={[styles.navGlyph, { color: theme.text, opacity: disabled ? 0.3 : 1 }]}>
        {glyph}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontFamily: DisplayFont.bold },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayTitle: { fontSize: 18, fontFamily: DisplayFont.semibold },
  navButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navGlyph: { fontSize: 26, lineHeight: 30 },
  card: { borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
  total: { fontSize: 36, fontFamily: DisplayFont.bold },
  caption: { fontSize: 14, lineHeight: 20 },
  chart: { height: CHART_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  barSlot: { flex: 1, justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 3 },
  ticks: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing.two },
  tick: { fontSize: 11 },
  appTick: { flex: 1, textAlign: 'center' },
  list: { gap: Spacing.three },
  appRow: { gap: Spacing.one },
  appHead: { flexDirection: 'row', justifyContent: 'space-between' },
  appName: { fontSize: 15, fontWeight: 600 },
  appTime: { fontSize: 14 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  note: { fontSize: 12, lineHeight: 18 },
});
