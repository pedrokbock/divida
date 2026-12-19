import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type NoticeTone = 'danger' | 'warning' | 'info' | 'success';

type NoticeProps = {
  tone?: NoticeTone;
  title: string;
  children?: ReactNode;
  /** Se tiver, o aviso inteiro vira botão (com "Toque para ..." no fim). */
  onPress?: () => void;
  actionLabel?: string;
  /** Faixa forte (fundo cheio), pra dívida. */
  strong?: boolean;
};

/** Aviso em caixa colorida: dívida, permissão faltando, erro, explicação. */
export function Notice({
  tone = 'info',
  title,
  children,
  onPress,
  actionLabel,
  strong = false,
}: NoticeProps) {
  const theme = useTheme();

  const colors = {
    danger: { soft: theme.dangerSoft, main: theme.danger },
    warning: { soft: theme.warningSoft, main: theme.warning },
    info: { soft: theme.backgroundElement, main: theme.text },
    success: { soft: theme.successSoft, main: theme.success },
  }[tone];

  const bg = strong ? colors.main : colors.soft;
  const titleColor = strong ? (tone === 'danger' ? theme.onDanger : theme.background) : colors.main;
  const bodyColor = strong ? titleColor : theme.text;

  const content = (
    <>
      <Text style={[styles.title, { color: titleColor }]}>{title}</Text>
      {isPlainText(children) ? (
        <Text style={[styles.body, { color: bodyColor }]}>{children}</Text>
      ) : (
        children
      )}
      {onPress && actionLabel ? (
        <Text style={[styles.action, { color: titleColor }]}>{actionLabel} ›</Text>
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [
          styles.box,
          { backgroundColor: bg, borderColor: colors.main, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
      style={[styles.box, { backgroundColor: bg, borderColor: colors.main }]}
    >
      {content}
    </View>
  );
}

/** Texto solto (ou vários pedaços de texto) precisa ir dentro de <Text>, senão a View quebra. */
function isPlainText(children: ReactNode): boolean {
  const parts = Array.isArray(children) ? children : [children];
  return parts.every((p) => typeof p === 'string' || typeof p === 'number');
}

const styles = StyleSheet.create({
  box: {
    padding: Spacing.three,
    borderRadius: 12,
    borderLeftWidth: 4,
    gap: Spacing.one,
  },
  title: {
    fontSize: 16,
    fontWeight: 700,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
  },
  action: {
    fontSize: 14,
    fontWeight: 700,
    marginTop: Spacing.one,
  },
});
