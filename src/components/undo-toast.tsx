// Faixa "Concluída. Desfazer". O estado é por tarefa e mora em
// `features/tasks/undo-store` (janela de 5 min por tarefa); quem registra a conclusão é
// o caso de uso `completeTask`, então qualquer tela que conclui já alimenta a faixa.
// O <Screen> monta o <UndoToastHost /> sozinho: as telas não precisam fazer nada.
import { useEffect, useReducer, useSyncExternalStore } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from 'react-native-reanimated';

import { AppText, Icon } from '@/components/ui';
import { BottomTabInset, Duration, Radius, Space } from '@/constants/theme';
import { completeTask, uncompleteTask } from '@/features/tasks';
import {
  nextExpiry,
  otherVisibleCount,
  toastMessage,
  undoStore,
  visibleEntry,
  visibleReopened,
} from '@/features/tasks/undo-store';
import { useTheme } from '@/hooks/use-theme';
import { now } from '@/lib/clock';

/** Conclui (a faixa abre sozinha, vinda do caso de uso). Em erro, avisa com Alert. */
export async function completeWithUndo(task: { id: string; title: string }): Promise<boolean> {
  const result = await completeTask(task.id);
  if (!result.ok) {
    Alert.alert('Não deu pra concluir', result.error);
    return false;
  }
  return true;
}

/** Desfaz a conclusão (livre por 5 min). Mostra "Reaberta" na faixa; erro vira Alert. */
export async function undoCompletion(id: string, title: string): Promise<boolean> {
  const result = await uncompleteTask(id);
  if (!result.ok) {
    Alert.alert('Não deu pra desfazer', result.error);
    undoStore.dismiss(now());
    return false;
  }
  undoStore.noteReopened(title, result.value.returnsDebt, now());
  return true;
}

/** Há faixa na tela agora? */
export function useUndoToastActive(): boolean {
  const state = useSyncExternalStore(undoStore.subscribe, undoStore.getState);
  const t = now();
  return visibleEntry(state, t) !== null || visibleReopened(state, t) !== null;
}

/**
 * Antes cada tela punha a faixa no `footer`. Agora o <Screen> a monta sozinho; fica
 * devolvendo `undefined` pra não quebrar quem ainda chama.
 */
export function useUndoFooter(): undefined {
  return undefined;
}

type HostProps = {
  /** Distância da borda de baixo (padrão: acima da barra de abas). */
  bottom?: number;
};

/** Faixa flutuante. Deixa livre o canto do botão +. */
export function UndoToastHost({ bottom = BottomTabInset + Space.s4 }: HostProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const state = useSyncExternalStore(undoStore.subscribe, undoStore.getState);
  const [, tick] = useReducer((n: number) => n + 1, 0);

  // Re-renderiza no instante em que alguma faixa expira.
  useEffect(() => {
    const at = nextExpiry(state, now());
    if (at === null) return;
    const timer = setTimeout(() => tick(), Math.max(0, at - now()) + 20);
    return () => clearTimeout(timer);
  }, [state]);

  const t = now();
  const reopened = visibleReopened(state, t);
  const entry = reopened ? null : visibleEntry(state, t);
  if (!reopened && !entry) return null;

  const debt = reopened?.debt === true;
  const more = otherVisibleCount(state, t);
  const message = reopened ? toastMessage('reopened', debt) : toastMessage('done');
  const title = reopened ? reopened.title : (entry?.title ?? '');

  return (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(Duration.base)}
      exiting={reduced ? undefined : FadeOutDown.duration(Duration.fast)}
      pointerEvents="box-none"
      style={[styles.wrap, { bottom }]}
      accessibilityLiveRegion="polite"
    >
      <View
        style={[
          styles.bar,
          {
            backgroundColor: debt ? theme.dangerSoft : theme.surfaceRaised,
            borderColor: debt ? theme.danger : theme.border,
          },
        ]}
      >
        <View style={styles.texts}>
          <AppText variant="bodyStrong" color={debt ? 'danger' : 'text'}>
            {message}
            {more > 0 ? `  +${more}` : ''}
          </AppText>
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {title}
          </AppText>
        </View>
        {entry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Desfazer a conclusão de ${entry.title}`}
            hitSlop={8}
            onPress={() => void undoCompletion(entry.id, entry.title)}
            style={styles.action}
          >
            <AppText variant="bodyStrong" color="primary">
              Desfazer
            </AppText>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar aviso"
          hitSlop={12}
          onPress={() => undoStore.dismiss(now())}
          style={styles.action}
        >
          <Icon name="close" size={18} color={theme.textMuted} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: Space.s4, right: 88 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.s3,
    paddingVertical: Space.s3,
    paddingHorizontal: Space.s4,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  texts: { flex: 1, gap: 1 },
  action: { minHeight: 32, justifyContent: 'center' },
});
