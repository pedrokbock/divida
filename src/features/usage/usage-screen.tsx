// Aba Uso (estilo StayFree): total do dia, gráfico (barras/linha), filtro por
// categoria, apps com ícone, % e barra, detalhe por app e o resumo do dia
// ("50 min de tela, 3 de 5 tarefas feitas").
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppText, Button, Card, EmptyState, FilterChip, Icon } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import type { AppCategory } from '@/core/rules-engine';
import { AppDetailSheet, type DetailApp } from '@/features/app-detail';
import { formatDuration } from '@/features/report/format';
import { useDoneTasks, useOpenTasks, useShameList } from '@/features/tasks';
import { useGuardStatus } from '@/hooks/use-guard-status';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { utcOffset } from '@/lib/clock';

import { AppUsageRow } from './app-usage-row';
import {
  appBars,
  chartKind,
  clampDaysBack,
  daySummaryText,
  dayTitle,
  hourBars,
  taskDaySummary,
  usageDay,
} from './summary';
import { UsageChart } from './usage-chart';
import { useAppInfo } from './use-app-info';
import { useUsageDay } from './use-usage-day';
import { categoriesWithUsage, categoryLabel, filterByCategory } from './usage-view';

export function UsageScreen() {
  const theme = useTheme();
  const now = useNow(60_000);
  const offset = utcOffset(now);
  const guard = useGuardStatus();
  const permitted = guard.permissions.usageAccess;
  const info = useAppInfo();

  const [daysBack, setDaysBack] = useState(0);
  const [focusTick, setFocusTick] = useState(0);
  const [category, setCategory] = useState<AppCategory | null>(null);
  const [detail, setDetail] = useState<DetailApp | null>(null);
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

  const categories = useMemo(
    () => categoriesWithUsage(data.usage, info.category),
    [data.usage, info.category],
  );
  // Categoria escolhida que não existe nesse dia volta a "Todos".
  const activeCategory = category !== null && categories.includes(category) ? category : null;
  const shown = useMemo(
    () => filterByCategory(data.usage, activeCategory, info.category),
    [data.usage, activeCategory, info.category],
  );
  const topApp = data.usage.apps[0];

  function openDetail(pkg: string) {
    const app = data.usage.apps.find((a) => a.package === pkg);
    if (!app) return;
    setDetail({
      package: app.package,
      label: app.label,
      iconUri: info.iconUri(app.package),
      ms: app.ms,
      percent: app.percent,
      categoryLabel: categoryLabel(info.category(app.package)),
    });
  }

  return (
    <Screen tab>
      <AppText variant="titleL" accessibilityRole="header">
        Uso
      </AppText>

      <View style={styles.nav}>
        <NavButton
          label="Dia anterior"
          icon="chevron-left"
          onPress={() => setDaysBack((n) => clampDaysBack(n + 1))}
        />
        <AppText variant="titleS" accessibilityRole="header">
          {dayTitle(day, now, offset)}
        </AppText>
        <NavButton
          label="Próximo dia"
          icon="chevron-right"
          disabled={isToday}
          onPress={() => setDaysBack((n) => clampDaysBack(n - 1))}
        />
      </View>

      {!permitted ? (
        <EmptyState
          kind="blocks"
          title="Sem acesso ao uso"
          message="Pra mostrar o tempo de tela, o Dívida precisa do acesso ao uso do Android. Nada sai do celular."
        >
          <Button label="Abrir o guia de permissões" onPress={() => router.push('/permissoes')} />
        </EmptyState>
      ) : (
        <>
          <Card
            onPress={topApp ? () => openDetail(topApp.package) : undefined}
            accessibilityLabel={
              topApp
                ? `Tempo de tela ${formatDuration(data.usage.totalMs)}. Ver detalhe de ${topApp.label}`
                : undefined
            }
          >
            <AppText variant="caption" color="textMuted">
              Tempo de tela
            </AppText>
            <AppText variant="display">
              {data.loading ? '…' : formatDuration(data.usage.totalMs)}
            </AppText>
            {topApp ? (
              <View style={styles.topLink}>
                <AppText variant="caption" color="textMuted" style={styles.flex}>
                  Mais usado: {topApp.label} · {formatDuration(topApp.ms)}
                </AppText>
                <Icon name="chevron-right" size={20} color={theme.textFaint} />
              </View>
            ) : null}
          </Card>

          <Card
            variant="tonal"
            tone="primary"
            accessibilityLabel={daySummaryText(summaryMs, taskSummary)}
          >
            <AppText variant="bodyStrong" color="primaryInk">
              {daySummaryText(summaryMs, taskSummary)}
            </AppText>
          </Card>

          {!data.loading && !hasData ? (
            <EmptyState
              kind="search"
              title="Sem tempo de tela registrado"
              message={
                isToday
                  ? 'Ainda não há uso dos apps medidos hoje, ou o Android ainda não entregou.'
                  : 'Não há registro desse dia. O Android guarda poucos dias, e o Dívida só copia o que viu.'
              }
            />
          ) : null}

          {hasData ? (
            <Card>
              <UsageChart bars={bars} byHour={kind === 'hour'} />
              {kind === 'app' ? (
                <AppText variant="caption" color="textMuted" style={styles.hint}>
                  Esse dia não tem detalhe por hora; o gráfico mostra os apps.
                </AppText>
              ) : null}
            </Card>
          ) : null}

          {hasData ? (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                <FilterChip
                  label="Todos"
                  selected={activeCategory === null}
                  onPress={() => setCategory(null)}
                />
                {categories.map((c) => (
                  <FilterChip
                    key={c}
                    label={categoryLabel(c)}
                    selected={activeCategory === c}
                    onPress={() => setCategory(c)}
                  />
                ))}
              </ScrollView>

              <View>
                <AppText variant="label" color="textMuted" style={styles.listTitle}>
                  Tempo por app · {shown.apps.length}
                </AppText>
                <Card style={styles.listCard}>
                  {shown.apps.map((app, i) => (
                    <View key={app.package}>
                      <AppUsageRow
                        label={app.label}
                        iconUri={info.iconUri(app.package)}
                        ms={app.ms}
                        percent={app.percent}
                        onPress={() => openDetail(app.package)}
                      />
                      {i < shown.apps.length - 1 ? (
                        <View style={[styles.divider, { backgroundColor: theme.border }]} />
                      ) : null}
                    </View>
                  ))}
                </Card>
              </View>
            </>
          ) : null}

          <AppText variant="caption" color="textMuted">
            Mostra o tempo na frente de cada app da gaveta, medido pelo Android; o Dívida e a tela
            inicial ficam de fora. Instagram e YouTube contam o app inteiro, não só Reels e Shorts.
            O Android guarda poucos dias de histórico.
          </AppText>
        </>
      )}

      <AppDetailSheet app={detail} now={now} offset={offset} onClose={() => setDetail(null)} />
    </Screen>
  );
}

function NavButton({
  label,
  icon,
  onPress,
  disabled = false,
}: {
  label: string;
  icon: 'chevron-left' | 'chevron-right';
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
      hitSlop={4}
      style={[styles.navButton, { backgroundColor: theme.surface, opacity: disabled ? 0.35 : 1 }]}
    >
      <Icon name={icon} size={24} color={theme.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navButton: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topLink: { flexDirection: 'row', alignItems: 'center', marginTop: Space.s2 },
  hint: { marginTop: Space.s2 },
  chips: { gap: Space.s2, paddingVertical: Space.s1 },
  listTitle: { marginBottom: Space.s2 },
  listCard: { padding: 0 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 68 },
});
