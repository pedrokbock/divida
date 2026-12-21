// Detalhe de um app na aba Uso (folha): uso de hoje, últimos 7 dias e atalho pra
// limitar o app na aba Bloqueio (só navega; quem configura é a aba Bloqueio).
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Sheet } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import type { UtcOffsetMinutes } from '@/core/rules-engine';
import { formatDuration } from '@/features/report/format';
import { AppIcon } from '@/features/usage/app-icon';
import { weekdayLetter, weekStats } from '@/features/usage/usage-view';
import { useTheme } from '@/hooks/use-theme';

import { useAppWeek } from './use-app-week';

export interface DetailApp {
  package: string;
  label: string;
  iconUri: string | null;
  /** Tempo do app no dia que a aba mostra. */
  ms: number;
  percent: number;
  categoryLabel: string;
}

const BAR_AREA = 72;

export function AppDetailSheet({
  app,
  now,
  offset,
  onClose,
}: {
  app: DetailApp | null;
  now: number;
  offset: UtcOffsetMinutes;
  onClose: () => void;
}) {
  const theme = useTheme();
  const week = useAppWeek(app?.package ?? null, now, offset);
  const stats = weekStats(week.perDayMs);
  const max = Math.max(0, ...week.perDayMs);

  function limit() {
    onClose();
    router.navigate('/bloqueio');
  }

  return (
    <Sheet visible={app !== null} onClose={onClose} title={app?.label}>
      {app ? (
        <View style={styles.body}>
          <View style={styles.head}>
            <AppIcon uri={app.iconUri} label={app.label} size={48} />
            <View style={styles.headText}>
              <AppText variant="display">{formatDuration(app.ms)}</AppText>
              <AppText variant="caption" color="textMuted">
                {app.percent}% do dia · {app.categoryLabel}
              </AppText>
            </View>
          </View>

          <Card>
            <AppText variant="label" color="textMuted">
              Últimos 7 dias
            </AppText>
            {week.available ? (
              <>
                <View style={styles.chart}>
                  {week.perDayMs.map((ms, i) => (
                    <View key={week.days[i].key} style={styles.col}>
                      <View
                        accessible
                        accessibilityLabel={`${week.days[i].key}: ${formatDuration(ms)}`}
                        style={[
                          styles.bar,
                          {
                            height: ms > 0 ? Math.max(3, (ms / max) * BAR_AREA) : 1,
                            backgroundColor: i === stats.peakIndex ? theme.primary : theme.border,
                          },
                        ]}
                      />
                      <AppText variant="micro" color="textMuted">
                        {weekdayLetter(week.days[i], offset)}
                      </AppText>
                    </View>
                  ))}
                </View>
                <View style={styles.stats}>
                  <Stat label="Total" value={formatDuration(stats.totalMs)} />
                  <Stat label="Média por dia" value={formatDuration(stats.averageMs)} />
                </View>
              </>
            ) : (
              <AppText variant="body" color="textMuted">
                O Android não entregou o histórico desses dias. Ele guarda poucos dias.
              </AppText>
            )}
          </Card>

          <Button
            label="Limitar este app"
            icon="block"
            variant="secondary"
            fullWidth
            onPress={limit}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="titleS">{value}</AppText>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: Space.s4, paddingBottom: Space.s4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.s3 },
  headText: { flex: 1 },
  chart: {
    height: BAR_AREA + 20,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Space.s2,
    marginTop: Space.s3,
  },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: Space.s1 },
  bar: { width: '70%', borderRadius: Radius.xs / 2 },
  stats: { flexDirection: 'row', gap: Space.s6, marginTop: Space.s3 },
  stat: { gap: 2 },
});
