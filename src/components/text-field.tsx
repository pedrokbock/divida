import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type TextFieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  /** Texto pequeno embaixo do campo (explicação ou contador). */
  helper?: string;
  /** Pinta o texto de ajuda de vermelho. */
  helperTone?: 'default' | 'danger' | 'success';
};

/** Campo de texto com rótulo e texto de ajuda. */
export function TextField({
  label,
  helper,
  helperTone = 'default',
  multiline,
  ...rest
}: TextFieldProps) {
  const theme = useTheme();
  const helperColor =
    helperTone === 'danger'
      ? theme.danger
      : helperTone === 'success'
        ? theme.success
        : theme.textSecondary;

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.textSecondary}
        multiline={multiline}
        style={[
          styles.input,
          multiline && styles.multiline,
          {
            color: theme.text,
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}
        {...rest}
      />
      {helper ? <Text style={[styles.helper, { color: helperColor }]}>{helper}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.one },
  label: { fontSize: 14, fontWeight: 700 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  multiline: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  helper: { fontSize: 13, lineHeight: 18 },
});
