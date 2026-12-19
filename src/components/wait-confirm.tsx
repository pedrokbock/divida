// Confirmação com espera: o botão de confirmar só libera depois da contagem.
// Usado pra tirar ou afrouxar regra do Controle de uso (ADR 0011), pra a decisão
// não ser no impulso.
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { DisplayFont, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Button } from './button';

type WaitConfirmProps = {
  visible: boolean;
  title: string;
  message: string;
  delayMs: number;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export function WaitConfirm(props: WaitConfirmProps) {
  return (
    <Modal visible={props.visible} transparent animationType="fade" onRequestClose={props.onCancel}>
      {/* Monta só quando abre: a contagem recomeça do zero a cada abertura. */}
      {props.visible ? <Countdown {...props} /> : null}
    </Modal>
  );
}

function Countdown({
  title,
  message,
  delayMs,
  confirmLabel,
  onConfirm,
  onCancel,
}: WaitConfirmProps) {
  const theme = useTheme();
  const [left, setLeft] = useState(() => Math.ceil(delayMs / 1000));

  useEffect(() => {
    const timer = setInterval(() => setLeft((s) => Math.max(s - 1, 0)), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <View style={styles.backdrop}>
      <View
        style={[
          styles.card,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}
        accessibilityViewIsModal
      >
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          {title}
        </Text>
        <Text style={[styles.message, { color: theme.textSecondary }]}>{message}</Text>
        <Text
          style={[styles.count, { color: left > 0 ? theme.warning : theme.textSecondary }]}
          accessibilityLiveRegion="polite"
        >
          {left > 0 ? `Espere ${left} s` : 'Pode decidir.'}
        </Text>
        <View style={styles.actions}>
          <Button label="Manter" variant="primary" onPress={onCancel} />
          <Button
            label={confirmLabel}
            variant="secondary"
            onPress={onConfirm}
            disabled={left > 0}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.four,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  card: { borderRadius: 20, borderWidth: 1, padding: Spacing.four, gap: Spacing.three },
  title: { fontSize: 20, fontFamily: DisplayFont.bold },
  message: { fontSize: 15, lineHeight: 21 },
  count: { fontSize: 15, fontWeight: 600, fontVariant: ['tabular-nums'] },
  actions: { gap: Spacing.two },
});
