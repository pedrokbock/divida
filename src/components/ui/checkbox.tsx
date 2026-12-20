import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Duration, PriorityColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { hapticLight, hapticWarning } from './haptics';
import { Icon } from './icon';
import { checkLabel, checkVisual, touchSlop, type PriorityValue } from './ui-logic';

export type CheckboxProps = {
  checked: boolean;
  /** Recebe o novo valor. Não é chamado se `locked` ou `disabled`. */
  onChange: (next: boolean) => void;
  /** Prioridade da tarefa: define a cor do círculo. Padrão P4 (neutro). */
  priority?: PriorityValue;
  /** Título da tarefa, só pro rótulo de acessibilidade ("Concluir <título>"). */
  label: string;
  /** Tarefa travada (promessa): mostra cadeado e não conclui. */
  locked?: boolean;
  /** Chamado ao tocar numa tarefa travada (ex.: explicar por quê). */
  onLockedPress?: () => void;
  disabled?: boolean;
  /** Tamanho do círculo em dp. Padrão 28. */
  size?: number;
};

const TOUCH = 48;

/**
 * Círculo de conclusão. Borda na cor da prioridade, preenche com `success` ao concluir,
 * o check "pula" (1 → 1,15 → 1) e vibra de leve. Área de toque de 48dp. Respeita
 * "reduzir movimento" (sem pulo, só a troca de cor).
 */
export function Checkbox({
  checked,
  onChange,
  priority = 4,
  label,
  locked = false,
  onLockedPress,
  disabled = false,
  size = 28,
}: CheckboxProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const visual = checkVisual(priority, false, {
    priority: PriorityColors,
    borderStrong: theme.borderStrong,
    success: theme.success,
  });

  const progress = useSharedValue(checked ? 1 : 0);
  const pop = useSharedValue(1);

  useEffect(() => {
    progress.value = withTiming(checked ? 1 : 0, { duration: reduced ? 0 : 140 });
    if (checked && !reduced) {
      pop.value = withSequence(
        withTiming(1.15, { duration: Duration.fast }),
        withTiming(1, { duration: Duration.fast }),
      );
    }
  }, [checked, reduced, progress, pop]);

  const openFill = visual.fill ?? '#00000000';
  const ringStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [openFill, theme.success]),
    borderColor: interpolateColor(progress.value, [0, 1], [visual.ring, theme.success]),
    transform: [{ scale: pop.value }],
  }));

  const checkStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.4 + 0.6 * progress.value }],
  }));

  const slop = touchSlop(TOUCH);
  const inactive = disabled;

  function handlePress() {
    if (locked) {
      hapticWarning();
      onLockedPress?.();
      return;
    }
    const next = !checked;
    if (next) hapticLight();
    onChange(next);
  }

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={checkLabel(label, checked, locked)}
      accessibilityState={{ checked, disabled: inactive }}
      disabled={inactive}
      onPress={handlePress}
      hitSlop={{ top: slop, bottom: slop, left: slop, right: slop }}
      style={[styles.touch, { opacity: inactive ? 0.45 : 1 }]}
    >
      <Animated.View
        style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }, ringStyle]}
      >
        <Animated.View style={checkStyle}>
          <Icon name="check" size={size * 0.6} color={theme.onPrimary} />
        </Animated.View>
      </Animated.View>
      {locked ? (
        <View
          style={[styles.lock, { backgroundColor: theme.surfaceRaised, borderColor: theme.border }]}
        >
          <Icon name="lock" size={10} color={theme.textMuted} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  circle: { borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  lock: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
