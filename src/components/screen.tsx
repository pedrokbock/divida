import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { UndoToastHost } from '@/components/undo-toast';
import { Fab, useHideOnScroll } from '@/components/ui';
import { GuardBanner } from '@/components/guard-banner';
import { BottomTabInset, MaxContentWidth, Space, Spacing } from '@/constants/theme';
import { guardBanner } from '@/features/guard/permission-prompt';
import { useGuardStatus } from '@/hooks/use-guard-status';
import { useTheme } from '@/hooks/use-theme';

/** Botão flutuante da tela. `false` (em `fab`) esconde; objeto personaliza. */
export type ScreenFab = {
  /** Rótulo (padrão: "Criar tarefa"). */
  label?: string;
  /** Versão estendida, com o rótulo ao lado do ícone. */
  extended?: boolean;
  /** Troca a ação. Sem isso abre a criação de tarefa, com projeto e seção se vierem. */
  onPress?: () => void;
  /** Criação aberta de dentro de um projeto herda o projeto... */
  projectId?: string;
  /** ...e a seção. */
  sectionId?: string | null;
  /** Esconde por fora (ex.: com uma folha aberta), além do esconder ao rolar. */
  hidden?: boolean;
};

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
  /**
   * Botão flutuante. Sem a prop: telas de aba mostram "Criar tarefa" e as outras não
   * mostram nada. `false` esconde; um objeto troca ou liga o botão (tela de projeto passa
   * `projectId`/`sectionId`, e a criação já abre nesse lugar).
   */
  fab?: false | ScreenFab;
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

function Frame({
  children,
  tab = false,
  footer,
  top,
  fab: fabProp,
}: ScreenProps & { top: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const topInset = tab ? insets.top : 0;
  const fab = useHideOnScroll();
  const fabConfig: ScreenFab | null = fabProp === false ? null : (fabProp ?? (tab ? {} : null));
  const floatBottom = (tab ? BottomTabInset : insets.bottom) + Space.s4;

  return (
    <GestureHandlerRootView style={styles.flex}>
      <KeyboardAvoidingView
        style={[styles.flex, { backgroundColor: theme.bg }]}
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
          onScroll={fabConfig ? fab.onScroll : undefined}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: (top ? 0 : topInset) + Spacing.three,
              paddingBottom: (tab && !footer ? BottomTabInset + Space.s16 : 0) + Spacing.five,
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
                backgroundColor: theme.bg,
                paddingBottom: (tab ? BottomTabInset : insets.bottom) + Spacing.three,
              },
            ]}
          >
            <View style={styles.inner}>{footer}</View>
          </View>
        ) : null}
        <UndoToastHost bottom={footer ? floatBottom + 72 : floatBottom} />
        {fabConfig ? (
          <Fab
            label={fabConfig.label ?? 'Criar tarefa'}
            extended={fabConfig.extended}
            visible={fab.visible && !fabConfig.hidden}
            bottom={footer ? floatBottom + 72 : floatBottom}
            onPress={fabConfig.onPress ?? (() => openCreate(fabConfig))}
          />
        ) : null}
      </KeyboardAvoidingView>
    </GestureHandlerRootView>
  );
}

/** Abre a criação; de dentro de um projeto, já nesse projeto (e seção). */
function openCreate({ projectId, sectionId }: ScreenFab) {
  if (!projectId) {
    router.push('/criar');
    return;
  }
  router.push({
    pathname: '/criar',
    params: sectionId ? { projectId, sectionId } : { projectId },
  });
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
