import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Card, type CardTone } from './ui/card';
import { Icon } from './ui/icon';
import type { IconName } from './ui/icon-map';
import { AppText } from './ui/text';

export type NoticeTone = 'danger' | 'warning' | 'info' | 'success';

type NoticeProps = {
  tone?: NoticeTone;
  title: string;
  children?: ReactNode;
  /** Se tiver, o aviso inteiro vira botão (com a ação no fim). */
  onPress?: () => void;
  actionLabel?: string;
  /** Faixa forte, pra dívida: cartão tonal com ícone de alerta. */
  strong?: boolean;
};

const ICON: Record<NoticeTone, IconName | null> = {
  danger: 'alert',
  warning: 'alert',
  success: 'check',
  info: null,
};

/** Aviso em cartão: dívida, permissão faltando, erro, explicação. Mesma API de antes. */
export function Notice({
  tone = 'info',
  title,
  children,
  onPress,
  actionLabel,
  strong = false,
}: NoticeProps) {
  const theme = useTheme();
  const cardTone: CardTone | undefined = tone === 'info' ? undefined : tone;
  const accent = tone === 'info' ? theme.text : theme[tone];
  const icon = ICON[tone];
  const plain = isPlainText(children);

  return (
    <Card
      variant={cardTone ? (strong ? 'hero' : 'tonal') : 'default'}
      tone={cardTone}
      onPress={onPress}
      accessibilityLabel={onPress ? `${title}. ${actionLabel ?? ''}` : undefined}
      style={strong ? { padding: Space.s4 } : undefined}
    >
      <View
        accessibilityRole={tone === 'danger' && !onPress ? 'alert' : undefined}
        style={{ gap: Space.s1 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.s2 }}>
          {icon ? <Icon name={icon} size={18} color={accent} /> : null}
          <AppText variant="bodyStrong" style={{ color: accent, flex: 1 }}>
            {title}
          </AppText>
        </View>
        {plain ? (
          <AppText variant="body" color="text">
            {children}
          </AppText>
        ) : (
          children
        )}
        {onPress && actionLabel ? (
          <AppText variant="label" style={{ color: accent, marginTop: Space.s1 }}>
            {actionLabel}
          </AppText>
        ) : null}
      </View>
    </Card>
  );
}

/** Texto solto (ou vários pedaços de texto) precisa ir dentro de <Text>, senão a View quebra. */
function isPlainText(children: ReactNode): boolean {
  if (children === undefined || children === null || children === false) return false;
  const parts = Array.isArray(children) ? children : [children];
  return parts.every((p) => typeof p === 'string' || typeof p === 'number');
}
