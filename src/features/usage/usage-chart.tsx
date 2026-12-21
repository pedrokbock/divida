// Gráfico do dia com alternância linha/barras. Tocar numa coluna mostra o valor.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, FilterChip } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { Bar } from './summary';
import { barValueText, linePoints, lineSegments } from './usage-view';

const HEIGHT = 140;
const HOUR_TICKS = [0, 6, 12, 18, 23];
const DOT = 8;

export type ChartMode = 'bars' | 'line';

export function UsageChart({ bars, byHour }: { bars: Bar[]; byHour: boolean }) {
  const theme = useTheme();
  const [mode, setMode] = useState<ChartMode>('bars');
  // A seleção vale só pros mesmos dados (trocar de dia a descarta).
  const signature = bars.map((b) => b.ms).join(',');
  const [pick, setPick] = useState<{ signature: string; index: number } | null>(null);
  const selected = pick && pick.signature === signature ? pick.index : null;
  const [width, setWidth] = useState(0);

  const points = linePoints(
    bars.map((b) => b.ratio),
    width,
    HEIGHT - DOT,
  );
  const segments = lineSegments(points);
  const picked = selected !== null ? bars[selected] : null;

  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <AppText variant="bodyMedium" color={picked ? 'text' : 'textMuted'} style={styles.value}>
          {picked ? barValueText(picked, byHour) : 'Toque numa coluna para ver o valor'}
        </AppText>
        <FilterChip
          label={mode === 'bars' ? 'Barras' : 'Linha'}
          icon="usage"
          onPress={() => setMode((m) => (m === 'bars' ? 'line' : 'bars'))}
        />
      </View>

      <View
        style={styles.chart}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessibilityLabel={`Gráfico de ${mode === 'bars' ? 'barras' : 'linha'}`}
      >
        {mode === 'bars' ? (
          <View style={styles.row} pointerEvents="none">
            {bars.map((bar, i) => (
              <View key={bar.label} style={styles.slot}>
                <View
                  style={[
                    styles.bar,
                    {
                      backgroundColor: i === selected ? theme.primaryInk : theme.primary,
                      height: bar.ms > 0 ? Math.max(3, bar.ratio * (HEIGHT - DOT)) : 1,
                      opacity: bar.ms > 0 ? 1 : 0.25,
                    },
                  ]}
                />
              </View>
            ))}
          </View>
        ) : (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {segments.map((s, i) => (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  left: s.cx - s.length / 2,
                  top: s.cy + DOT / 2 - 1,
                  width: s.length,
                  height: 2,
                  backgroundColor: theme.primary,
                  transform: [{ rotate: `${s.angle}deg` }],
                }}
              />
            ))}
            {points.map((p, i) => (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  left: p.x - DOT / 2,
                  top: p.y,
                  width: DOT,
                  height: DOT,
                  borderRadius: DOT / 2,
                  backgroundColor: i === selected ? theme.primaryInk : theme.primary,
                  opacity: bars[i].ms > 0 || i === selected ? 1 : 0.35,
                }}
              />
            ))}
          </View>
        )}

        {/* Camada de toque: uma coluna inteira por barra (área grande). */}
        <View style={[StyleSheet.absoluteFill, styles.row]}>
          {bars.map((bar, i) => (
            <Pressable
              key={bar.label}
              accessibilityRole="button"
              accessibilityLabel={barValueText(bar, byHour)}
              onPress={() => setPick(selected === i ? null : { signature, index: i })}
              style={styles.touch}
            />
          ))}
        </View>
      </View>

      <View style={styles.ticks}>
        {byHour
          ? HOUR_TICKS.map((h) => (
              <AppText key={h} variant="micro" color="textMuted">
                {h} h
              </AppText>
            ))
          : bars.map((b) => (
              <AppText
                key={b.label}
                variant="micro"
                color="textMuted"
                numberOfLines={1}
                style={styles.appTick}
              >
                {b.label}
              </AppText>
            ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Space.s2 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { flex: 1, marginRight: Space.s2 },
  chart: { height: HEIGHT },
  row: { flex: 1, flexDirection: 'row', alignItems: 'flex-end' },
  slot: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 1 },
  bar: { width: '100%', borderRadius: Radius.xs / 2 },
  touch: { flex: 1, height: '100%' },
  ticks: { flexDirection: 'row', justifyContent: 'space-between' },
  appTick: { flex: 1, textAlign: 'center' },
});
