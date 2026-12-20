import { useEffect, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { AppText } from './text';
import { clampSheetOffset, shouldCloseSheet } from './ui-logic';

export type SheetProps = {
  visible: boolean;
  /** Chamado ao tocar fora, arrastar pra baixo ou apertar "voltar". O pai põe `visible=false`. */
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** Fração máxima da altura da tela. Padrão 0,9. */
  maxHeightFraction?: number;
};

const OPEN_MS = 320;
const CLOSE_MS = 220;
const OPEN_EASING = Easing.bezier(0.2, 0, 0, 1);

/**
 * Folha inferior própria (sem biblioteca): sobe em 320ms, scrim, alça de arrasto,
 * fecha arrastando > 35% da altura ou com velocidade > 800dp/s. O teclado empurra a
 * folha pra cima. O arrasto fica na alça e no título (o conteúdo rola sem brigar com o gesto).
 *
 * Importante: o `Modal` do Android tem raiz de gestos própria, por isso o
 * `GestureHandlerRootView` fica DENTRO dele.
 */
export function Sheet({ visible, onClose, title, children, maxHeightFraction = 0.9 }: SheetProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  // `mounted` mantém o Modal vivo durante a animação de saída.
  const [mounted, setMounted] = useState(visible);
  const [sheetHeight, setSheetHeight] = useState(0);

  const offset = useSharedValue(windowHeight); // distância da posição aberta (0 = aberta)

  // Abrir: monta na hora (ajuste de estado durante a renderização, sem efeito).
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible) {
      offset.set(reduced ? 0 : withTiming(0, { duration: OPEN_MS, easing: OPEN_EASING }));
    } else {
      offset.set(
        withTiming(
          windowHeight,
          { duration: reduced ? 0 : CLOSE_MS, easing: Easing.in(Easing.cubic) },
          (finished) => {
            if (finished) scheduleOnRN(setMounted, false);
          },
        ),
      );
    }
  }, [visible, reduced, windowHeight, offset]);

  const pan = usePanGesture({
    activeOffsetY: [-8, 8],
    onUpdate: (e) => {
      'worklet';
      offset.set(clampSheetOffset(e.translationY));
    },
    onDeactivate: (e) => {
      'worklet';
      if (shouldCloseSheet(e.translationY, e.velocityY, sheetHeight)) {
        scheduleOnRN(onClose);
      } else {
        offset.set(withSpring(0, { damping: 20, stiffness: 220 }));
      }
    },
  });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  const scrimStyle = useAnimatedStyle(() => {
    const fraction = Math.min(1, Math.max(0, 1 - offset.get() / Math.max(1, sheetHeight || 400)));
    return { opacity: fraction };
  });

  if (!mounted) return null;

  return (
    <Modal
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.root}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }, scrimStyle]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            style={StyleSheet.absoluteFill}
            onPress={onClose}
          />
        </Animated.View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
          style={styles.keyboard}
          pointerEvents="box-none"
        >
          <Animated.View
            accessibilityViewIsModal
            onLayout={(e) => setSheetHeight(e.nativeEvent.layout.height)}
            style={[
              styles.sheet,
              {
                backgroundColor: theme.surfaceRaised,
                borderColor: theme.border,
                maxHeight: windowHeight * maxHeightFraction,
                paddingBottom: Math.max(insets.bottom, Space.s4),
              },
              sheetStyle,
            ]}
          >
            <GestureDetector gesture={pan}>
              <View style={styles.dragZone} collapsable={false}>
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  style={[styles.handle, { backgroundColor: theme.borderStrong }]}
                />
                {title ? (
                  <AppText variant="titleS" accessibilityRole="header" style={styles.title}>
                    {title}
                  </AppText>
                ) : null}
              </View>
            </GestureDetector>
            <View style={styles.body}>{children}</View>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  keyboard: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  dragZone: { paddingTop: Space.s3, paddingBottom: Space.s2, alignItems: 'center' },
  handle: { width: 40, height: 4, borderRadius: 2 },
  title: { alignSelf: 'stretch', paddingHorizontal: Space.s5, paddingTop: Space.s3 },
  body: { paddingHorizontal: Space.s5, flexShrink: 1 },
});
