// Lista reordenável por arrastar a alça. Sem biblioteca: Gesture Handler (pan na alça)
// + Reanimated (os vizinhos abrem espaço enquanto o item acompanha o dedo).
// Funciona dentro de um ScrollView: a alça ativa o gesto e o Android para de rolar.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { hapticLight } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { dropIndex, moveItem, shiftFor } from './logic';

export type ReorderableListProps<T> = {
  items: readonly T[];
  keyOf: (item: T) => string;
  /** Conteúdo da linha (a alça fica à direita, fora dele). */
  renderItem: (item: T) => ReactNode;
  /** Chamado no fim do arrasto, com todos os ids na nova ordem. */
  onReorder: (orderedIds: string[]) => void;
  /** Rótulo da alça pro leitor de tela. */
  handleLabel?: (item: T) => string;
};

type Shared = {
  heights: SharedValue<number[]>;
  active: SharedValue<number>;
  over: SharedValue<number>;
  dragY: SharedValue<number>;
};

export function ReorderableList<T>({
  items,
  keyOf,
  renderItem,
  onReorder,
  handleLabel,
}: ReorderableListProps<T>) {
  const ids = items.map(keyOf);
  const signature = ids.join('|');
  // Ordem otimista: vale do soltar até o banco devolver a lista nova.
  const [local, setLocal] = useState<{ base: string; order: string[] } | null>(null);

  const byId = useMemo(() => new Map(items.map((i) => [keyOf(i), i])), [items, keyOf]);
  // Vale só enquanto a lista do banco ainda é a de antes do arrasto.
  const order = (local && local.base === signature ? local.order : ids).filter((id) =>
    byId.has(id),
  );

  const heightById = useRef<Record<string, number>>({});
  const heights = useSharedValue<number[]>([]);
  const active = useSharedValue(-1);
  const over = useSharedValue(-1);
  const dragY = useSharedValue(0);
  const shared: Shared = { heights, active, over, dragY };

  const orderKey = order.join('|');
  const publishHeights = useCallback(() => {
    heights.set(orderKey.split('|').map((id) => heightById.current[id] ?? 0));
  }, [heights, orderKey]);
  useEffect(publishHeights, [publishHeights]);

  const reset = useCallback(() => {
    active.set(-1);
    over.set(-1);
    dragY.set(0);
  }, [active, over, dragY]);

  const settle = useRef(false);
  useLayoutEffect(() => {
    if (settle.current) {
      settle.current = false;
      reset();
    }
  }, [local, reset]);

  const finish = useCallback(
    (from: number, to: number) => {
      if (from === to || from < 0) {
        reset();
        return;
      }
      const next = moveItem(order, from, to);
      settle.current = true;
      setLocal({ base: signature, order: next });
      onReorder(next);
    },
    [order, signature, onReorder, reset],
  );

  return (
    <View>
      {order.map((id, index) => {
        const item = byId.get(id) as T;
        return (
          <DragRow
            key={id}
            index={index}
            shared={shared}
            label={handleLabel ? handleLabel(item) : 'Arrastar para reordenar'}
            onLayoutHeight={(h) => {
              if (heightById.current[id] !== h) {
                heightById.current[id] = h;
                publishHeights();
              }
            }}
            onFinish={finish}
          >
            {renderItem(item)}
          </DragRow>
        );
      })}
    </View>
  );
}

type DragRowProps = {
  index: number;
  shared: Shared;
  label: string;
  children: ReactNode;
  onLayoutHeight: (height: number) => void;
  onFinish: (from: number, to: number) => void;
};

function DragRow({ index, shared, label, children, onLayoutHeight, onFinish }: DragRowProps) {
  const { heights, active, over, dragY } = shared;

  const pan = usePanGesture({
    activeOffsetY: [-4, 4],
    failOffsetX: [-48, 48],
    onActivate: () => {
      'worklet';
      active.set(index);
      over.set(index);
      dragY.set(0);
      scheduleOnRN(hapticLight);
    },
    onUpdate: (e) => {
      'worklet';
      if (active.get() !== index) return;
      dragY.set(e.translationY);
      const next = dropIndex(heights.get(), index, e.translationY);
      if (next !== over.get()) {
        over.set(next);
        scheduleOnRN(hapticLight);
      }
    },
    onFinalize: () => {
      'worklet';
      if (active.get() !== index) return;
      scheduleOnRN(onFinish, index, over.get());
    },
  });

  const style = useAnimatedStyle(() => {
    const a = active.get();
    if (a < 0) return { transform: [{ translateY: 0 }, { scale: 1 }], zIndex: 0 };
    if (a === index) {
      return { transform: [{ translateY: dragY.get() }, { scale: 1.02 }], zIndex: 10 };
    }
    return {
      transform: [{ translateY: shiftFor(heights.get(), index, a, over.get()) }, { scale: 1 }],
      zIndex: 0,
    };
  });

  return (
    <Animated.View style={style} onLayout={(e) => onLayoutHeight(e.nativeEvent.layout.height)}>
      <View style={styles.row}>
        <View style={styles.content}>{children}</View>
        <GestureDetector gesture={pan}>
          <View
            collapsable={false}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={label}
            style={styles.handle}
          >
            <GripIcon />
          </View>
        </GestureDetector>
      </View>
    </Animated.View>
  );
}

/** Seis pontinhos (alça de arrastar), só com Views. */
function GripIcon() {
  const theme = useTheme();
  return (
    <View style={styles.grip} accessibilityElementsHidden importantForAccessibility="no">
      {[0, 1, 2].map((r) => (
        <View key={r} style={styles.gripRow}>
          <View style={[styles.dot, { backgroundColor: theme.textFaint }]} />
          <View style={[styles.dot, { backgroundColor: theme.textFaint }]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: Space.s1 },
  content: { flex: 1 },
  handle: {
    width: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
  },
  grip: { gap: 3 },
  gripRow: { flexDirection: 'row', gap: 3 },
  dot: { width: 4, height: 4, borderRadius: 2 },
});
