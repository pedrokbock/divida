import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fab } from '@/components/fab';
import { GuardBanner } from '@/components/guard-banner';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { guardBanner } from '@/features/guard/permission-prompt';
import { useGuardStatus } from '@/hooks/use-guard-status';
import { useTheme } from '@/hooks/use-theme';

type ScreenProps = {
  children: ReactNode;
  /**
   * Tela dentro das abas: sem cabeçalho da pilha, então respeita a barra de
   * status no topo, deixa espaço pra barra de abas embaixo e mostra a faixa
   * fixa do bloqueio quando falta permissão.
   */
  tab?: boolean;
  /** Conteúdo fixo no rodapé, fora da rolagem (ex.: botão principal). */
  footer?: ReactNode;
};

/** Moldura padrão das telas: fundo do tema, rolagem, margens e largura máxima. */
export function Screen(props: ScreenProps) {
  return props.tab ? <TabScreen {...props} /> : <Frame {...props} top={null} />;
}

/** Tela de aba: lê o estado do bloqueio pra decidir a faixa do topo. */
function TabScreen(props: ScreenProps) {
  const guard = useGuardStatus();
  const banner = guardBanner(guard);
  return <Frame {...props} top={banner ? <GuardBanner banner={banner} /> : null} />;
}

function Frame({ children, tab = false, footer, top }: ScreenProps & { top: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const topInset = tab ? insets.top : 0;

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {top ? (
        <View style={[styles.top, { paddingTop: topInset + Spacing.two }]}>
          <View style={styles.inner}>{top}</View>
        </View>
      ) : null}
      <ScrollView
        style={styles.flex}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: (top ? 0 : topInset) + Spacing.three,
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
      {tab ? <Fab /> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: {
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
  },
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
