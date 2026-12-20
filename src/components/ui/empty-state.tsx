import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Space } from '@/constants/theme';

import { Illustration, type IllustrationKind } from './illustrations';
import { AppText } from './text';

export type EmptyStateProps = {
  /** Qual ilustração: today (escudo com check), upcoming (calendário), search (lupa), blocks (escudo aberto). */
  kind?: IllustrationKind;
  title: string;
  /** Uma frase só. */
  message?: string;
  /** Botão ou link de ação. */
  children?: ReactNode;
};

/** Estado vazio: ilustração solta (sem cartão) + título + uma frase + ação. */
export function EmptyState({ kind = 'today', title, message, children }: EmptyStateProps) {
  return (
    <View style={styles.box}>
      <Illustration kind={kind} />
      <View style={styles.texts}>
        <AppText variant="titleM" style={styles.center}>
          {title}
        </AppText>
        {message ? (
          <AppText variant="body" color="textMuted" style={styles.center}>
            {message}
          </AppText>
        ) : null}
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    gap: Space.s4,
    paddingVertical: Space.s8,
    paddingHorizontal: Space.s5,
  },
  texts: { gap: Space.s2, alignItems: 'center' },
  center: { textAlign: 'center' },
  actions: { alignSelf: 'stretch', alignItems: 'center', marginTop: Space.s2 },
});
