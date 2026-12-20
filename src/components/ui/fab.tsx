import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { BottomTabInset, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-map';
import { AppText } from './text';
import { nextFabVisible } from './ui-logic';

export type FabProps = {
  /** Rótulo lido pelo leitor de tela. Com `extended`, também aparece ao lado do ícone. */
  label: string;
  onPress: () => void;
  icon?: IconName;
  /** Versão estendida (ícone + rótulo), ex.: "Adicionar limite" na aba Bloqueio. */
  extended?: boolean;
  /** false esconde (desliza pra baixo e some). Use com `useHideOnScroll`. */
  visible?: boolean;
  /** Distância da borda de baixo. Padrão: acima da barra de abas. */
  bottom?: number;
};

const SIZE = 56;
const HIDE_OFFSET = 88;

/**
 * Botão de ação flutuante: quadrado arredondado 56 (raio 20), cor primária, ícone
 * `plus` 28. Entra com escala 0,6 → 1 e some deslizando quando `visible=false`.
 */
export function Fab({
  label,
  onPress,
  icon = 'plus',
  extended = false,
  visible = true,
  bottom = BottomTabInset + Space.s4,
}: FabProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const enter = useSharedValue(reduced ? 1 : 0);
  const shown = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    enter.value = withTiming(1, { duration: reduced ? 0 : 220, easing: Easing.out(Easing.cubic) });
  }, [enter, reduced]);

  useEffect(() => {
    shown.value = withTiming(visible ? 1 : 0, { duration: reduced ? 0 : 180 });
  }, [visible, shown, reduced]);

  const style = useAnimatedStyle(() => ({
    opacity: enter.value * shown.value,
    transform: [
      { scale: 0.6 + 0.4 * enter.value },
      { translateY: (1 - shown.value) * HIDE_OFFSET },
    ],
  }));

  return (
    <Animated.View
      pointerEvents={visible ? 'box-none' : 'none'}
      style={[styles.wrap, { bottom }, style]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        android_ripple={{ color: '#00000020' }}
        style={[styles.fab, { backgroundColor: theme.primary }, extended && styles.extended]}
      >
        <Icon name={icon} size={28} color={theme.onPrimary} />
        {extended ? (
          <AppText variant="bodyStrong" style={{ color: theme.onPrimary }}>
            {label}
          </AppText>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

/**
 * Esconde o FAB rolando pra baixo e mostra rolando pra cima.
 * Uso: `const fab = useHideOnScroll();` → `<ScrollView onScroll={fab.onScroll} scrollEventThrottle={16}>`
 * e `<Fab visible={fab.visible} .../>`.
 */
export function useHideOnScroll() {
  const [visible, setVisible] = useState(true);
  const lastY = useRef(0);

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = e.nativeEvent.contentOffset.y;
    const next = nextFabVisible(lastY.current, y, visible);
    // Só avança a referência quando houve movimento de verdade (evita perder o sentido).
    if (next !== visible || Math.abs(y - lastY.current) >= 8 || y <= 0) lastY.current = y;
    if (next !== visible) setVisible(next);
  }

  return { visible, onScroll };
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', right: Space.s4 },
  fab: {
    minWidth: SIZE,
    height: SIZE,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: Space.s2,
    elevation: 6,
    overflow: 'hidden',
  },
  extended: { paddingHorizontal: Space.s5 },
});
