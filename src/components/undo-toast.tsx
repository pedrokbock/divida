// Faixa "Concluída. Desfazer": aparece depois de concluir e some em 5 minutos
// (UNDO_WINDOW_MS). O estado é global ao módulo; qualquer tela que conclui chama
// `completeWithUndo`, e quem monta <UndoToastHost /> mostra a faixa.
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { UNDO_WINDOW_MS } from '@/core/rules-engine';
import { completeTask, uncompleteTask } from '@/features/tasks';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { now } from '@/lib/clock';
import { useTheme } from '@/hooks/use-theme';

type ToastState =
  | { kind: 'done'; id: string; title: string; until: number }
  | { kind: 'reopened'; title: string; debt: boolean; until: number }
  | null;

const REOPENED_MS = 6_000;

let state: ToastState = null;
const listeners = new Set<() => void>();

function setState(next: ToastState) {
  state = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Conclui e abre a faixa de desfazer. Em erro, avisa com Alert. Devolve se concluiu. */
export async function completeWithUndo(task: { id: string; title: string }): Promise<boolean> {
  const result = await completeTask(task.id);
  if (!result.ok) {
    Alert.alert('Não deu pra concluir', result.error);
    return false;
  }
  const doneAt = result.value.doneAt ?? now();
  setState({ kind: 'done', id: task.id, title: task.title, until: doneAt + UNDO_WINDOW_MS });
  return true;
}

async function undo(current: Extract<ToastState, { kind: 'done' }>) {
  const result = await uncompleteTask(current.id);
  if (!result.ok) {
    Alert.alert('Não deu pra desfazer', result.error);
    setState(null);
    return;
  }
  setState({
    kind: 'reopened',
    title: current.title,
    debt: result.value.returnsDebt,
    until: now() + REOPENED_MS,
  });
}

/** Mensagem curta da faixa; separada pra testar sem React. */
export function toastMessage(s: NonNullable<ToastState>): string {
  if (s.kind === 'done') return 'Concluída.';
  return s.debt
    ? 'Reaberta. A dívida voltou: os vídeos curtos travam de novo.'
    : 'Reaberta. A tarefa voltou pra lista.';
}

/** A faixa está aberta? Serve pra montá-la no `footer` do Screen só enquanto existe. */
export function useUndoToastActive(): boolean {
  return useSyncExternalStore(subscribe, () => state) !== null;
}

/** Pro `footer` do Screen: a faixa inline enquanto existe, `undefined` fora disso. */
export function useUndoFooter(): ReactNode {
  const active = useUndoToastActive();
  return active ? <UndoToastHost inline /> : undefined;
}

type HostProps = {
  /** Dentro do fluxo (ex.: no footer do Screen), em vez de flutuando sobre a tela. */
  inline?: boolean;
  /** Distância da borda de baixo, quando flutuante (padrão: acima da barra de abas). */
  bottom?: number;
};

/** Monte uma vez por tela que conclui tarefas. Deixa livre o canto do botão +. */
export function UndoToastHost({
  inline = false,
  bottom = BottomTabInset + Spacing.three,
}: HostProps) {
  const theme = useTheme();
  const current = useSyncExternalStore(subscribe, () => state);

  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(
      () => {
        if (state === current) setState(null);
      },
      Math.max(0, current.until - now()),
    );
    return () => clearTimeout(timer);
  }, [current]);

  if (!current) return null;
  const debt = current.kind === 'reopened' && current.debt;

  return (
    <View
      pointerEvents="box-none"
      style={inline ? styles.inline : [styles.wrap, { bottom }]}
      accessibilityLiveRegion="polite"
    >
      <View
        style={[
          styles.bar,
          {
            backgroundColor: debt ? theme.dangerSoft : theme.backgroundSelected,
            borderColor: debt ? theme.danger : theme.border,
          },
        ]}
      >
        <View style={styles.texts}>
          <Text style={[styles.message, { color: debt ? theme.danger : theme.text }]}>
            {toastMessage(current)}
          </Text>
          <Text numberOfLines={1} style={[styles.title, { color: theme.textSecondary }]}>
            {current.title}
          </Text>
        </View>
        {current.kind === 'done' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Desfazer a conclusão de ${current.title}`}
            hitSlop={8}
            onPress={() => void undo(current)}
          >
            <Text style={[styles.action, { color: theme.primary }]}>Desfazer</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar aviso"
          hitSlop={10}
          onPress={() => setState(null)}
        >
          <Text style={[styles.close, { color: theme.textSecondary }]}>×</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: Spacing.three, right: 88 },
  inline: { marginRight: 72 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: 12,
    paddingHorizontal: Spacing.three,
    borderRadius: 14,
    borderWidth: 1,
  },
  texts: { flex: 1, gap: 1 },
  message: { fontSize: 14, fontWeight: 700 },
  title: { fontSize: 12 },
  action: { fontSize: 14, fontWeight: 800 },
  close: { fontSize: 22, lineHeight: 22 },
});
