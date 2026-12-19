import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ChipOption<T extends string | number> = {
  value: T;
  label: string;
  /** Linha menor embaixo do rótulo. */
  description?: string;
  disabled?: boolean;
};

type ChoiceChipsProps<T extends string | number> = {
  options: ChipOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** Rótulo do grupo, pro leitor de tela. */
  accessibilityLabel: string;
  /** `segmented`: opções dividem a largura (poucas opções). `wrap`: quebram linha. */
  layout?: 'segmented' | 'wrap';
};

/** Escolha única entre opções (tipo de tarefa, dia, hora). */
export function ChoiceChips<T extends string | number>({
  options,
  value,
  onChange,
  accessibilityLabel,
  layout = 'wrap',
}: ChoiceChipsProps<T>) {
  const theme = useTheme();

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[styles.group, layout === 'segmented' && styles.segmented]}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={String(opt.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled: opt.disabled }}
            disabled={opt.disabled}
            onPress={() => onChange(opt.value)}
            style={({ pressed }) => [
              styles.chip,
              layout === 'segmented' && styles.segmentedChip,
              {
                backgroundColor: selected ? theme.primary : theme.backgroundElement,
                borderColor: selected ? theme.primary : theme.border,
                opacity: opt.disabled ? 0.35 : pressed ? 0.75 : 1,
              },
            ]}
          >
            <Text style={[styles.label, { color: selected ? theme.onPrimary : theme.text }]}>
              {opt.label}
            </Text>
            {opt.description ? (
              <Text
                style={[
                  styles.description,
                  { color: selected ? theme.onPrimary : theme.textSecondary },
                ]}
              >
                {opt.description}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  segmented: { flexWrap: 'nowrap' },
  chip: {
    minHeight: 44,
    minWidth: 56,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedChip: { flex: 1 },
  label: { fontSize: 15, fontWeight: 600, textAlign: 'center' },
  description: { fontSize: 12, textAlign: 'center', marginTop: 2 },
});
