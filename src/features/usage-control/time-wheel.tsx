// Seletor de tempo em roda: horas (0 a 23) e minutos (0 a 59), qualquer minuto.
// Feito com ScrollView + snapToInterval (sem biblioteca). Cada roda também responde
// ao leitor de tela como "ajustável" (aumentar e diminuir).
import { useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type ScrollViewInstance,
  type NativeSyntheticEvent,
} from 'react-native';

import { AppText, hapticLight } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { HoursMinutes } from './limit-form';

const ITEM_H = 44;
const VISIBLE = 5;
const PAD = ITEM_H * Math.floor(VISIBLE / 2);

function clampIndex(y: number, count: number): number {
  return Math.min(count - 1, Math.max(0, Math.round(y / ITEM_H)));
}

function Wheel({
  count,
  value,
  onChange,
  unit,
  unitSingular,
}: {
  count: number;
  value: number;
  onChange: (value: number) => void;
  /** "horas", "minutos": lido pelo leitor de tela e mostrado ao lado do número. */
  unit: string;
  unitSingular: string;
}) {
  const theme = useTheme();
  const ref = useRef<ScrollViewInstance>(null);
  // O que está no centro agora (muda enquanto rola); `value` só muda quando a roda para.
  const [live, setLive] = useState(value);

  const items = Array.from({ length: count }, (_, i) => i);

  function settle(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const index = clampIndex(e.nativeEvent.contentOffset.y, count);
    setLive(index);
    if (index !== value) {
      hapticLight();
      onChange(index);
    }
  }

  function goTo(index: number) {
    const next = Math.min(count - 1, Math.max(0, index));
    ref.current?.scrollTo({ y: next * ITEM_H, animated: true });
    setLive(next);
    if (next !== value) onChange(next);
  }

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={unit}
      accessibilityValue={{ text: `${value} ${value === 1 ? unitSingular : unit}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'increment') goTo(value + 1);
        if (e.nativeEvent.actionName === 'decrement') goTo(value - 1);
      }}
      style={styles.wheelWrap}
    >
      <View
        pointerEvents="none"
        style={[styles.band, { backgroundColor: theme.surfaceActive, top: PAD }]}
      />
      <ScrollView
        ref={ref}
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        snapToInterval={ITEM_H}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: value * ITEM_H }}
        contentContainerStyle={{ paddingVertical: PAD }}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const index = clampIndex(e.nativeEvent.contentOffset.y, count);
          if (index !== live) setLive(index);
        }}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={(e) => {
          // Soltou parado (sem embalo): não vem "momentum end".
          if (Math.abs(e.nativeEvent.velocity?.y ?? 0) < 0.05) settle(e);
        }}
        importantForAccessibility="no-hide-descendants"
      >
        {items.map((i) => (
          <Pressable
            key={i}
            onPress={() => goTo(i)}
            style={styles.item}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            <AppText
              variant={i === live ? 'titleM' : 'body'}
              color={i === live ? 'text' : 'textFaint'}
              style={styles.number}
            >
              {String(i).padStart(2, '0')}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export function TimeWheel({
  value,
  onChange,
}: {
  value: HoursMinutes;
  onChange: (value: HoursMinutes) => void;
}) {
  return (
    <View style={styles.row} accessibilityLabel="Tempo por dia, em horas e minutos">
      <View style={styles.col}>
        <Wheel
          count={24}
          value={value.hours}
          unit="horas"
          unitSingular="hora"
          onChange={(hours) => onChange({ ...value, hours })}
        />
        <AppText variant="label" color="textMuted">
          horas
        </AppText>
      </View>
      <View style={styles.col}>
        <Wheel
          count={60}
          value={value.minutes}
          unit="minutos"
          unitSingular="minuto"
          onChange={(minutes) => onChange({ ...value, minutes })}
        />
        <AppText variant="label" color="textMuted">
          minutos
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: Space.s6 },
  col: { alignItems: 'center', gap: Space.s1 },
  wheelWrap: { width: 96, height: ITEM_H * VISIBLE },
  scroll: { flex: 1 },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ITEM_H,
    borderRadius: Radius.sm,
  },
  item: { height: ITEM_H, alignItems: 'center', justifyContent: 'center' },
  number: { textAlign: 'center' },
});
