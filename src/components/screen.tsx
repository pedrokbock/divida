import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ScreenProps = {
  children: ReactNode;
  /**
   * Tela dentro das abas: sem cabeçalho da pilha, então respeita a barra de
   * status no topo e deixa espaço pra barra de abas embaixo.
   */
  tab?: boolean;
  /** Conteúdo fixo no rodapé, fora da rolagem (ex.: botão principal). */
  footer?: ReactNode;
};

/** Moldura padrão das telas: fundo do tema, rolagem, margens e largura máxima. */
export function Screen({ children, tab = false, footer }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.flex}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: (tab ? insets.top : 0) + Spacing.three,
            paddingBottom: (tab && !footer ? BottomTabInset : 0) + Spacing.five,
          },
        ]}
      >
        <View style={styles.inner}>{children}</View>
      </ScrollView>
      {footer ? (
        <View
          style={[
            styles.footer,
            {
              borderTopColor: theme.border,
              backgroundColor: theme.background,
              paddingBottom: (tab ? BottomTabInset : insets.bottom) + Spacing.three,
            },
          ]}
        >
          <View style={styles.inner}>{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
  },
  footer: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
});
